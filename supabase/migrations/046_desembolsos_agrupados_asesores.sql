BEGIN;

-- 1. Cabecera de desembolsos agrupados

CREATE TABLE public.desembolsos_asesores_grupos (
    id uuid PRIMARY KEY,
    asesor_id uuid NOT NULL
        REFERENCES public.asesores(id) ON DELETE RESTRICT,
    semestre_id uuid NOT NULL
        REFERENCES public.semestres(id) ON DELETE RESTRICT,
    fecha date NOT NULL,
    monto_total numeric(18,2) NOT NULL
        CHECK (monto_total > 0),
    referencia text,
    observacion text,
    distribucion jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT desembolsos_asesores_grupos_distribucion_check
        CHECK (
            jsonb_typeof(distribucion) = 'array'
            AND jsonb_array_length(distribucion) BETWEEN 1 AND 100
        )
);

CREATE INDEX idx_desembolsos_asesores_grupos_periodo
ON public.desembolsos_asesores_grupos (
    semestre_id, asesor_id, fecha DESC
);

-- 2. Vincular desembolsos individuales

ALTER TABLE public.desembolsos_asesores
ADD COLUMN grupo_id uuid
REFERENCES public.desembolsos_asesores_grupos(id)
ON DELETE RESTRICT;

CREATE INDEX idx_desembolsos_asesores_grupo
ON public.desembolsos_asesores(grupo_id)
WHERE grupo_id IS NOT NULL;

CREATE UNIQUE INDEX idx_desembolsos_asesores_grupo_servicio
ON public.desembolsos_asesores (
    grupo_id, pago_asesor_id
)
WHERE grupo_id IS NOT NULL;

-- 3. Proteger cabecera del desembolso

CREATE OR REPLACE FUNCTION public.proteger_grupo_desembolso_asesor()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
    RAISE EXCEPTION 'GRUPO_DESEMBOLSO_ASESOR_INMUTABLE';
END;
$function$;

CREATE TRIGGER trg_proteger_grupo_desembolso_asesor
BEFORE UPDATE OR DELETE
ON public.desembolsos_asesores_grupos
FOR EACH ROW
EXECUTE FUNCTION public.proteger_grupo_desembolso_asesor();

-- 4. Validar pertenencia al grupo

CREATE OR REPLACE FUNCTION public.validar_pertenencia_grupo_desembolso()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_grupo public.desembolsos_asesores_grupos%ROWTYPE;
    v_servicio public.pagos_asesores%ROWTYPE;
BEGIN
    IF NEW.grupo_id IS NULL THEN
        RETURN NEW;
    END IF;

    SELECT *
    INTO v_grupo
    FROM public.desembolsos_asesores_grupos
    WHERE id = NEW.grupo_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'GRUPO_DESEMBOLSO_ASESOR_NO_ENCONTRADO';
    END IF;

    SELECT *
    INTO v_servicio
    FROM public.pagos_asesores
    WHERE id = NEW.pago_asesor_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'SERVICIO_ASESOR_NO_ENCONTRADO';
    END IF;

    IF v_servicio.asesor_id IS DISTINCT FROM v_grupo.asesor_id
        OR v_servicio.semestre_id IS DISTINCT FROM v_grupo.semestre_id
    THEN
        RAISE EXCEPTION 'SERVICIO_NO_PERTENECE_GRUPO_DESEMBOLSO';
    END IF;

    IF NEW.fecha IS DISTINCT FROM v_grupo.fecha
        OR NEW.referencia IS DISTINCT FROM v_grupo.referencia
        OR NEW.observacion IS DISTINCT FROM v_grupo.observacion
    THEN
        RAISE EXCEPTION 'DATOS_GRUPO_DESEMBOLSO_INCOMPATIBLES';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM jsonb_array_elements(v_grupo.distribucion) AS d(valor)
        WHERE (d.valor ->> 'pago_asesor_id')::uuid = NEW.pago_asesor_id
          AND (d.valor ->> 'operacion_id')::uuid = NEW.operacion_id
          AND (d.valor ->> 'monto')::numeric = NEW.monto
    ) THEN
        RAISE EXCEPTION 'DISTRIBUCION_DESEMBOLSO_INCOMPATIBLE';
    END IF;

    RETURN NEW;
END;
$function$;

CREATE TRIGGER trg_01_validar_pertenencia_grupo_desembolso
BEFORE INSERT
ON public.desembolsos_asesores
FOR EACH ROW
EXECUTE FUNCTION public.validar_pertenencia_grupo_desembolso();

