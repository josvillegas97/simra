BEGIN;

-- =============================================
-- 1. CONFIGURACION ECONOMICA POR SEMESTRE
-- =============================================

CREATE TABLE public.montos_equipos_diseno (
    id uuid PRIMARY KEY
        DEFAULT gen_random_uuid(),

    semestre_id uuid NOT NULL
        REFERENCES public.semestres(id),

    concepto text NOT NULL,

    monto_asignado numeric(14,2) NOT NULL,

    observacion text NOT NULL,

    created_at timestamptz NOT NULL
        DEFAULT now(),

    updated_at timestamptz NOT NULL
        DEFAULT now(),

    CONSTRAINT montos_equipos_diseno_concepto_check
        CHECK (
            concepto IN (
                'equipo_extras',
                'disenadores_externos'
            )
        ),

    CONSTRAINT montos_equipos_diseno_monto_check
        CHECK (
            monto_asignado >= 0
            AND monto_asignado <= 999999999999.99
        ),

    CONSTRAINT montos_equipos_diseno_observacion_check
        CHECK (
            char_length(btrim(observacion))
            BETWEEN 1 AND 2000
        ),

    CONSTRAINT montos_equipos_diseno_semestre_concepto_key
        UNIQUE (semestre_id, concepto)
);

COMMENT ON TABLE public.montos_equipos_diseno
IS 'Montos asignados a equipos de produccion academica por semestre. No representan remuneraciones ni desembolsos efectivos.';

-- =============================================
-- 2. HISTORIAL ECONOMICO
-- =============================================

CREATE TABLE public.montos_equipos_diseno_historial (
    id uuid PRIMARY KEY
        DEFAULT gen_random_uuid(),

    monto_equipo_id uuid NOT NULL
        REFERENCES public.montos_equipos_diseno(id),

    tipo_operacion text NOT NULL,

    monto_anterior numeric(14,2),

    monto_nuevo numeric(14,2) NOT NULL,

    observacion text NOT NULL,

    created_at timestamptz NOT NULL
        DEFAULT clock_timestamp(),

    CONSTRAINT montos_equipos_historial_operacion_check
        CHECK (
            tipo_operacion IN (
                'creacion',
                'ajuste'
            )
        ),

    CONSTRAINT montos_equipos_historial_monto_check
        CHECK (
            monto_nuevo BETWEEN 0 AND 999999999999.99
            AND (
                monto_anterior IS NULL
                OR monto_anterior
                    BETWEEN 0 AND 999999999999.99
            )
        ),

    CONSTRAINT montos_equipos_historial_coherencia_check
        CHECK (
            (
                tipo_operacion = 'creacion'
                AND monto_anterior IS NULL
            )
            OR
            (
                tipo_operacion = 'ajuste'
                AND monto_anterior IS NOT NULL
                AND monto_anterior <> monto_nuevo
            )
        )
);

CREATE INDEX idx_montos_equipos_historial_monto
ON public.montos_equipos_diseno_historial (
    monto_equipo_id,
    created_at DESC
);

-- =============================================
-- 3. BLOQUEO ECONOMICO COMPARTIDO
-- =============================================

CREATE TRIGGER trg_00_bloqueo_economico_sentencia
BEFORE INSERT OR UPDATE OR DELETE OR TRUNCATE
ON public.montos_equipos_diseno
FOR EACH STATEMENT
EXECUTE FUNCTION
    public.bloquear_operacion_economica();

-- =============================================
-- 4. PROTEGER REGISTROS ECONOMICOS
-- =============================================

CREATE OR REPLACE FUNCTION
    public.proteger_monto_equipo_diseno()

RETURNS trigger

LANGUAGE plpgsql

SET search_path = ''

AS $function$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION
            'MONTO_EQUIPO_DISENO_NO_ELIMINABLE';
    END IF;

    IF NEW.id IS DISTINCT FROM OLD.id
        OR NEW.semestre_id IS DISTINCT FROM OLD.semestre_id
        OR NEW.concepto IS DISTINCT FROM OLD.concepto
        OR NEW.created_at IS DISTINCT FROM OLD.created_at
    THEN
        RAISE EXCEPTION
            'IDENTIDAD_MONTO_EQUIPO_DISENO_PROTEGIDA';
    END IF;

    IF NEW.monto_asignado IS DISTINCT FROM OLD.monto_asignado
        AND NULLIF(btrim(NEW.observacion), '') IS NULL
    THEN
        RAISE EXCEPTION
            'JUSTIFICACION_MONTO_EQUIPO_REQUERIDA';
    END IF;

    RETURN NEW;
END;
$function$;

