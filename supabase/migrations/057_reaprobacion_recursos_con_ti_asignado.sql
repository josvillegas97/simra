BEGIN;

-- =====================================================
-- SIMRA - MIGRACION 057
-- REAPROBACION DE RECURSOS CON TI ASIGNADO
-- =====================================================

-- =====================================================
-- 1. VERIFICAR REQUISITOS PREVIOS
-- =====================================================

DO $migration$
BEGIN

    IF to_regprocedure(
        'public.monitoreo_051_validar_recurso()'
    ) IS NULL THEN
        RAISE EXCEPTION
            'MIGRACION_051_NO_ENCONTRADA';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_trigger t
        WHERE t.tgrelid = 'public.recursos_curso'::regclass
        AND t.tgfoid = to_regprocedure(
            'public.monitoreo_051_validar_recurso()'
        )
        AND NOT t.tgisinternal
        AND t.tgenabled IN ('O', 'A')
    ) THEN
        RAISE EXCEPTION
            'TRIGGER_VALIDACION_RECURSO_NO_DISPONIBLE';
    END IF;

    IF (
        SELECT COUNT(*)
        FROM public.estados_recurso
        WHERE codigo IN (
            'sin_materiales',
            'observado',
            'aprobado',
            'implementado'
        )
        AND activo
    ) <> 4 THEN
        RAISE EXCEPTION
            'CATALOGO_ESTADOS_RECURSO_INCOMPATIBLE';
    END IF;

END;
$migration$;


-- =====================================================
-- 2. ACTUALIZAR VALIDACION DE RECURSOS
-- =====================================================

CREATE OR REPLACE FUNCTION
    public.monitoreo_051_validar_recurso()

RETURNS trigger

LANGUAGE plpgsql

SET search_path = ''

AS $function$

DECLARE
    v_codigo text;
    v_anterior text;
    v_personal text;
    v_estado_activo boolean;

    -- MIGRACION 057

    v_tiene_ti boolean;
    v_otro_aprobado boolean;
    v_otro_compatible boolean;