-- 5. Verificar integridad del grupo al confirmar la transaccion

CREATE OR REPLACE FUNCTION public.verificar_integridad_grupo_desembolso()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_grupo_id uuid;
    v_grupo public.desembolsos_asesores_grupos%ROWTYPE;
    v_cantidad integer;
    v_total numeric;
BEGIN
    IF TG_TABLE_NAME = 'desembolsos_asesores_grupos' THEN
        v_grupo_id := NEW.id;
    ELSE
        v_grupo_id := NEW.grupo_id;
    END IF;

    IF v_grupo_id IS NULL THEN
        RETURN NEW;
    END IF;

    SELECT *
    INTO v_grupo
    FROM public.desembolsos_asesores_grupos
    WHERE id = v_grupo_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'GRUPO_DESEMBOLSO_ASESOR_NO_ENCONTRADO';
    END IF;

    SELECT
        count(*)::integer,
        COALESCE(sum(monto), 0)
    INTO
        v_cantidad,
        v_total
    FROM public.desembolsos_asesores
    WHERE grupo_id = v_grupo_id;

    IF v_cantidad <> jsonb_array_length(v_grupo.distribucion)
        OR v_total <> v_grupo.monto_total
    THEN
        RAISE EXCEPTION 'GRUPO_DESEMBOLSO_ASESOR_INCONSISTENTE';
    END IF;

    RETURN NEW;
END;
$function$;

CREATE CONSTRAINT TRIGGER trg_integridad_cabecera_desembolso_asesor
AFTER INSERT
ON public.desembolsos_asesores_grupos
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION public.verificar_integridad_grupo_desembolso();

CREATE CONSTRAINT TRIGGER trg_integridad_detalle_desembolso_asesor
AFTER INSERT
ON public.desembolsos_asesores
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION public.verificar_integridad_grupo_desembolso();

-- 6. RPC de desembolsos agrupados