CREATE TRIGGER trg_proteger_monto_equipo_diseno
BEFORE UPDATE OR DELETE
ON public.montos_equipos_diseno
FOR EACH ROW
EXECUTE FUNCTION
    public.proteger_monto_equipo_diseno();

-- =============================================
-- 5. CONTROL DE VERSIONES
-- =============================================

CREATE TRIGGER trg_98_version_economica
BEFORE UPDATE
ON public.montos_equipos_diseno
FOR EACH ROW
EXECUTE FUNCTION
    public.actualizar_version_economica();

-- =============================================
-- 6. REGISTRAR HISTORIAL AUTOMATICAMENTE
-- =============================================

CREATE OR REPLACE FUNCTION
    public.registrar_historial_monto_equipo_diseno()

RETURNS trigger

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = ''

AS $function$
BEGIN

    IF TG_OP = 'INSERT' THEN

        INSERT INTO public.montos_equipos_diseno_historial (
            monto_equipo_id,
            tipo_operacion,
            monto_anterior,
            monto_nuevo,
            observacion
        )
        VALUES (
            NEW.id,
            'creacion',
            NULL,
            NEW.monto_asignado,
            NEW.observacion
        );

    ELSIF NEW.monto_asignado IS DISTINCT FROM OLD.monto_asignado
    THEN

        INSERT INTO public.montos_equipos_diseno_historial (
            monto_equipo_id,
            tipo_operacion,
            monto_anterior,
            monto_nuevo,
            observacion
        )
        VALUES (
            NEW.id,
            'ajuste',
            OLD.monto_asignado,
            NEW.monto_asignado,
            NEW.observacion
        );

    END IF;

    RETURN NEW;
END;
$function$;

CREATE TRIGGER trg_registrar_historial_monto_equipo
AFTER INSERT OR UPDATE
ON public.montos_equipos_diseno
FOR EACH ROW
EXECUTE FUNCTION
    public.registrar_historial_monto_equipo_diseno();

-- =============================================
-- 7. PROTEGER HISTORIAL
-- =============================================

CREATE OR REPLACE FUNCTION
    public.proteger_historial_monto_equipo_diseno()

RETURNS trigger

LANGUAGE plpgsql

SET search_path = ''

AS $function$
BEGIN
    RAISE EXCEPTION
        'HISTORIAL_MONTO_EQUIPO_DISENO_INMUTABLE';
END;
$function$;

CREATE TRIGGER trg_proteger_historial_monto_equipo
BEFORE UPDATE OR DELETE
ON public.montos_equipos_diseno_historial
FOR EACH ROW
EXECUTE FUNCTION
    public.proteger_historial_monto_equipo_diseno();

CREATE TRIGGER trg_proteger_truncate_historial_monto_equipo
BEFORE TRUNCATE
ON public.montos_equipos_diseno_historial
FOR EACH STATEMENT
EXECUTE FUNCTION
    public.proteger_historial_monto_equipo_diseno();

CREATE TRIGGER trg_proteger_truncate_monto_equipo
BEFORE TRUNCATE
ON public.montos_equipos_diseno
FOR EACH STATEMENT
EXECUTE FUNCTION
    public.proteger_historial_monto_equipo_diseno();

-- =============================================
-- 8. VALIDACIONES ECONOMICAS
-- =============================================

CREATE OR REPLACE FUNCTION
    public.validar_datos_monto_equipo_diseno(
        p_concepto text,
        p_monto_asignado numeric,
        p_observacion text
    )

RETURNS void

LANGUAGE plpgsql

SET search_path = ''

AS $function$
BEGIN

    IF p_concepto IS NULL
        OR p_concepto NOT IN (
            'equipo_extras',
            'disenadores_externos'
        )
    THEN
        RAISE EXCEPTION
            'CONCEPTO_EQUIPO_DISENO_INVALIDO';
    END IF;

    IF p_monto_asignado IS NULL
        OR p_monto_asignado < 0
        OR p_monto_asignado > 999999999999.99
        OR p_monto_asignado <>
            trunc(p_monto_asignado, 2)
    THEN
        RAISE EXCEPTION
            'MONTO_EQUIPO_DISENO_INVALIDO';
    END IF;

    IF p_observacion IS NULL
        OR char_length(btrim(p_observacion))
            NOT BETWEEN 1 AND 2000
    THEN
        RAISE EXCEPTION
            'JUSTIFICACION_MONTO_EQUIPO_REQUERIDA';
    END IF;

END;
$function$;

-- =============================================
-- 9. RPC CREAR MONTO ASIGNADO
-- =============================================

CREATE OR REPLACE FUNCTION
    public.crear_monto_equipo_diseno_transaccional(
        p_semestre_id uuid,
        p_concepto text,
        p_monto_asignado numeric,
        p_observacion text
    )

