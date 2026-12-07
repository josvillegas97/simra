BEGIN;

-- 1. Registro de operaciones masivas

CREATE TABLE public.operaciones_servicios_asesores (
    id uuid PRIMARY KEY,
    asesor_id uuid NOT NULL
        REFERENCES public.asesores(id) ON DELETE RESTRICT,
    semestre_id uuid NOT NULL
        REFERENCES public.semestres(id) ON DELETE RESTRICT,
    servicios jsonb NOT NULL,
    servicios_ids uuid[] NOT NULL DEFAULT ARRAY[]::uuid[],
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT operaciones_servicios_asesores_datos_check
        CHECK (
            jsonb_typeof(servicios) = 'array'
            AND jsonb_array_length(servicios) BETWEEN 1 AND 100
        )
);

CREATE INDEX idx_operaciones_servicios_asesores_periodo
ON public.operaciones_servicios_asesores (
    semestre_id, asesor_id
);

-- 2. Vincular servicios con la operacion original

ALTER TABLE public.pagos_asesores
ADD COLUMN grupo_id uuid
REFERENCES public.operaciones_servicios_asesores(id)
ON DELETE RESTRICT;

CREATE INDEX idx_pagos_asesores_grupo
ON public.pagos_asesores(grupo_id)
WHERE grupo_id IS NOT NULL;

-- 3. Proteger la vinculacion del grupo

CREATE OR REPLACE FUNCTION public.proteger_grupo_servicio_asesor()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
    IF OLD.grupo_id IS NOT NULL
        AND NEW.grupo_id IS DISTINCT FROM OLD.grupo_id
    THEN
        RAISE EXCEPTION 'GRUPO_SERVICIO_ASESOR_INMUTABLE';
    END IF;

    RETURN NEW;
END;
$function$;

CREATE TRIGGER trg_02_proteger_grupo_servicio_asesor
BEFORE UPDATE OF grupo_id
ON public.pagos_asesores
FOR EACH ROW
EXECUTE FUNCTION public.proteger_grupo_servicio_asesor();

-- 4. Proteger operaciones registradas

CREATE OR REPLACE FUNCTION public.proteger_operacion_servicios_asesores()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'OPERACION_SERVICIOS_ASESOR_INMUTABLE';
    END IF;

    IF cardinality(OLD.servicios_ids) > 0
        OR NEW.id IS DISTINCT FROM OLD.id
        OR NEW.asesor_id IS DISTINCT FROM OLD.asesor_id
        OR NEW.semestre_id IS DISTINCT FROM OLD.semestre_id
        OR NEW.servicios IS DISTINCT FROM OLD.servicios
        OR NEW.created_at IS DISTINCT FROM OLD.created_at
        OR cardinality(NEW.servicios_ids)
            <> jsonb_array_length(OLD.servicios)
    THEN
        RAISE EXCEPTION 'OPERACION_SERVICIOS_ASESOR_INMUTABLE';
    END IF;

    RETURN NEW;
END;
$function$;

CREATE TRIGGER trg_proteger_operacion_servicios_asesores
BEFORE UPDATE OR DELETE
ON public.operaciones_servicios_asesores
FOR EACH ROW
EXECUTE FUNCTION public.proteger_operacion_servicios_asesores();

-- 5. Nueva RPC idempotente

CREATE OR REPLACE FUNCTION public.crear_servicios_asesor_idempotente(
    p_operacion_id uuid,
    p_asesor_id uuid,
    p_semestre_id uuid,
    p_servicios jsonb
)
RETURNS uuid[]
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_operacion public.operaciones_servicios_asesores%ROWTYPE;
    v_servicio jsonb;
    v_servicios jsonb := '[]'::jsonb;
    v_ids uuid[] := ARRAY[]::uuid[];
    v_id uuid;
    v_cantidad numeric;
    v_tarifa numeric;