CREATE OR REPLACE FUNCTION public.registrar_desembolso_asesor_agrupado(
    p_operacion_id uuid,
    p_asesor_id uuid,
    p_semestre_id uuid,
    p_fecha date,
    p_monto_total numeric,
    p_referencia text,
    p_observacion text,
    p_distribucion jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_grupo public.desembolsos_asesores_grupos%ROWTYPE;
    v_servicio public.pagos_asesores%ROWTYPE;
    v_registro jsonb;
    v_distribucion jsonb := '[]'::jsonb;
    v_servicio_id uuid;
    v_operacion_detalle_id uuid;
    v_version timestamptz;
    v_monto numeric;
    v_total numeric := 0;
    v_referencia text;
    v_observacion text;
    v_servicios_ids uuid[] := ARRAY[]::uuid[];
    v_operaciones_ids uuid[] := ARRAY[]::uuid[];
BEGIN
    PERFORM public.adquirir_bloqueo_economico();

    -- Validar identificadores

    IF p_operacion_id IS NULL
        OR p_asesor_id IS NULL
        OR p_semestre_id IS NULL
    THEN
        RAISE EXCEPTION 'IDENTIFICADOR_GRUPO_DESEMBOLSO_INVALIDO';
    END IF;

    -- Validar fecha

    IF p_fecha IS NULL
        OR NOT isfinite(p_fecha)
        OR p_fecha >
            (clock_timestamp() AT TIME ZONE 'America/Lima')::date
    THEN
        RAISE EXCEPTION 'FECHA_DESEMBOLSO_ASESOR_INVALIDA';
    END IF;

    -- Validar importe total

    IF p_monto_total IS NULL
        OR p_monto_total <= 0
        OR p_monto_total > 99999999999999.00
        OR p_monto_total <> round(p_monto_total, 2)
    THEN
        RAISE EXCEPTION 'MONTO_GRUPO_DESEMBOLSO_INVALIDO';
    END IF;

    -- Validar distribucion

    IF p_distribucion IS NULL
        OR jsonb_typeof(p_distribucion) <> 'array'
    THEN
        RAISE EXCEPTION 'DISTRIBUCION_DESEMBOLSO_INVALIDA';
    END IF;

    IF jsonb_array_length(p_distribucion) NOT BETWEEN 1 AND 100 THEN
        RAISE EXCEPTION 'CANTIDAD_DESEMBOLSOS_GRUPO_INVALIDA';
    END IF;

    v_referencia := NULLIF(btrim(p_referencia), '');
    v_observacion := NULLIF(btrim(p_observacion), '');

    -- Normalizar y validar los detalles

    FOR v_registro IN
        SELECT value
        FROM jsonb_array_elements(p_distribucion)
    LOOP
        IF jsonb_typeof(v_registro) <> 'object' THEN
            RAISE EXCEPTION 'DISTRIBUCION_DESEMBOLSO_INVALIDA';
        END IF;

        v_servicio_id :=
            (v_registro ->> 'pago_asesor_id')::uuid;

        v_operacion_detalle_id :=
            (v_registro ->> 'operacion_id')::uuid;

        v_version :=
            (v_registro ->> 'updated_at_esperado')::timestamptz;

        v_monto :=
            (v_registro ->> 'monto')::numeric;

        IF v_servicio_id IS NULL
            OR v_operacion_detalle_id IS NULL
            OR v_version IS NULL
            OR NOT isfinite(v_version)
        THEN
            RAISE EXCEPTION 'IDENTIFICADOR_DESEMBOLSO_ASESOR_INVALIDO';
        END IF;

        IF v_monto IS NULL
            OR v_monto <= 0
            OR v_monto > 999999999999.99
            OR v_monto <> round(v_monto, 2)
        THEN
            RAISE EXCEPTION 'MONTO_DESEMBOLSO_ASESOR_INVALIDO';
        END IF;

        -- Evitar servicios repetidos

        IF v_servicio_id = ANY(v_servicios_ids) THEN
            RAISE EXCEPTION 'SERVICIO_DUPLICADO_GRUPO_DESEMBOLSO';
        END IF;

        -- Evitar identificadores de operaciones repetidos

        IF v_operacion_detalle_id = ANY(v_operaciones_ids) THEN
            RAISE EXCEPTION 'OPERACION_DUPLICADA_GRUPO_DESEMBOLSO';
        END IF;

        v_servicios_ids :=
            array_append(v_servicios_ids, v_servicio_id);

        v_operaciones_ids :=
            array_append(v_operaciones_ids, v_operacion_detalle_id);

        v_total := v_total + v_monto;

        v_distribucion := v_distribucion || jsonb_build_array(
            jsonb_build_object(
                'pago_asesor_id', v_servicio_id,
                'operacion_id', v_operacion_detalle_id,
                'updated_at_esperado', v_version,
                'monto', round(v_monto, 2)
            )
        );
    END LOOP;

    -- El total del comprobante debe coincidir
    -- exactamente con su distribucion

    IF v_total <> p_monto_total THEN
        RAISE EXCEPTION 'DISTRIBUCION_NO_COINCIDE_MONTO_TOTAL';
    END IF;

    -- Ordenar para normalizar la operacion

    SELECT jsonb_agg(
        valor ORDER BY valor ->> 'pago_asesor_id'
    )
    INTO v_distribucion
    FROM jsonb_array_elements(v_distribucion) AS d(valor);

    -- Verificar idempotencia antes de comprobar versiones

    SELECT *
    INTO v_grupo
    FROM public.desembolsos_asesores_grupos
    WHERE id = p_operacion_id;

    IF FOUND THEN
        IF v_grupo.asesor_id IS DISTINCT FROM p_asesor_id
            OR v_grupo.semestre_id IS DISTINCT FROM p_semestre_id
            OR v_grupo.fecha IS DISTINCT FROM p_fecha
            OR v_grupo.monto_total IS DISTINCT FROM p_monto_total
            OR v_grupo.referencia IS DISTINCT FROM v_referencia
            OR v_grupo.observacion IS DISTINCT FROM v_observacion
            OR v_grupo.distribucion IS DISTINCT FROM v_distribucion
        THEN
            RAISE EXCEPTION 'OPERACION_GRUPO_DESEMBOLSO_INCOMPATIBLE';
        END IF;

        RETURN v_grupo.id;
    END IF;

    -- Comprobar todos los servicios antes de registrar pagos

    FOR v_registro IN
        SELECT value
        FROM jsonb_array_elements(v_distribucion)
    LOOP
        v_servicio_id :=
            (v_registro ->> 'pago_asesor_id')::uuid;

        v_version :=
            (v_registro ->> 'updated_at_esperado')::timestamptz;

        v_operacion_detalle_id :=
            (v_registro ->> 'operacion_id')::uuid;

        v_monto :=
            (v_registro ->> 'monto')::numeric;

        SELECT *
        INTO v_servicio
        FROM public.pagos_asesores
        WHERE id = v_servicio_id
        FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'SERVICIO_ASESOR_NO_ENCONTRADO';
        END IF;

        IF v_servicio.asesor_id IS DISTINCT FROM p_asesor_id
            OR v_servicio.semestre_id IS DISTINCT FROM p_semestre_id
        THEN
            RAISE EXCEPTION 'SERVICIO_NO_PERTENECE_GRUPO_DESEMBOLSO';
        END IF;

        IF v_servicio.updated_at IS DISTINCT FROM v_version THEN
            RAISE EXCEPTION 'VERSION_ASESORIA_DESACTUALIZADA';
        END IF;

        IF v_servicio.monto_total
            - v_servicio.monto_desembolsado <= 0
        THEN
            RAISE EXCEPTION 'ASESORIA_SIN_SALDO_PENDIENTE';
        END IF;

        IF v_monto >
            v_servicio.monto_total - v_servicio.monto_desembolsado
        THEN
            RAISE EXCEPTION 'DESEMBOLSO_ASESOR_SUPERA_SALDO';
        END IF;

        IF EXISTS (
            SELECT 1
            FROM public.desembolsos_asesores
            WHERE operacion_id = v_operacion_detalle_id
        ) THEN
            RAISE EXCEPTION 'OPERACION_DESEMBOLSO_ASESOR_INCOMPATIBLE';
        END IF;
    END LOOP;

    -- Registrar cabecera del desembolso agrupado

    INSERT INTO public.desembolsos_asesores_grupos (
        id,
        asesor_id,
        semestre_id,
        fecha,
        monto_total,
        referencia,
        observacion,
        distribucion
    )
    VALUES (
        p_operacion_id,
        p_asesor_id,
        p_semestre_id,
        p_fecha,
        p_monto_total,
        v_referencia,
        v_observacion,
        v_distribucion
    );

    -- Registrar desembolsos individuales
    -- El trigger existente actualiza cada saldo

    FOR v_registro IN
        SELECT value
        FROM jsonb_array_elements(v_distribucion)
    LOOP
        INSERT INTO public.desembolsos_asesores (
            pago_asesor_id,
            operacion_id,
            grupo_id,
            fecha,
            monto,
            referencia,
            observacion
        )
        VALUES (
            (v_registro ->> 'pago_asesor_id')::uuid,
            (v_registro ->> 'operacion_id')::uuid,
            p_operacion_id,
            p_fecha,
            (v_registro ->> 'monto')::numeric,
            v_referencia,
            v_observacion
        );
    END LOOP;

    RETURN p_operacion_id;
END;
$function$;

-- 7. Bloqueo economico compartido

CREATE TRIGGER trg_00_bloqueo_economico_sentencia
BEFORE INSERT OR UPDATE OR DELETE
ON public.desembolsos_asesores_grupos
FOR EACH STATEMENT
EXECUTE FUNCTION public.bloquear_operacion_economica();

-- 8. Seguridad RLS

ALTER TABLE public.desembolsos_asesores_grupos
ENABLE ROW LEVEL SECURITY;

CREATE POLICY bloquear_clientes
ON public.desembolsos_asesores_grupos
AS RESTRICTIVE
FOR ALL
TO anon, authenticated
USING (false)
WITH CHECK (false);

REVOKE ALL
ON TABLE public.desembolsos_asesores_grupos
FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT
ON TABLE public.desembolsos_asesores_grupos
TO service_role;

-- 9. Permisos de funciones

REVOKE ALL ON FUNCTION
    public.proteger_grupo_desembolso_asesor(),
    public.validar_pertenencia_grupo_desembolso(),
    public.verificar_integridad_grupo_desembolso(),
    public.registrar_desembolso_asesor_agrupado(
        uuid,
        uuid,
        uuid,
        date,
        numeric,
        text,
        text,
        jsonb
    )
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION
    public.registrar_desembolso_asesor_agrupado(
        uuid,
        uuid,
        uuid,
        date,
        numeric,
        text,
        text,
        jsonb
    )
TO service_role;

COMMENT ON TABLE public.desembolsos_asesores_grupos
IS 'Cabecera de desembolsos distribuidos entre servicios de un mismo asesor y semestre. No constituye un gasto adicional.';

COMMIT;