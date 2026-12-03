BEGIN;

-- =============================================
-- MIGRACION 028
-- SINCRONIZACION ECONOMICA DESDE ASIGNACIONES
-- =============================================

CREATE OR REPLACE FUNCTION
public.sincronizar_costos_desde_asignaciones(
    p_curso_semestre_id uuid
)

RETURNS jsonb

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = ''

AS $function$

DECLARE

    v_curso_id uuid;
    v_semestre_id uuid;
    v_tarifario_id uuid;

    v_creditos numeric;
    v_tramo text;

    v_componentes jsonb;

    v_total_asignaciones integer := 0;
    v_total_eliminados integer := 0;

    v_resultado jsonb;

BEGIN

    -- =========================================
    -- 1. VALIDAR CURSO POR SEMESTRE
    -- =========================================

    IF p_curso_semestre_id IS NULL THEN

        RAISE EXCEPTION
            'CURSO_SEMESTRE_INVALIDO';

    END IF;


    -- =========================================
    -- 2. BLOQUEAR CURSO POR SEMESTRE
    -- =========================================

    SELECT
        cs.curso_id,
        cs.semestre_id

    INTO
        v_curso_id,
        v_semestre_id

    FROM public.cursos_semestre cs

    WHERE cs.id = p_curso_semestre_id

    FOR UPDATE;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'CURSO_SEMESTRE_NO_ENCONTRADO';

    END IF;


    -- =========================================
    -- 3. OBTENER TARIFARIO DEL SEMESTRE
    -- =========================================

    SELECT s.tarifario_id

    INTO v_tarifario_id

    FROM public.semestres s

    WHERE s.id = v_semestre_id

    FOR UPDATE;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'SEMESTRE_NO_ENCONTRADO';

    END IF;


    -- =========================================
    -- 4. CONTAR ASIGNACIONES ECONOMICAS
    -- =========================================

    SELECT COUNT(*)::integer

    INTO v_total_asignaciones

    FROM public.asignaciones a

    JOIN public.responsabilidades r
        ON r.id = a.responsabilidad_id

    WHERE a.curso_semestre_id =
        p_curso_semestre_id

    AND r.principal =
        'Elaboracion de materiales academicos';


    -- =========================================
    -- 5. CURSO SIN ASIGNACIONES ECONOMICAS
    -- =========================================

    IF v_total_asignaciones = 0 THEN

        -- Bloquear componentes existentes.

        PERFORM cc.id

        FROM public.componentes_curso cc

        WHERE cc.curso_semestre_id =
            p_curso_semestre_id

        ORDER BY cc.id

        FOR UPDATE;


        -- Proteger trabajos historicos.

        IF EXISTS (

            SELECT 1

            FROM public.componentes_curso cc

            JOIN public.trabajos_realizados tr
                ON tr.componente_id = cc.id

            WHERE cc.curso_semestre_id =
                p_curso_semestre_id

        ) THEN

            RAISE EXCEPTION
                'COMPONENTE_CON_TRABAJOS_REALIZADOS';

        END IF;


        DELETE FROM public.componentes_curso

        WHERE curso_semestre_id =
            p_curso_semestre_id;


        GET DIAGNOSTICS
            v_total_eliminados = ROW_COUNT;


        RETURN jsonb_build_object(

            'curso_semestre_id',
                p_curso_semestre_id,

            'semestre_id',
                v_semestre_id,

            'estado',
                'sin_asignaciones',

            'total_asignaciones',
                0,

            'total_componentes',
                0,

            'componentes_eliminados',
                v_total_eliminados,

            'costo_total',
                '0.00'

        );

    END IF;


    -- =========================================
    -- 6. SEMESTRE SIN TARIFARIO
    -- =========================================

    IF v_tarifario_id IS NULL THEN

        -- No ocultar componentes inconsistentes.

        IF EXISTS (

            SELECT 1

            FROM public.componentes_curso cc

            WHERE cc.curso_semestre_id =
                p_curso_semestre_id

        ) THEN

            RAISE EXCEPTION
                'CURSO_CON_COMPONENTES_SIN_TARIFARIO';

        END IF;


        RETURN jsonb_build_object(

            'curso_semestre_id',
                p_curso_semestre_id,

            'semestre_id',
                v_semestre_id,

            'estado',
                'pendiente_tarifario',

            'total_asignaciones',
                v_total_asignaciones,

            'total_componentes',
                0,

            'costo_total',
                NULL

        );

    END IF;


    -- =========================================
    -- 7. DETERMINAR TRAMO DE CREDITOS
    -- =========================================

    SELECT c.creditos

    INTO v_creditos

    FROM public.cursos c

    WHERE c.id = v_curso_id

    FOR SHARE;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'CURSO_NO_ENCONTRADO';

    END IF;


    v_tramo :=
        public.obtener_tramo_creditos(
            v_creditos
        );


    -- =========================================
    -- 8. BLOQUEAR TARIFARIO
    -- =========================================

    PERFORM 1

    FROM public.tarifarios tf

    WHERE tf.id = v_tarifario_id

    FOR UPDATE;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'TARIFARIO_NO_ENCONTRADO';

    END IF;


    -- =========================================
    -- 9. VALIDAR TARIFAS DE LAS ASIGNACIONES
    -- =========================================

    IF EXISTS (

        SELECT 1

        FROM public.asignaciones a

        JOIN public.responsabilidades r
            ON r.id = a.responsabilidad_id

        LEFT JOIN public.tarifas t
            ON t.tarifario_id = v_tarifario_id

            AND t.responsabilidad_id =
                a.responsabilidad_id

            AND t.tramo = v_tramo

        WHERE a.curso_semestre_id =
            p_curso_semestre_id

        AND r.principal =
            'Elaboracion de materiales academicos'

        AND t.id IS NULL

    ) THEN

        RAISE EXCEPTION
            'TARIFA_MATERIAL_NO_ENCONTRADA';

    END IF;


    -- =========================================
    -- 10. CONSTRUIR COMPONENTES AUTOMATICAMENTE
    -- =========================================

    SELECT COALESCE(

        jsonb_agg(

            jsonb_build_object(

                'responsabilidad_id',
                    a.responsabilidad_id,

                'cantidad',
                    COALESCE(
                        a.cantidad_personalizada,
                        t.cantidad_referencia
                    )

            )

            ORDER BY a.responsabilidad_id

        ),

        '[]'::jsonb

    )

    INTO v_componentes

    FROM public.asignaciones a

    JOIN public.responsabilidades r
        ON r.id = a.responsabilidad_id

    JOIN public.tarifas t
        ON t.tarifario_id = v_tarifario_id

        AND t.responsabilidad_id =
            a.responsabilidad_id

        AND t.tramo = v_tramo

    WHERE a.curso_semestre_id =
        p_curso_semestre_id

    AND r.principal =
        'Elaboracion de materiales academicos';


    -- Verificar que ninguna asignacion
    -- haya quedado fuera del calculo.

    IF jsonb_array_length(v_componentes)
        <> v_total_asignaciones

    THEN

        RAISE EXCEPTION
            'COMPONENTES_ASIGNACIONES_INCONSISTENTES';

    END IF;


    -- =========================================
    -- 11. REUTILIZAR GUARDADO TRANSACCIONAL
    -- =========================================

    v_resultado :=

        public.guardar_costos_curso_transaccional(

            p_curso_semestre_id,

            v_tarifario_id,

            v_componentes

        );


    -- =========================================
    -- 12. DEVOLVER RESULTADO
    -- =========================================

    RETURN v_resultado ||

        jsonb_build_object(

            'estado',
                'sincronizado',

            'total_asignaciones',
                v_total_asignaciones

        );

END;

$function$;


-- =============================================
-- PERMISOS DE EJECUCION
-- =============================================

REVOKE ALL

ON FUNCTION
public.sincronizar_costos_desde_asignaciones(uuid)

FROM PUBLIC, anon, authenticated;


GRANT EXECUTE

ON FUNCTION
public.sincronizar_costos_desde_asignaciones(uuid)

TO service_role;


-- =============================================
-- DOCUMENTACION
-- =============================================

COMMENT ON FUNCTION
public.sincronizar_costos_desde_asignaciones(uuid)

IS 'Sincroniza los componentes economicos de un curso
a partir de sus asignaciones docentes, utilizando
el tarifario exclusivo del semestre y las cantidades
referenciales o personalizadas. Conserva la proteccion
de los componentes vinculados a trabajos realizados.';


COMMIT;