BEGIN
    PERFORM public.adquirir_bloqueo_economico();

    IF p_operacion_id IS NULL
        OR p_asesor_id IS NULL
        OR p_semestre_id IS NULL
    THEN
        RAISE EXCEPTION 'IDENTIFICADOR_OPERACION_ASESOR_INVALIDO';
    END IF;

    IF p_servicios IS NULL
        OR jsonb_typeof(p_servicios) <> 'array'
    THEN
        RAISE EXCEPTION 'SERVICIOS_ASESOR_INVALIDOS';
    END IF;

    IF jsonb_array_length(p_servicios) NOT BETWEEN 1 AND 100 THEN
        RAISE EXCEPTION 'CANTIDAD_SERVICIOS_ASESOR_INVALIDA';
    END IF;

    -- Normalizar el contenido de la operacion

    FOR v_servicio IN
        SELECT value
        FROM jsonb_array_elements(p_servicios)
    LOOP
        IF jsonb_typeof(v_servicio) <> 'object' THEN
            RAISE EXCEPTION 'SERVICIO_ASESOR_INVALIDO';
        END IF;

        v_cantidad := (v_servicio ->> 'cantidad')::numeric;
        v_tarifa := (v_servicio ->> 'monto_unitario')::numeric;

        PERFORM public.validar_datos_servicio_asesor(
            v_servicio ->> 'modalidad',
            v_cantidad,
            v_tarifa,
            'Pendiente'
        );

        v_servicios := v_servicios || jsonb_build_array(
            jsonb_build_object(
                'escuela_id',
                    (v_servicio ->> 'escuela_id')::uuid,
                'modalidad',
                    v_servicio ->> 'modalidad',
                'cantidad',
                    v_cantidad::integer,
                'monto_unitario',
                    round(v_tarifa, 2),
                'descripcion',
                    NULLIF(btrim(v_servicio ->> 'descripcion'), ''),
                'observacion',
                    NULLIF(btrim(v_servicio ->> 'observacion'), '')
            )
        );
    END LOOP;

    -- Verificar si la operacion ya fue registrada

    SELECT *
    INTO v_operacion
    FROM public.operaciones_servicios_asesores
    WHERE id = p_operacion_id;

    IF FOUND THEN
        IF v_operacion.asesor_id IS DISTINCT FROM p_asesor_id
            OR v_operacion.semestre_id IS DISTINCT FROM p_semestre_id
            OR v_operacion.servicios IS DISTINCT FROM v_servicios
        THEN
            RAISE EXCEPTION 'OPERACION_SERVICIOS_ASESOR_INCOMPATIBLE';
        END IF;

        IF cardinality(v_operacion.servicios_ids)
            <> jsonb_array_length(v_servicios)
        THEN
            RAISE EXCEPTION 'OPERACION_SERVICIOS_ASESOR_INCONSISTENTE';
        END IF;

        RETURN v_operacion.servicios_ids;
    END IF;

    -- Registrar la operacion original

    INSERT INTO public.operaciones_servicios_asesores (
        id,
        asesor_id,
        semestre_id,
        servicios
    )
    VALUES (
        p_operacion_id,
        p_asesor_id,
        p_semestre_id,
        v_servicios
    );

    -- Registrar todos los servicios

    FOR v_servicio IN
        SELECT value
        FROM jsonb_array_elements(v_servicios)
    LOOP
        v_id := public.crear_servicio_asesor_transaccional(
            p_asesor_id,
            p_semestre_id,
            (v_servicio ->> 'escuela_id')::uuid,
            v_servicio ->> 'modalidad',
            (v_servicio ->> 'cantidad')::numeric,
            (v_servicio ->> 'monto_unitario')::numeric,
            v_servicio ->> 'descripcion',
            v_servicio ->> 'observacion'
        );

        UPDATE public.pagos_asesores
        SET grupo_id = p_operacion_id
        WHERE id = v_id;

        v_ids := array_append(v_ids, v_id);
    END LOOP;

    -- Consolidar identificadores registrados

    UPDATE public.operaciones_servicios_asesores
    SET servicios_ids = v_ids
    WHERE id = p_operacion_id;

    RETURN v_ids;
END;
$function$;

-- 6. Bloqueo economico compartido

CREATE TRIGGER trg_00_bloqueo_economico_sentencia
BEFORE INSERT OR UPDATE OR DELETE
ON public.operaciones_servicios_asesores
FOR EACH STATEMENT
EXECUTE FUNCTION public.bloquear_operacion_economica();

-- 7. Seguridad RLS

ALTER TABLE public.operaciones_servicios_asesores
ENABLE ROW LEVEL SECURITY;

CREATE POLICY bloquear_clientes
ON public.operaciones_servicios_asesores
AS RESTRICTIVE
FOR ALL
TO anon, authenticated
USING (false)
WITH CHECK (false);

REVOKE ALL
ON TABLE public.operaciones_servicios_asesores
FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT
ON TABLE public.operaciones_servicios_asesores
TO service_role;

-- 8. Permisos de funciones

REVOKE ALL ON FUNCTION
    public.proteger_grupo_servicio_asesor(),
    public.proteger_operacion_servicios_asesores(),
    public.crear_servicios_asesor_idempotente(
        uuid, uuid, uuid, jsonb
    )
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION
    public.crear_servicios_asesor_idempotente(
        uuid, uuid, uuid, jsonb
    )
TO service_role;

COMMIT;