RETURNS uuid

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = ''

AS $function$
DECLARE
    v_id uuid;
BEGIN

    PERFORM public.adquirir_bloqueo_economico();

    PERFORM public.validar_datos_monto_equipo_diseno(
        p_concepto,
        p_monto_asignado,
        p_observacion
    );

    IF NOT EXISTS (
        SELECT 1
        FROM public.semestres
        WHERE id = p_semestre_id
    ) THEN
        RAISE EXCEPTION
            'SEMESTRE_NO_ENCONTRADO';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.montos_equipos_diseno
        WHERE semestre_id = p_semestre_id
        AND concepto = p_concepto
    ) THEN
        RAISE EXCEPTION
            'MONTO_EQUIPO_DISENO_YA_REGISTRADO';
    END IF;

    INSERT INTO public.montos_equipos_diseno (
        semestre_id,
        concepto,
        monto_asignado,
        observacion
    )
    VALUES (
        p_semestre_id,
        p_concepto,
        p_monto_asignado,
        btrim(p_observacion)
    )
    RETURNING id INTO v_id;

    RETURN v_id;

END;
$function$;

-- =============================================
-- 10. RPC ACTUALIZAR MONTO ASIGNADO
-- =============================================

CREATE OR REPLACE FUNCTION
    public.actualizar_monto_equipo_diseno_transaccional(
        p_monto_equipo_id uuid,
        p_updated_at_esperado timestamptz,
        p_monto_asignado numeric,
        p_observacion text
    )

RETURNS uuid

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = ''

AS $function$
DECLARE
    v_registro public.montos_equipos_diseno%ROWTYPE;
BEGIN

    PERFORM public.adquirir_bloqueo_economico();

    SELECT *
    INTO v_registro
    FROM public.montos_equipos_diseno
    WHERE id = p_monto_equipo_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION
            'MONTO_EQUIPO_DISENO_NO_ENCONTRADO';
    END IF;

    IF v_registro.updated_at
        IS DISTINCT FROM p_updated_at_esperado
    THEN
        RAISE EXCEPTION
            'VERSION_MONTO_EQUIPO_DESACTUALIZADA';
    END IF;

    PERFORM public.validar_datos_monto_equipo_diseno(
        v_registro.concepto,
        p_monto_asignado,
        p_observacion
    );

    IF v_registro.monto_asignado = p_monto_asignado
    THEN
        RAISE EXCEPTION
            'MONTO_EQUIPO_DISENO_SIN_CAMBIOS';
    END IF;

    UPDATE public.montos_equipos_diseno
    SET
        monto_asignado = p_monto_asignado,
        observacion = btrim(p_observacion)
    WHERE id = p_monto_equipo_id;

    RETURN p_monto_equipo_id;

END;
$function$;

-- =============================================
-- 11. SEGURIDAD RLS
-- =============================================

ALTER TABLE public.montos_equipos_diseno
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.montos_equipos_diseno_historial
ENABLE ROW LEVEL SECURITY;

CREATE POLICY bloquear_clientes
ON public.montos_equipos_diseno
AS RESTRICTIVE
FOR ALL
TO anon, authenticated
USING (false)
WITH CHECK (false);

CREATE POLICY bloquear_clientes
ON public.montos_equipos_diseno_historial
AS RESTRICTIVE
FOR ALL
TO anon, authenticated
USING (false)
WITH CHECK (false);

-- =============================================
-- 12. PERMISOS DE TABLAS
-- =============================================

REVOKE ALL ON TABLE
    public.montos_equipos_diseno,
    public.montos_equipos_diseno_historial
FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT ON TABLE
    public.montos_equipos_diseno,
    public.montos_equipos_diseno_historial
TO service_role;

-- =============================================
-- 13. PERMISOS DE FUNCIONES
-- =============================================

REVOKE ALL ON FUNCTION
    public.proteger_monto_equipo_diseno(),
    public.registrar_historial_monto_equipo_diseno(),
    public.proteger_historial_monto_equipo_diseno(),
    public.validar_datos_monto_equipo_diseno(
        text,
        numeric,
        text
    ),
    public.crear_monto_equipo_diseno_transaccional(
        uuid,
        text,
        numeric,
        text
    ),
    public.actualizar_monto_equipo_diseno_transaccional(
        uuid,
        timestamptz,
        numeric,
        text
    )
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION
    public.crear_monto_equipo_diseno_transaccional(
        uuid,
        text,
        numeric,
        text
    ),
    public.actualizar_monto_equipo_diseno_transaccional(
        uuid,
        timestamptz,
        numeric,
        text
    )
TO service_role;

COMMIT;