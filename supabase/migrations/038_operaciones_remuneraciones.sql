BEGIN;

-- =============================================
-- MIGRACION 038
-- OPERACIONES TRANSACCIONALES DE REMUNERACIONES
-- =============================================


-- =============================================
-- 1. VALIDAR PARAMETROS ECONOMICOS
-- =============================================

CREATE OR REPLACE FUNCTION
    public.validar_parametros_remuneracion(

        p_modalidad_calculo text,

        p_porcentaje_descuento numeric,

        p_monto_personalizado numeric

    )

RETURNS void

LANGUAGE plpgsql

SECURITY INVOKER

SET search_path = ''

AS $function$

BEGIN

    IF p_modalidad_calculo IS NULL

        OR p_modalidad_calculo NOT IN (
            'completo',
            'porcentual',
            'personalizado'
        )

    THEN

        RAISE EXCEPTION
            'MODALIDAD_REMUNERACION_INVALIDA';

    END IF;


    IF p_modalidad_calculo = 'porcentual' THEN

        IF p_porcentaje_descuento IS NULL

            OR p_porcentaje_descuento <= 0

            OR p_porcentaje_descuento > 100

            OR p_porcentaje_descuento
                <> round(p_porcentaje_descuento, 2)

        THEN

            RAISE EXCEPTION
                'PORCENTAJE_DESCUENTO_INVALIDO';

        END IF;

    END IF;


    IF p_modalidad_calculo = 'personalizado' THEN

        IF p_monto_personalizado IS NULL

            OR p_monto_personalizado < 0

            OR p_monto_personalizado > 9999999999.99

            OR p_monto_personalizado
                <> round(p_monto_personalizado, 2)

        THEN

            RAISE EXCEPTION
                'MONTO_REMUNERACION_INVALIDO';

        END IF;

    END IF;

END;

$function$;


-- =============================================
-- 2. CREAR REMUNERACION
-- =============================================

CREATE OR REPLACE FUNCTION
    public.crear_remuneracion_transaccional(

        p_trabajo_id uuid,

        p_trabajo_updated_at_esperado timestamptz,

        p_modalidad_calculo text,

        p_porcentaje_descuento numeric,

        p_monto_personalizado numeric,

        p_justificacion_ajuste text,

        p_observacion text

    )

RETURNS uuid

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = ''

AS $function$

DECLARE

    v_trabajo_updated_at timestamptz;

    v_remuneracion_id uuid;

BEGIN

    -- Adquirir bloqueo economico global.

    PERFORM public.adquirir_bloqueo_economico();


    -- Validar parametros recibidos.

    PERFORM public.validar_parametros_remuneracion(

        p_modalidad_calculo,

        p_porcentaje_descuento,

        p_monto_personalizado

    );


    -- Bloquear el trabajo realizado.

    SELECT tr.updated_at

    INTO v_trabajo_updated_at

    FROM public.trabajos_realizados tr

    WHERE tr.id = p_trabajo_id

    FOR UPDATE;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'TRABAJO_NO_ENCONTRADO';

    END IF;


    -- Verificar version del trabajo.

    IF v_trabajo_updated_at

        IS DISTINCT FROM
            p_trabajo_updated_at_esperado

    THEN

        RAISE EXCEPTION
            'VERSION_TRABAJO_DESACTUALIZADA';

    END IF;


    -- Impedir registros duplicados.

    IF EXISTS (

        SELECT 1

        FROM public.remuneraciones r

        WHERE r.trabajo_id = p_trabajo_id

    ) THEN

        RAISE EXCEPTION
            'REMUNERACION_YA_REGISTRADA';

    END IF;


    -- Registrar remuneracion.
    -- La migracion 037 calcula el monto base
    -- y el monto final mediante triggers.

    INSERT INTO public.remuneraciones (

        trabajo_id,

        monto,

        modalidad_calculo,

        porcentaje_descuento,

        justificacion_ajuste,

        estado_administrativo,

        observacion

    )

    VALUES (

        p_trabajo_id,

        CASE

            WHEN p_modalidad_calculo = 'personalizado'

                THEN p_monto_personalizado

            ELSE 0

        END,

        p_modalidad_calculo,

        CASE

            WHEN p_modalidad_calculo = 'porcentual'

                THEN p_porcentaje_descuento

            ELSE NULL

        END,

        NULLIF(
            btrim(p_justificacion_ajuste),
            ''
        ),

        'Pendiente',

        NULLIF(
            btrim(p_observacion),
            ''
        )

    )

    RETURNING id

    INTO v_remuneracion_id;


    RETURN v_remuneracion_id;

END;

$function$;


-- =============================================
-- 3. ACTUALIZAR REMUNERACION
-- =============================================

CREATE OR REPLACE FUNCTION
    public.actualizar_remuneracion_transaccional(

        p_remuneracion_id uuid,

        p_updated_at_esperado timestamptz,

        p_modalidad_calculo text,

        p_porcentaje_descuento numeric,

        p_monto_personalizado numeric,

        p_justificacion_ajuste text,

        p_observacion text

    )

RETURNS uuid

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = ''

AS $function$

DECLARE

    v_remuneracion public.remuneraciones%ROWTYPE;