BEGIN

    -- =================================================
    -- 2.1. PROTEGER RELACIONES DEL RECURSO
    -- =================================================

    IF TG_OP = 'UPDATE'
        AND (
            NEW.sesion_id IS DISTINCT FROM OLD.sesion_id
            OR NEW.curso_semestre_id
                IS DISTINCT FROM OLD.curso_semestre_id
        )
    THEN
        RAISE EXCEPTION 'RELACION_RECURSO_INMUTABLE';
    END IF;


    -- =================================================
    -- 2.2. VALIDAR SESION ACADEMICA
    -- =================================================

    IF NOT EXISTS (
        SELECT 1
        FROM public.monitoreo_sesiones s
        JOIN public.monitoreo_cursos c
            ON c.id = s.monitoreo_curso_id
        WHERE s.id = NEW.sesion_id
        AND c.curso_semestre_id = NEW.curso_semestre_id
        AND s.tipo_sesion = 'recursos'
        AND s.activo
    ) THEN
        RAISE EXCEPTION 'SESION_RECURSO_INVALIDA';
    END IF;


    -- =================================================
    -- 2.3. VALIDAR TIPO DE RECURSO
    -- =================================================

    IF TG_OP = 'INSERT'
        OR NEW.tipo_recurso_id
            IS DISTINCT FROM OLD.tipo_recurso_id
    THEN
        PERFORM 1
        FROM public.tipos_recurso
        WHERE id = NEW.tipo_recurso_id
        AND activo
        FOR SHARE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'TIPO_RECURSO_NO_ACTIVO';
        END IF;
    END IF;


    -- =================================================
    -- 2.4. VALIDAR DISEÑADOR Y TIPO DE PERSONAL
    -- =================================================

    IF NEW.disenador_id IS NOT NULL
        AND (
            TG_OP = 'INSERT'
            OR NEW.disenador_id
                IS DISTINCT FROM OLD.disenador_id
            OR NEW.tipo_personal
                IS DISTINCT FROM OLD.tipo_personal
        )
    THEN
        SELECT d.tipo_personal
        INTO v_personal
        FROM public.disenadores d
        WHERE d.id = NEW.disenador_id
        AND d.activo
        FOR SHARE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'DISENADOR_NO_ACTIVO';
        END IF;

        IF NEW.tipo_personal IS DISTINCT FROM v_personal
        THEN
            RAISE EXCEPTION
                'TIPO_PERSONAL_NO_COINCIDE_DISENADOR';
        END IF;
    END IF;


    -- =================================================
    -- 2.5. VALIDAR ESTADO DEL RECURSO
    -- =================================================

    SELECT e.codigo, e.activo
    INTO v_codigo, v_estado_activo
    FROM public.estados_recurso e
    WHERE e.id = NEW.estado_recurso_id
    FOR SHARE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'ESTADO_RECURSO_INVALIDO';
    END IF;

    IF (
        TG_OP = 'INSERT'
        OR NEW.estado_recurso_id
            IS DISTINCT FROM OLD.estado_recurso_id
    ) AND NOT v_estado_activo
    THEN
        RAISE EXCEPTION 'ESTADO_RECURSO_NO_ACTIVO';
    END IF;


    -- =================================================
    -- 2.6. PROTEGER RECURSOS IMPLEMENTADOS
    -- =================================================

    IF TG_OP = 'UPDATE' THEN

        SELECT codigo
        INTO v_anterior
        FROM public.estados_recurso
        WHERE id = OLD.estado_recurso_id;

        IF v_anterior = 'implementado'
            AND (
                v_codigo IS DISTINCT FROM v_anterior
                OR NEW.fecha_implementacion
                    IS DISTINCT FROM OLD.fecha_implementacion
                OR NOT NEW.activo
                OR NEW.disenador_id
                    IS DISTINCT FROM OLD.disenador_id
                OR NEW.tipo_personal
                    IS DISTINCT FROM OLD.tipo_personal
                OR NEW.fuera_horario
                    IS DISTINCT FROM OLD.fuera_horario
                OR NEW.tipo_recurso_id
                    IS DISTINCT FROM OLD.tipo_recurso_id
            )
        THEN
            RAISE EXCEPTION
                'RECURSO_IMPLEMENTADO_PROTEGIDO';
        END IF;

    END IF;


    -- =================================================
    -- 2.7. DETERMINAR SI EXISTE UN TI ASIGNADO
    -- MIGRACION 057
    -- =================================================

    SELECT EXISTS (
        SELECT 1
        FROM public.monitoreo_despliegues
        WHERE sesion_id = NEW.sesion_id
    )
    INTO v_tiene_ti;


    -- =================================================
    -- 2.8. RESTRINGIR TRANSICIONES DESDE APROBADO
    -- MIGRACION 057
    -- =================================================

    IF TG_OP = 'UPDATE'
        AND v_tiene_ti
        AND v_anterior = 'aprobado'
        AND v_codigo IS DISTINCT FROM v_anterior
        AND v_codigo NOT IN (
            'observado',
            'sin_materiales',
            'implementado'
        )
    THEN
        RAISE EXCEPTION
            'TRANSICION_RECURSO_TI_NO_PERMITIDA';
    END IF;


    -- =================================================
    -- 2.9. VALIDAR REQUISITOS DE APROBACION
    -- =================================================

    IF v_codigo IN ('aprobado', 'implementado')
        AND NEW.disenador_id IS NULL
    THEN
        RAISE EXCEPTION
            'DISENADOR_REQUERIDO_PARA_APROBACION';
    END IF;


    -- =================================================
    -- 2.10. VALIDAR IMPLEMENTACION
    -- =================================================

    IF v_codigo = 'implementado' THEN

        IF TG_OP = 'INSERT'
            OR v_anterior NOT IN ('aprobado', 'implementado')
        THEN
            RAISE EXCEPTION 'RECURSO_NO_APROBADO';
        END IF;

        IF NOT NEW.activo OR NOT v_tiene_ti THEN
            RAISE EXCEPTION
                'TI_REQUERIDO_PARA_IMPLEMENTAR';
        END IF;

        NEW.fecha_implementacion :=
            CASE
                WHEN v_anterior = 'implementado'
                    THEN OLD.fecha_implementacion
                ELSE clock_timestamp()
            END;

    ELSIF NEW.fecha_implementacion IS NOT NULL THEN

        RAISE EXCEPTION
            'FECHA_IMPLEMENTACION_SIN_ESTADO_IMPLEMENTADO';

    END IF;


    -- =================================================
    -- 2.11. CONSERVAR ASIGNACION DEL TI
    -- MIGRACION 057
    -- =================================================

    IF v_tiene_ti THEN

        SELECT
            COALESCE(
                bool_or(
                    e.codigo IN (
                        'aprobado',
                        'implementado'
                    )
                ),
                false
            ),

            COALESCE(
                bool_or(
                    e.codigo IN (
                        'aprobado',
                        'implementado',
                        'observado',
                        'sin_materiales'
                    )
                ),
                false
            )

        INTO
            v_otro_aprobado,
            v_otro_compatible

        FROM public.recursos_curso r

        JOIN public.estados_recurso e
            ON e.id = r.estado_recurso_id

        WHERE r.sesion_id = NEW.sesion_id
        AND r.id <> NEW.id
        AND r.activo;


        -- Conservar la proteccion original
        -- frente a desactivaciones.

        IF NOT NEW.activo
            AND NOT v_otro_aprobado
        THEN
            RAISE EXCEPTION
                'TI_SIN_RECURSO_APROBADO_O_IMPLEMENTADO';
        END IF;


        -- Permitir que el recurso regrese a Observado
        -- o Sin Materiales, manteniendo el TI asignado.
        --
        -- La sesion debe conservar al menos un recurso
        -- activo en alguno de los estados compatibles.

        IF NOT (
            NEW.activo
            AND v_codigo IN (
                'aprobado',
                'implementado',
                'observado',
                'sin_materiales'
            )
        )
        AND NOT v_otro_compatible
        THEN
            RAISE EXCEPTION
                'TI_SIN_RECURSO_COMPATIBLE';
        END IF;

    END IF;


    RETURN NEW;

END;

$function$;


COMMIT;