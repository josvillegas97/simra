
BEGIN;

-- =============================================
-- 1. GUARDADO TRANSACCIONAL DE TARIFAS
-- =============================================

CREATE OR REPLACE FUNCTION
public.guardar_tarifas_transaccional(
    p_tarifario_id uuid,
    p_tarifas jsonb
)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE

    v_bloqueado_at timestamptz;

    v_tarifa jsonb;

    v_responsabilidad_id uuid;

    v_tramo text;

    v_monto_unitario numeric;

    v_cantidad_referencia numeric;

    v_cantidad_guardada integer;

BEGIN

    -- =========================================
    -- VALIDAR IDENTIFICADOR DEL TARIFARIO
    -- =========================================

    IF p_tarifario_id IS NULL THEN

        RAISE EXCEPTION
            'TARIFARIO_INVALIDO'
        USING ERRCODE = 'P0001';

    END IF;


    -- =========================================
    -- VALIDAR ESTRUCTURA DEL JSON
    -- =========================================

    IF p_tarifas IS NULL
       OR jsonb_typeof(p_tarifas) <> 'array' THEN

        RAISE EXCEPTION
            'FORMATO_TARIFAS_INVALIDO'
        USING ERRCODE = 'P0001';

    END IF;


    IF jsonb_array_length(p_tarifas) = 0 THEN

        RAISE EXCEPTION
            'NO_EXISTEN_TARIFAS_PARA_GUARDAR'
        USING ERRCODE = 'P0001';

    END IF;


    -- =========================================
    -- VALIDAR EXISTENCIA Y PROTECCIÓN HISTÓRICA
    -- =========================================

    SELECT bloqueado_at
    INTO v_bloqueado_at

    FROM public.tarifarios

    WHERE id = p_tarifario_id

    FOR UPDATE;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'TARIFARIO_NO_ENCONTRADO'
        USING ERRCODE = 'P0001';

    END IF;


    IF v_bloqueado_at IS NOT NULL THEN

        RAISE EXCEPTION
            'TARIFARIO_PROTEGIDO'
        USING ERRCODE = 'P0001';

    END IF;


    -- =========================================
    -- VALIDAR CADA TARIFA RECIBIDA
    -- =========================================

    FOR v_tarifa IN

        SELECT value
        FROM jsonb_array_elements(p_tarifas)

    LOOP

        -- Validar estructura individual.

        IF jsonb_typeof(v_tarifa)
           IS DISTINCT FROM 'object' THEN

            RAISE EXCEPTION
                'ESTRUCTURA_TARIFA_INVALIDA'
            USING ERRCODE = 'P0001';

        END IF;


        -- Validar campos obligatorios y sus tipos.

        IF jsonb_typeof(
            v_tarifa -> 'responsabilidad_id'
        ) IS DISTINCT FROM 'string'

        OR jsonb_typeof(
            v_tarifa -> 'tramo'
        ) IS DISTINCT FROM 'string'

        OR jsonb_typeof(
            v_tarifa -> 'monto_unitario'
        ) IS DISTINCT FROM 'number'

        OR jsonb_typeof(
            v_tarifa -> 'cantidad_referencia'
        ) IS DISTINCT FROM 'number' THEN

            RAISE EXCEPTION
                'CAMPOS_TARIFA_INVALIDOS'
            USING ERRCODE = 'P0001';

        END IF;


        -- Validar formato UUID.

        IF (v_tarifa ->> 'responsabilidad_id')
           !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        THEN

            RAISE EXCEPTION
                'RESPONSABILIDAD_INVALIDA'
            USING ERRCODE = 'P0001';

        END IF;


        -- Obtener los valores.

        v_responsabilidad_id :=
            (v_tarifa ->> 'responsabilidad_id')::uuid;

        v_tramo :=
            v_tarifa ->> 'tramo';

        v_monto_unitario :=
            (v_tarifa ->> 'monto_unitario')::numeric;

        v_cantidad_referencia :=
            (v_tarifa ->> 'cantidad_referencia')::numeric;


        -- =====================================
        -- VALIDAR RESPONSABILIDAD
        -- =====================================

        IF NOT EXISTS (

            SELECT 1

            FROM public.responsabilidades r

            WHERE r.id = v_responsabilidad_id

            AND r.principal =
                'Elaboracion de materiales academicos'

        ) THEN

            RAISE EXCEPTION
                'RESPONSABILIDAD_NO_PERMITIDA'
            USING ERRCODE = 'P0001';

        END IF;


        -- =====================================
        -- VALIDAR TRAMO DE CRÉDITOS
        -- =====================================

        IF v_tramo NOT IN (
            'hasta_2',
            '3_a_5',
            '6_o_mas'
        ) THEN

            RAISE EXCEPTION
                'TRAMO_CREDITOS_INVALIDO'
            USING ERRCODE = 'P0001';

        END IF;


        -- =====================================
        -- VALIDAR MONTO UNITARIO
        -- =====================================

        IF v_monto_unitario < 0

           OR v_monto_unitario >
               9999999999.99

           OR v_monto_unitario <>
               round(v_monto_unitario, 2)

        THEN

            RAISE EXCEPTION
                'MONTO_UNITARIO_INVALIDO'
            USING ERRCODE = 'P0001';

        END IF;


        -- =====================================
        -- VALIDAR CANTIDAD DE REFERENCIA
        -- =====================================

        IF v_cantidad_referencia <= 0

           OR v_cantidad_referencia >
               2147483647

           OR v_cantidad_referencia <>
               trunc(v_cantidad_referencia)

        THEN

            RAISE EXCEPTION
                'CANTIDAD_REFERENCIA_INVALIDA'
            USING ERRCODE = 'P0001';

        END IF;

    END LOOP;


    -- =========================================
    -- IMPEDIR TARIFAS DUPLICADAS EN EL JSON
    -- =========================================

    IF EXISTS (

        SELECT 1

        FROM jsonb_array_elements(p_tarifas) AS elemento

        GROUP BY

            (elemento ->> 'responsabilidad_id')::uuid,

            elemento ->> 'tramo'

        HAVING COUNT(*) > 1

    ) THEN

        RAISE EXCEPTION
            'TARIFAS_DUPLICADAS_EN_SOLICITUD'
        USING ERRCODE = 'P0001';

    END IF;


    -- =========================================
    -- REGISTRAR O ACTUALIZAR TARIFAS
    -- =========================================

    INSERT INTO public.tarifas (
        tarifario_id,
        responsabilidad_id,
        tramo,
        monto_unitario,
        cantidad_referencia
    )

    SELECT

        p_tarifario_id,

        (elemento ->> 'responsabilidad_id')::uuid,

        elemento ->> 'tramo',

        (elemento ->> 'monto_unitario')::numeric,

        (elemento ->> 'cantidad_referencia')::integer

    FROM jsonb_array_elements(p_tarifas) AS elemento

    ON CONFLICT (
        tarifario_id,
        responsabilidad_id,
        tramo
    )

    DO UPDATE SET

        monto_unitario =
            EXCLUDED.monto_unitario,

        cantidad_referencia =
            EXCLUDED.cantidad_referencia,

        updated_at = now();


    -- =========================================
    -- OBTENER CANTIDAD DE TARIFAS GUARDADAS
    -- =========================================

    GET DIAGNOSTICS
        v_cantidad_guardada = ROW_COUNT;


    -- Actualizar fecha del tarifario.

    UPDATE public.tarifarios

    SET updated_at = now()

    WHERE id = p_tarifario_id;


    RETURN v_cantidad_guardada;

END;
$$;


-- =============================================
-- 2. RESTRINGIR PERMISOS DE EJECUCIÓN
-- =============================================

REVOKE ALL

ON FUNCTION public.guardar_tarifas_transaccional(
    uuid,
    jsonb
)

FROM PUBLIC, anon, authenticated;


GRANT EXECUTE

ON FUNCTION public.guardar_tarifas_transaccional(
    uuid,
    jsonb
)

TO service_role;


COMMIT;