BEGIN

    PERFORM public.adquirir_bloqueo_economico();


    PERFORM public.validar_parametros_remuneracion(

        p_modalidad_calculo,

        p_porcentaje_descuento,

        p_monto_personalizado

    );


    -- Bloquear remuneracion existente.

    SELECT r.*

    INTO v_remuneracion

    FROM public.remuneraciones r

    WHERE r.id = p_remuneracion_id

    FOR UPDATE;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'REMUNERACION_NO_ENCONTRADA';

    END IF;


    -- Verificar version.

    IF v_remuneracion.updated_at

        IS DISTINCT FROM p_updated_at_esperado

    THEN

        RAISE EXCEPTION
            'VERSION_REMUNERACION_DESACTUALIZADA';

    END IF;


    -- Actualizar exclusivamente informacion
    -- relacionada con el ajuste economico.

    UPDATE public.remuneraciones

    SET

        modalidad_calculo =
            p_modalidad_calculo,

        porcentaje_descuento =

            CASE

                WHEN p_modalidad_calculo = 'porcentual'

                    THEN p_porcentaje_descuento

                ELSE NULL

            END,

        monto =

            CASE

                WHEN p_modalidad_calculo = 'personalizado'

                    THEN p_monto_personalizado

                ELSE v_remuneracion.monto

            END,

        justificacion_ajuste =

            NULLIF(
                btrim(p_justificacion_ajuste),
                ''
            ),

        observacion =

            NULLIF(
                btrim(p_observacion),
                ''
            )

    WHERE id = p_remuneracion_id;


    RETURN p_remuneracion_id;

END;

$function$;


-- =============================================
-- 4. ACTUALIZAR ESTADO ADMINISTRATIVO
-- =============================================

CREATE OR REPLACE FUNCTION
    public.actualizar_estado_remuneracion_transaccional(

        p_remuneracion_id uuid,

        p_updated_at_esperado timestamptz,

        p_estado_administrativo text

    )

RETURNS uuid

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = ''

AS $function$

DECLARE

    v_remuneracion public.remuneraciones%ROWTYPE;

BEGIN

    PERFORM public.adquirir_bloqueo_economico();


    -- Validar estado administrativo.

    IF p_estado_administrativo IS NULL

        OR p_estado_administrativo NOT IN (

            'Pendiente',

            'En proceso',

            'Aprobado'

        )

    THEN

        RAISE EXCEPTION
            'ESTADO_ADMINISTRATIVO_INVALIDO';

    END IF;


    -- Bloquear remuneracion.

    SELECT r.*

    INTO v_remuneracion

    FROM public.remuneraciones r

    WHERE r.id = p_remuneracion_id

    FOR UPDATE;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'REMUNERACION_NO_ENCONTRADA';

    END IF;


    -- Verificar version.

    IF v_remuneracion.updated_at

        IS DISTINCT FROM p_updated_at_esperado

    THEN

        RAISE EXCEPTION
            'VERSION_REMUNERACION_DESACTUALIZADA';

    END IF;


    -- Evitar actualizaciones innecesarias.

    IF v_remuneracion.estado_administrativo

        IS DISTINCT FROM p_estado_administrativo

    THEN

        UPDATE public.remuneraciones

        SET estado_administrativo =
            p_estado_administrativo

        WHERE id = p_remuneracion_id;

    END IF;


    RETURN p_remuneracion_id;

END;

$function$;


-- =============================================
-- 5. SEGURIDAD DE FUNCIONES
-- =============================================

REVOKE ALL

ON FUNCTION public.validar_parametros_remuneracion(
    text,
    numeric,
    numeric
)

FROM PUBLIC, anon, authenticated, service_role;


REVOKE ALL

ON FUNCTION public.crear_remuneracion_transaccional(
    uuid,
    timestamptz,
    text,
    numeric,
    numeric,
    text,
    text
)

FROM PUBLIC, anon, authenticated, service_role;


REVOKE ALL

ON FUNCTION public.actualizar_remuneracion_transaccional(
    uuid,
    timestamptz,
    text,
    numeric,
    numeric,
    text,
    text
)

FROM PUBLIC, anon, authenticated, service_role;


REVOKE ALL

ON FUNCTION public.actualizar_estado_remuneracion_transaccional(
    uuid,
    timestamptz,
    text
)

FROM PUBLIC, anon, authenticated, service_role;


-- =============================================
-- 6. AUTORIZAR OPERACIONES AL SERVIDOR
-- =============================================

GRANT EXECUTE

ON FUNCTION public.crear_remuneracion_transaccional(
    uuid,
    timestamptz,
    text,
    numeric,
    numeric,
    text,
    text
)

TO service_role;


GRANT EXECUTE

ON FUNCTION public.actualizar_remuneracion_transaccional(
    uuid,
    timestamptz,
    text,
    numeric,
    numeric,
    text,
    text
)

TO service_role;


GRANT EXECUTE

ON FUNCTION public.actualizar_estado_remuneracion_transaccional(
    uuid,
    timestamptz,
    text
)

TO service_role;


-- =============================================
-- 7. DOCUMENTACION
-- =============================================

COMMENT ON FUNCTION
    public.crear_remuneracion_transaccional(
        uuid,
        timestamptz,
        text,
        numeric,
        numeric,
        text,
        text
    )

IS 'Registra una remuneracion docente
con bloqueo economico y control de versiones.';


COMMENT ON FUNCTION
    public.actualizar_remuneracion_transaccional(
        uuid,
        timestamptz,
        text,
        numeric,
        numeric,
        text,
        text
    )

IS 'Actualiza los ajustes economicos
con proteccion del importe base historico
y los desembolsos registrados.';


COMMENT ON FUNCTION
    public.actualizar_estado_remuneracion_transaccional(
        uuid,
        timestamptz,
        text
    )

IS 'Actualiza el estado administrativo
sin modificar los importes economicos.';


COMMIT;