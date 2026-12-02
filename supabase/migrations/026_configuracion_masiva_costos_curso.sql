
BEGIN;

-- =============================================
-- MIGRACION 026
-- CONFIGURACION MASIVA DE COSTOS POR CURSO
-- =============================================

CREATE OR REPLACE FUNCTION
public.configurar_costos_cursos_masivo(

    p_semestre_id uuid,

    p_tarifario_esperado_id uuid,

    p_cursos_semestre_ids uuid[],

    p_materiales jsonb

)

RETURNS jsonb

LANGUAGE plpgsql

SECURITY INVOKER

SET search_path = ''

AS $function$

DECLARE

    v_tarifario_id uuid;

    v_curso_semestre_id uuid;

    v_curso record;

    v_material jsonb;

    v_responsabilidad_id uuid;

    v_responsabilidades uuid[] :=
        ARRAY[]::uuid[];

    v_cantidad numeric;

    v_tramo text;

    v_componentes jsonb;

    v_resultado jsonb;

    v_detalles jsonb := '[]'::jsonb;

    v_omitidos jsonb := '[]'::jsonb;

    v_total_solicitados integer := 0;

    v_total_configurados integer := 0;

    v_total_omitidos integer := 0;

    v_total_componentes integer := 0;

    v_costo_total numeric := 0;

