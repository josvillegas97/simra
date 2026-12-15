-- =====================================================
-- SIMRA - MONITOREO MATRICIAL
-- ETAPA 32.3
-- MIGRACION 056
-- CREACION TRANSACCIONAL DE RECURSOS
-- =====================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

-- =====================================================
-- 1. FUNCION TRANSACCIONAL
-- =====================================================

CREATE FUNCTION public.crear_recurso_matricial_transaccional(
    p_curso_semestre_id uuid,
    p_sesion_id uuid,
    p_updated_at_esperado timestamptz,
    p_tipo_recurso_id uuid,
    p_estado_recurso_id uuid
)
RETURNS jsonb

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = ''

AS $func$

DECLARE

    v_sesion public.monitoreo_sesiones%ROWTYPE;

    v_estado public.estados_recurso%ROWTYPE;

    v_recurso public.recursos_curso%ROWTYPE;

    v_version_sesion timestamptz;

BEGIN

    -- =================================================
    -- 1.1. VALIDAR PARAMETROS
    -- =================================================

    IF p_curso_semestre_id IS NULL
        OR p_sesion_id IS NULL
        OR p_updated_at_esperado IS NULL
        OR p_tipo_recurso_id IS NULL
        OR p_estado_recurso_id IS NULL
    THEN

        RAISE EXCEPTION 'DATOS_MONITOREO_INVALIDOS';

    END IF;

    -- =================================================
    -- 1.2. ADQUIRIR BLOQUEO TRANSACCIONAL
    -- =================================================

    PERFORM public.monitoreo_051_bloqueo();

    -- =================================================
    -- 1.3. VALIDAR CURSO, UNIDAD Y SESION
    -- =================================================

    SELECT s.*

    INTO v_sesion

    FROM public.monitoreo_sesiones s

    INNER JOIN public.monitoreo_unidades u

        ON u.id = s.unidad_id

        AND u.monitoreo_curso_id =
            s.monitoreo_curso_id

    INNER JOIN public.monitoreo_cursos c

        ON c.id = s.monitoreo_curso_id

    WHERE s.id = p_sesion_id

        AND c.curso_semestre_id = p_curso_semestre_id

        AND s.activo = true

        AND u.activo = true

        AND s.tipo_sesion = 'recursos'

    FOR UPDATE OF s;

    IF NOT FOUND THEN

        RAISE EXCEPTION 'SESION_RECURSO_INVALIDA';

    END IF;

    -- =================================================
    -- 1.4. PROTEGER CONTRA CONCURRENCIA
    -- =================================================

    IF v_sesion.updated_at
        IS DISTINCT FROM p_updated_at_esperado
    THEN

        RAISE EXCEPTION 'VERSION_SESION_DESACTUALIZADA';

    END IF;

    -- =================================================
    -- 1.5. VALIDAR TIPO DE RECURSO
    -- =================================================

    PERFORM 1

    FROM public.tipos_recurso

    WHERE id = p_tipo_recurso_id

        AND activo = true

    FOR SHARE;

    IF NOT FOUND THEN

        RAISE EXCEPTION 'TIPO_RECURSO_NO_ACTIVO';

    END IF;

    -- =================================================
    -- 1.6. VALIDAR ESTADO DEL RECURSO
    -- =================================================

    SELECT *

    INTO v_estado

    FROM public.estados_recurso

    WHERE id = p_estado_recurso_id

    FOR SHARE;

    IF NOT FOUND THEN

        RAISE EXCEPTION 'ESTADO_RECURSO_INVALIDO';

    END IF;

    IF NOT v_estado.activo THEN

        RAISE EXCEPTION 'ESTADO_RECURSO_NO_ACTIVO';

    END IF;

    -- Evaluacion corresponde a un tipo de sesion.

    IF v_estado.codigo = 'evaluacion'

        OR translate(
            lower(btrim(v_estado.nombre)),
            'áéíóú',
            'aeiou'
        ) = 'evaluacion'

    THEN

        RAISE EXCEPTION 'ESTADO_RECURSO_INVALIDO';

    END IF;

    -- No se puede registrar un recurso aprobado
    -- sin asignar previamente un diseñador.

    IF v_estado.codigo = 'aprobado' THEN

        RAISE EXCEPTION
            'DISENADOR_REQUERIDO_PARA_APROBACION';

    END IF;

    -- La implementacion requiere su propia operacion.

    IF v_estado.codigo = 'implementado' THEN

        RAISE EXCEPTION 'IMPLEMENTACION_REQUIERE_RPC';

    END IF;

    -- =================================================
    -- 1.7. REGISTRAR RECURSO
    -- =================================================

    INSERT INTO public.recursos_curso (
        curso_semestre_id,
        sesion_id,
        tipo_recurso_id,
        nombre,
        enlace,
        disenador_id,
        tipo_personal,
        fuera_horario,
        estado_recurso_id,
        activo
    )

    VALUES (
        p_curso_semestre_id,
        p_sesion_id,
        p_tipo_recurso_id,
        NULL,
        NULL,
        NULL,
        NULL,
        NULL,
        p_estado_recurso_id,
        true
    )

    RETURNING *

    INTO v_recurso;

    -- =================================================
    -- 1.8. RECUPERAR NUEVA VERSION DE LA SESION
    -- =================================================

    SELECT updated_at

    INTO v_version_sesion

    FROM public.monitoreo_sesiones

    WHERE id = p_sesion_id;

    -- =================================================
    -- 1.9. DEVOLVER RESULTADO
    -- =================================================

    RETURN jsonb_build_object(
        'recurso',
        to_jsonb(v_recurso),

        'sesion_updated_at',
        v_version_sesion
    );

END;

$func$;

-- =====================================================
-- 2. SEGURIDAD
-- =====================================================

REVOKE ALL ON FUNCTION
public.crear_recurso_matricial_transaccional(
    uuid,
    uuid,
    timestamptz,
    uuid,
    uuid
)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
public.crear_recurso_matricial_transaccional(
    uuid,
    uuid,
    timestamptz,
    uuid,
    uuid
)
TO service_role;

-- =====================================================
-- 3. DOCUMENTACION
-- =====================================================

COMMENT ON FUNCTION
public.crear_recurso_matricial_transaccional(
    uuid,
    uuid,
    timestamptz,
    uuid,
    uuid
)
IS 'Registro transaccional de recursos desde el monitoreo matricial en sesiones academicas existentes, con control de concurrencia.';

COMMIT;