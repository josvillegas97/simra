
BEGIN;

-- =============================================
-- MIGRACION 025
-- GUARDADO TRANSACCIONAL DE COSTOS POR CURSO
-- =============================================

CREATE OR REPLACE FUNCTION
public.guardar_costos_curso_transaccional(

    p_curso_semestre_id uuid,

    p_tarifario_esperado_id uuid,

    p_componentes jsonb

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

    v_elemento jsonb;
    v_responsabilidad_id uuid;
    v_cantidad numeric;

    v_tarifa_id uuid;
    v_monto_unitario numeric;

    v_componente_id uuid;
    v_cantidad_anterior numeric;

    v_existente record;

    v_responsabilidades uuid[] :=
        ARRAY[]::uuid[];

    v_insertados integer := 0;
    v_actualizados integer := 0;
    v_eliminados integer := 0;
    v_conservados integer := 0;

    v_total_componentes integer := 0;
    v_costo_total numeric := 0;

BEGIN

    -- =========================================
    -- 1. VALIDAR PARAMETROS
    -- =========================================

    IF p_curso_semestre_id IS NULL THEN

        RAISE EXCEPTION
            'CURSO_SEMESTRE_INVALIDO';

    END IF;


    IF p_tarifario_esperado_id IS NULL THEN

        RAISE EXCEPTION
            'TARIFARIO_ESPERADO_INVALIDO';

    END IF;


    IF p_componentes IS NULL

       OR jsonb_typeof(p_componentes)
          IS DISTINCT FROM 'array'

    THEN

        RAISE EXCEPTION
            'COMPONENTES_INVALIDOS';

    END IF;


    IF jsonb_array_length(p_componentes) = 0 THEN

        RAISE EXCEPTION
            'DEBE_SELECCIONAR_COMPONENTES';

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
    -- 4. OBTENER CREDITOS Y TRAMO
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
    -- 5. BLOQUEAR TARIFARIO ANTES DE LEER TARIFAS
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
    -- 6. VALIDAR CONFIGURACION DEL TARIFARIO
    -- =========================================

    IF NOT EXISTS (

        SELECT 1

        FROM public.responsabilidades r

        WHERE r.principal =
            'Elaboracion de materiales academicos'

    ) THEN

        RAISE EXCEPTION
            'CATALOGO_MATERIALES_VACIO';

    END IF;


    IF EXISTS (

        SELECT 1

        FROM public.responsabilidades r

        CROSS JOIN (

            VALUES
                ('hasta_2'),
                ('3_a_5'),
                ('6_o_mas')

        ) AS tramos(tramo)

        WHERE r.principal =
            'Elaboracion de materiales academicos'

        AND NOT EXISTS (

            SELECT 1

            FROM public.tarifas t

            WHERE t.tarifario_id =
                v_tarifario_id

            AND t.responsabilidad_id = r.id

            AND t.tramo = tramos.tramo

        )

    ) THEN

        RAISE EXCEPTION
            'TARIFARIO_INCOMPLETO';

    END IF;


    -- =========================================
    -- 7. BLOQUEAR COMPONENTES EXISTENTES
    -- =========================================

    PERFORM cc.id

    FROM public.componentes_curso cc

    WHERE cc.curso_semestre_id =
        p_curso_semestre_id

    ORDER BY cc.id

    FOR UPDATE;


    -- =========================================
    -- 8. PROCESAR COMPONENTES RECIBIDOS
    -- =========================================

    FOR v_elemento IN

        SELECT value

        FROM jsonb_array_elements(
            p_componentes
        )

    LOOP

        -- Validar estructura JSON.

        IF jsonb_typeof(v_elemento)
           IS DISTINCT FROM 'object'
        THEN

            RAISE EXCEPTION
                'COMPONENTE_INVALIDO';

        END IF;


        -- Validar identificador del material.

        IF jsonb_typeof(
            v_elemento -> 'responsabilidad_id'
        ) IS DISTINCT FROM 'string'

        OR COALESCE(

            v_elemento ->> 'responsabilidad_id',

            ''

        ) !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'

        THEN

            RAISE EXCEPTION
                'RESPONSABILIDAD_INVALIDA';

        END IF;


        v_responsabilidad_id :=
            (v_elemento ->> 'responsabilidad_id')::uuid;


        -- Validar cantidad numerica.

        IF jsonb_typeof(
            v_elemento -> 'cantidad'
        ) IS DISTINCT FROM 'number'

        THEN

            RAISE EXCEPTION
                'CANTIDAD_INVALIDA';

        END IF;


        v_cantidad :=

            (v_elemento ->> 'cantidad')::numeric;


        IF v_cantidad <= 0

           OR v_cantidad <> trunc(v_cantidad)

           OR v_cantidad > 99999999

        THEN

            RAISE EXCEPTION
                'CANTIDAD_INVALIDA';

        END IF;


        -- Impedir materiales duplicados.

        IF v_responsabilidad_id =
            ANY(v_responsabilidades)

        THEN

            RAISE EXCEPTION
                'RESPONSABILIDAD_DUPLICADA';

        END IF;


        v_responsabilidades :=

            array_append(

                v_responsabilidades,

                v_responsabilidad_id

            );


        -- =====================================
        -- 9. OBTENER TARIFA OFICIAL
        -- =====================================

        SELECT

            t.id,

            t.monto_unitario

        INTO

            v_tarifa_id,

            v_monto_unitario

        FROM public.tarifas t

        INNER JOIN public.responsabilidades r

            ON r.id = t.responsabilidad_id

        WHERE t.tarifario_id =
            v_tarifario_id

        AND t.responsabilidad_id =
            v_responsabilidad_id

        AND t.tramo = v_tramo

        AND r.principal =
            'Elaboracion de materiales academicos';


        IF NOT FOUND THEN

            RAISE EXCEPTION
                'TARIFA_MATERIAL_NO_ENCONTRADA';

        END IF;


        -- =====================================
        -- 10. CONSULTAR COMPONENTE EXISTENTE
        -- =====================================

        SELECT

            cc.id,

            cc.cantidad

        INTO

            v_componente_id,

            v_cantidad_anterior

        FROM public.componentes_curso cc

        WHERE cc.curso_semestre_id =
            p_curso_semestre_id

        AND cc.tarifa_id = v_tarifa_id;


        IF NOT FOUND THEN

            -- Crear un nuevo componente.

            INSERT INTO public.componentes_curso (

                curso_semestre_id,

                tarifa_id,

                cantidad,

                monto_unitario

            ) VALUES (

                p_curso_semestre_id,

                v_tarifa_id,

                v_cantidad,

                v_monto_unitario

            );


            v_insertados :=
                v_insertados + 1;


        ELSIF v_cantidad IS DISTINCT FROM
            v_cantidad_anterior

        THEN

            -- Proteger componentes con trabajos.

            IF EXISTS (

                SELECT 1

                FROM public.trabajos_realizados tr

                WHERE tr.componente_id =
                    v_componente_id

            ) THEN

                RAISE EXCEPTION
                    'COMPONENTE_CON_TRABAJOS_REALIZADOS';

            END IF;


            UPDATE public.componentes_curso

            SET cantidad = v_cantidad

            WHERE id = v_componente_id;


            v_actualizados :=
                v_actualizados + 1;


        ELSE

            -- Conservar componentes sin cambios.

            v_conservados :=
                v_conservados + 1;

        END IF;

    END LOOP;


    -- =========================================
    -- 11. RETIRAR COMPONENTES NO SELECCIONADOS
    -- =========================================

    FOR v_existente IN

        SELECT

            cc.id,

            t.responsabilidad_id

        FROM public.componentes_curso cc

        INNER JOIN public.tarifas t

            ON t.id = cc.tarifa_id

        WHERE cc.curso_semestre_id =
            p_curso_semestre_id

        AND NOT (

            t.responsabilidad_id =
            ANY(v_responsabilidades)

        )

    LOOP

        IF EXISTS (

            SELECT 1

            FROM public.trabajos_realizados tr

            WHERE tr.componente_id =
                v_existente.id

        ) THEN

            RAISE EXCEPTION
                'COMPONENTE_CON_TRABAJOS_REALIZADOS';

        END IF;


        DELETE FROM public.componentes_curso

        WHERE id = v_existente.id;


        v_eliminados :=
            v_eliminados + 1;

    END LOOP;


    -- =========================================
    -- 12. CALCULAR COSTO ECONOMICO TOTAL
    -- =========================================

    SELECT

        COUNT(*)::integer,

        COALESCE(

            SUM(
                cc.cantidad *
                cc.monto_unitario
            ),

            0

        )

    INTO

        v_total_componentes,

        v_costo_total

    FROM public.componentes_curso cc

    WHERE cc.curso_semestre_id =
        p_curso_semestre_id;


    -- =========================================
    -- 13. DEVOLVER RESULTADO
    -- =========================================

    RETURN jsonb_build_object(

        'curso_semestre_id',
            p_curso_semestre_id,

        'semestre_id',
            v_semestre_id,

        'tarifario_id',
            v_tarifario_id,

        'creditos',
            v_creditos,

        'tramo',
            v_tramo,

        'componentes_insertados',
            v_insertados,

        'componentes_actualizados',
            v_actualizados,

        'componentes_eliminados',
            v_eliminados,

        'componentes_conservados',
            v_conservados,

        'total_componentes',
            v_total_componentes,

        'costo_total',
            round(v_costo_total, 2)::text

    );

END;

$function$;


-- =============================================
-- 14. PROTEGER PERMISOS DE EJECUCION
-- =============================================

REVOKE ALL

ON FUNCTION
public.guardar_costos_curso_transaccional(
    uuid,
    uuid,
    jsonb
)

FROM PUBLIC, anon, authenticated;


GRANT EXECUTE

ON FUNCTION
public.guardar_costos_curso_transaccional(
    uuid,
    uuid,
    jsonb
)

TO service_role;


-- =============================================
-- 15. DOCUMENTACION
-- =============================================

COMMENT ON FUNCTION
public.guardar_costos_curso_transaccional(
    uuid,
    uuid,
    jsonb
)

IS 'Guarda transaccionalmente la configuracion
economica de un curso utilizando exclusivamente
el tarifario asociado a su semestre y el tramo
correspondiente a sus creditos. Protege los
componentes vinculados a trabajos realizados.';


COMMIT;