BEGIN

    -- =========================================
    -- 1. VALIDAR PARAMETROS GENERALES
    -- =========================================

    IF p_semestre_id IS NULL THEN

        RAISE EXCEPTION
            'SEMESTRE_INVALIDO';

    END IF;


    IF p_tarifario_esperado_id IS NULL THEN

        RAISE EXCEPTION
            'TARIFARIO_ESPERADO_INVALIDO';

    END IF;


    IF COALESCE(
        cardinality(p_cursos_semestre_ids),
        0
    ) = 0 THEN

        RAISE EXCEPTION
            'DEBE_SELECCIONAR_CURSOS';

    END IF;


    v_total_solicitados :=
        cardinality(p_cursos_semestre_ids);


    -- Limite tecnico por operacion.

    IF v_total_solicitados > 500 THEN

        RAISE EXCEPTION
            'LIMITE_CURSOS_MASIVO_EXCEDIDO';

    END IF;


    IF array_ndims(p_cursos_semestre_ids)
       IS DISTINCT FROM 1

    THEN

        RAISE EXCEPTION
            'CURSOS_SELECCION_INVALIDA';

    END IF;


    IF EXISTS (

        SELECT 1

        FROM unnest(
            p_cursos_semestre_ids
        ) AS ids(id)

        WHERE id IS NULL

    ) THEN

        RAISE EXCEPTION
            'CURSO_SEMESTRE_INVALIDO';

    END IF;


    IF (

        SELECT COUNT(DISTINCT id)

        FROM unnest(
            p_cursos_semestre_ids
        ) AS ids(id)

    ) <> v_total_solicitados

    THEN

        RAISE EXCEPTION
            'CURSOS_DUPLICADOS';

    END IF;


    IF p_materiales IS NULL

       OR jsonb_typeof(p_materiales)
          IS DISTINCT FROM 'array'

    THEN

        RAISE EXCEPTION
            'MATERIALES_INVALIDOS';

    END IF;


    IF jsonb_array_length(p_materiales) = 0 THEN

        RAISE EXCEPTION
            'DEBE_SELECCIONAR_COMPONENTES';

    END IF;


    -- =========================================
    -- 2. VALIDAR MATERIALES RECIBIDOS
    -- =========================================

    FOR v_material IN

        SELECT value

        FROM jsonb_array_elements(
            p_materiales
        )

    LOOP

        IF jsonb_typeof(v_material)
           IS DISTINCT FROM 'object'

        THEN

            RAISE EXCEPTION
                'MATERIAL_INVALIDO';

        END IF;


        IF jsonb_typeof(
            v_material -> 'responsabilidad_id'
        ) IS DISTINCT FROM 'string'

        OR COALESCE(
            v_material ->> 'responsabilidad_id',
            ''
        ) !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'

        THEN

            RAISE EXCEPTION
                'RESPONSABILIDAD_INVALIDA';

        END IF;


        v_responsabilidad_id :=
            (v_material ->> 'responsabilidad_id')::uuid;


        IF v_responsabilidad_id =
            ANY(v_responsabilidades)

        THEN

            RAISE EXCEPTION
                'RESPONSABILIDAD_DUPLICADA';

        END IF;


        v_responsabilidades := array_append(
            v_responsabilidades,
            v_responsabilidad_id
        );


        IF NOT EXISTS (

            SELECT 1

            FROM public.responsabilidades r

            WHERE r.id = v_responsabilidad_id

            AND r.principal =
                'Elaboracion de materiales academicos'

        ) THEN

            RAISE EXCEPTION
                'RESPONSABILIDAD_NO_ECONOMICA';

        END IF;


        -- Cantidad null significa utilizar
        -- la cantidad referencial del tarifario.

        IF NOT (v_material ? 'cantidad') THEN

            RAISE EXCEPTION
                'CANTIDAD_INVALIDA';

        END IF;


        IF jsonb_typeof(
            v_material -> 'cantidad'
        ) IS DISTINCT FROM 'null'

        THEN

            IF jsonb_typeof(
                v_material -> 'cantidad'
            ) IS DISTINCT FROM 'number'

            THEN

                RAISE EXCEPTION
                    'CANTIDAD_INVALIDA';

            END IF;


            v_cantidad :=
                (v_material ->> 'cantidad')::numeric;


            IF v_cantidad <= 0

               OR v_cantidad <> trunc(v_cantidad)

               OR v_cantidad > 99999999

            THEN

                RAISE EXCEPTION
                    'CANTIDAD_INVALIDA';

            END IF;

        END IF;

    END LOOP;


    -- =========================================
    -- 3. BLOQUEAR CURSOS EN ORDEN ESTABLE
    -- =========================================

    FOR v_curso_semestre_id IN

        SELECT id

        FROM unnest(
            p_cursos_semestre_ids
        ) AS ids(id)

        ORDER BY id

    LOOP

        SELECT

            cs.id,

            cs.semestre_id,

            cs.curso_id

        INTO v_curso

        FROM public.cursos_semestre cs

        WHERE cs.id = v_curso_semestre_id

        FOR UPDATE;


        IF NOT FOUND THEN

            RAISE EXCEPTION
                'CURSO_SEMESTRE_NO_ENCONTRADO';

        END IF;


        IF v_curso.semestre_id

           IS DISTINCT FROM p_semestre_id

        THEN

            RAISE EXCEPTION
                'CURSO_NO_PERTENECE_AL_SEMESTRE';

        END IF;

    END LOOP;


    -- =========================================
    -- 4. OBTENER TARIFARIO DEL SEMESTRE
    -- =========================================

    SELECT s.tarifario_id

    INTO v_tarifario_id

    FROM public.semestres s

    WHERE s.id = p_semestre_id

    FOR UPDATE;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'SEMESTRE_NO_ENCONTRADO';

    END IF;


    IF v_tarifario_id IS NULL THEN

        RAISE EXCEPTION
            'SEMESTRE_SIN_TARIFARIO';

    END IF;


    IF v_tarifario_id

       IS DISTINCT FROM p_tarifario_esperado_id

    THEN

        RAISE EXCEPTION
            'TARIFARIO_SEMESTRE_MODIFICADO';

    END IF;


    -- =========================================
    -- 5. BLOQUEAR CURSOS CENTRALES
    -- =========================================

    PERFORM c.id

    FROM public.cursos c

    WHERE c.id IN (

        SELECT cs.curso_id

        FROM public.cursos_semestre cs

        WHERE cs.id =
            ANY(p_cursos_semestre_ids)

    )

    ORDER BY c.id

    FOR SHARE;


    -- =========================================
    -- 6. BLOQUEAR TARIFARIO ANTES DE LEER
    -- =========================================

    PERFORM 1

    FROM public.tarifarios t

    WHERE t.id = v_tarifario_id

    FOR UPDATE;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'TARIFARIO_NO_ENCONTRADO';

    END IF;


    -- =========================================
    -- 7. PROCESAR CURSOS SELECCIONADOS
    -- =========================================

    FOR v_curso_semestre_id IN

        SELECT id

        FROM unnest(
            p_cursos_semestre_ids
        ) AS ids(id)

        ORDER BY id

    LOOP

        -- Omitir cursos previamente configurados.

        IF EXISTS (

            SELECT 1

            FROM public.componentes_curso cc

            WHERE cc.curso_semestre_id =
                v_curso_semestre_id

        ) THEN

            v_total_omitidos :=
                v_total_omitidos + 1;


            v_omitidos := v_omitidos ||

                jsonb_build_array(

                    jsonb_build_object(

                        'curso_semestre_id',
                            v_curso_semestre_id,

                        'motivo',
                            'CURSO_YA_CONFIGURADO'

                    )

                );


            CONTINUE;

        END IF;


        -- Determinar tramo del curso.

        SELECT

            public.obtener_tramo_creditos(
                c.creditos
            )

        INTO STRICT v_tramo

        FROM public.cursos_semestre cs

        INNER JOIN public.cursos c
            ON c.id = cs.curso_id

        WHERE cs.id = v_curso_semestre_id;


        v_componentes := '[]'::jsonb;


        -- =====================================
        -- 8. CONSTRUIR COMPONENTES DEL CURSO
        -- =====================================

        FOR v_material IN

            SELECT value

            FROM jsonb_array_elements(
                p_materiales
            )

        LOOP

            v_responsabilidad_id :=
                (v_material ->> 'responsabilidad_id')::uuid;


            IF jsonb_typeof(
                v_material -> 'cantidad'
            ) = 'null'

            THEN

                -- Recuperar cantidad referencial.

                SELECT t.cantidad_referencia

                INTO v_cantidad

                FROM public.tarifas t

                WHERE t.tarifario_id =
                    v_tarifario_id

                AND t.responsabilidad_id =
                    v_responsabilidad_id

                AND t.tramo = v_tramo;


                IF NOT FOUND THEN

                    RAISE EXCEPTION
                        'TARIFA_MATERIAL_NO_ENCONTRADA';

                END IF;

            ELSE

                v_cantidad :=
                    (v_material ->> 'cantidad')::numeric;

            END IF;


            v_componentes := v_componentes ||

                jsonb_build_array(

                    jsonb_build_object(

                        'responsabilidad_id',
                            v_responsabilidad_id,

                        'cantidad',
                            v_cantidad

                    )

                );

        END LOOP;


        -- =====================================
        -- 9. REUTILIZAR RPC INDIVIDUAL
        -- =====================================

        v_resultado :=

            public.guardar_costos_curso_transaccional(

                v_curso_semestre_id,

                v_tarifario_id,

                v_componentes

            );


        -- =====================================
        -- 10. ACUMULAR RESULTADOS
        -- =====================================

        v_total_configurados :=
            v_total_configurados + 1;


        v_total_componentes :=
            v_total_componentes +

            (v_resultado ->> 'total_componentes')::integer;


        v_costo_total :=
            v_costo_total +

            (v_resultado ->> 'costo_total')::numeric;


        v_detalles := v_detalles ||

            jsonb_build_array(
                v_resultado
            );

    END LOOP;


    -- =========================================
    -- 11. DEVOLVER RESULTADO CONSOLIDADO
    -- =========================================

    RETURN jsonb_build_object(

        'semestre_id',
            p_semestre_id,

        'tarifario_id',
            v_tarifario_id,

        'cursos_solicitados',
            v_total_solicitados,

        'cursos_configurados',
            v_total_configurados,

        'cursos_omitidos',
            v_total_omitidos,

        'total_componentes',
            v_total_componentes,

        'costo_total',
            round(v_costo_total, 2)::text,

        'detalles',
            v_detalles,

        'omitidos',
            v_omitidos

    );

END;

$function$;


-- =============================================
-- 12. PERMISOS DE EJECUCION
-- =============================================

REVOKE ALL

ON FUNCTION
public.configurar_costos_cursos_masivo(
    uuid,
    uuid,
    uuid[],
    jsonb
)

FROM PUBLIC, anon, authenticated;


GRANT EXECUTE

ON FUNCTION
public.configurar_costos_cursos_masivo(
    uuid,
    uuid,
    uuid[],
    jsonb
)

TO service_role;


-- =============================================
-- 13. DOCUMENTACION
-- =============================================

COMMENT ON FUNCTION
public.configurar_costos_cursos_masivo(
    uuid,
    uuid,
    uuid[],
    jsonb
)

IS 'Configura masivamente los costos de cursos
de un mismo semestre. Utiliza el tarifario
exclusivo del semestre, admite cantidades
referenciales o personalizadas, omite cursos
previamente configurados y reutiliza la
funcion individual de guardado transaccional.';


COMMIT;
