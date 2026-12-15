-- =====================================================
-- SIMRA - MONITOREO ACADEMICO
-- ETAPA 32.2
-- MIGRACION 055
-- CREACION MASIVA DE UNIDADES Y SESIONES
-- =====================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

-- =====================================================
-- 1. FUNCION TRANSACCIONAL
-- =====================================================

CREATE FUNCTION public.crear_estructura_academica_masiva(
    p_monitoreo_curso_id uuid,
    p_cantidades_sesiones integer[],
    p_ultima_unidad_esperada integer,
    p_ultima_sesion_esperada integer
)
RETURNS jsonb

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = ''

AS $func$

DECLARE

    v_total_unidades integer;

    v_total_sesiones integer := 0;

    v_ultima_unidad integer;

    v_ultima_sesion integer;

    v_numero_unidad integer;

    v_numero_sesion integer;

    v_unidad_id uuid;

    v_cantidad integer;

BEGIN

    -- =================================================
    -- 1.1. VALIDAR PARAMETROS
    -- =================================================

    IF p_monitoreo_curso_id IS NULL THEN

        RAISE EXCEPTION 'CURSO_MONITOREO_INVALIDO';

    END IF;

    IF p_cantidades_sesiones IS NULL
        OR cardinality(p_cantidades_sesiones) = 0
        OR array_ndims(p_cantidades_sesiones) <> 1
    THEN

        RAISE EXCEPTION 'ESTRUCTURA_MASIVA_INVALIDA';

    END IF;

    IF p_ultima_unidad_esperada IS NULL
        OR p_ultima_unidad_esperada < 0
        OR p_ultima_sesion_esperada IS NULL
        OR p_ultima_sesion_esperada < 0
    THEN

        RAISE EXCEPTION 'NUMERACION_ESTRUCTURA_INVALIDA';

    END IF;

    -- =================================================
    -- 1.2. VALIDAR CANTIDADES
    -- =================================================

    v_total_unidades :=
        cardinality(p_cantidades_sesiones);

    IF v_total_unidades > 50 THEN

        RAISE EXCEPTION 'LIMITE_UNIDADES_SUPERADO';

    END IF;

    FOREACH v_cantidad IN ARRAY p_cantidades_sesiones

    LOOP

        IF v_cantidad IS NULL
            OR v_cantidad < 0
            OR v_cantidad > 200
        THEN

            RAISE EXCEPTION 'CANTIDAD_SESIONES_INVALIDA';

        END IF;

        v_total_sesiones :=
            v_total_sesiones + v_cantidad;

    END LOOP;

    IF v_total_sesiones > 200 THEN

        RAISE EXCEPTION 'LIMITE_SESIONES_SUPERADO';

    END IF;

    -- =================================================
    -- 1.3. ADQUIRIR BLOQUEO TRANSACCIONAL EXISTENTE
    -- =================================================

    PERFORM public.monitoreo_051_bloqueo();

    -- =================================================
    -- 1.4. VALIDAR CURSO
    -- =================================================

    PERFORM 1

    FROM public.monitoreo_cursos

    WHERE id = p_monitoreo_curso_id

    FOR UPDATE;

    IF NOT FOUND THEN

        RAISE EXCEPTION 'CURSO_MONITOREO_NO_EXISTE';

    END IF;

    -- =================================================
    -- 1.5. RECUPERAR NUMERACION REAL
    -- =================================================

    SELECT COALESCE(MAX(numero), 0)

    INTO v_ultima_unidad

    FROM public.monitoreo_unidades

    WHERE monitoreo_curso_id = p_monitoreo_curso_id;

    SELECT COALESCE(MAX(numero), 0)

    INTO v_ultima_sesion

    FROM public.monitoreo_sesiones

    WHERE monitoreo_curso_id = p_monitoreo_curso_id;

    -- =================================================
    -- 1.6. PROTEGER CONTRA OPERACIONES CONCURRENTES
    -- =================================================

    IF v_ultima_unidad <> p_ultima_unidad_esperada
        OR v_ultima_sesion <> p_ultima_sesion_esperada
    THEN

        RAISE EXCEPTION 'ESTRUCTURA_ACADEMICA_MODIFICADA';

    END IF;

    -- =================================================
    -- 1.7. VALIDAR LIMITE DE NUMERACION
    -- =================================================

    IF v_ultima_unidad::bigint + v_total_unidades
        > 2147483647

        OR v_ultima_sesion::bigint + v_total_sesiones
        > 2147483647

    THEN

        RAISE EXCEPTION 'LIMITE_NUMERACION_SUPERADO';

    END IF;

    -- =================================================
    -- 1.8. INICIALIZAR NUMERACION
    -- =================================================

    v_numero_unidad := v_ultima_unidad;

    v_numero_sesion := v_ultima_sesion;

    -- =================================================
    -- 1.9. CREAR UNIDADES Y SESIONES
    -- =================================================

    FOREACH v_cantidad IN ARRAY p_cantidades_sesiones

    LOOP

        v_numero_unidad := v_numero_unidad + 1;

        INSERT INTO public.monitoreo_unidades (
            monitoreo_curso_id,
            numero,
            nombre,
            activo
        )

        VALUES (
            p_monitoreo_curso_id,
            v_numero_unidad,
            NULL,
            true
        )

        RETURNING id INTO v_unidad_id;

        -- =============================================
        -- CREAR SESIONES DE LA UNIDAD
        -- =============================================

        FOR v_indice IN 1..v_cantidad

        LOOP

            v_numero_sesion := v_numero_sesion + 1;

            INSERT INTO public.monitoreo_sesiones (
                monitoreo_curso_id,
                unidad_id,
                numero,
                nombre,
                tipo_sesion,
                activo
            )

            VALUES (
                p_monitoreo_curso_id,
                v_unidad_id,
                v_numero_sesion,
                NULL,
                'recursos',
                true
            );

        END LOOP;

    END LOOP;

    -- =================================================
    -- 1.10. RESULTADO DE LA OPERACION
    -- =================================================

    RETURN jsonb_build_object(
        'monitoreo_curso_id',
        p_monitoreo_curso_id,

        'unidades_creadas',
        v_total_unidades,

        'sesiones_creadas',
        v_total_sesiones,

        'ultima_unidad',
        v_numero_unidad,

        'ultima_sesion',
        v_numero_sesion
    );

END;

$func$;

-- =====================================================
-- 2. SEGURIDAD
-- =====================================================

REVOKE ALL ON FUNCTION
public.crear_estructura_academica_masiva(
    uuid,
    integer[],
    integer,
    integer
)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
public.crear_estructura_academica_masiva(
    uuid,
    integer[],
    integer,
    integer
)
TO service_role;

-- =====================================================
-- 3. DOCUMENTACION
-- =====================================================

COMMENT ON FUNCTION
public.crear_estructura_academica_masiva(
    uuid,
    integer[],
    integer,
    integer
)
IS 'Creacion transaccional de unidades y sesiones academicas con numeracion consecutiva y proteccion contra concurrencia.';

COMMIT;