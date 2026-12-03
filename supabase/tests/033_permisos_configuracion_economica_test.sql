BEGIN;

-- =============================================
-- VERIFICAR ENTORNO DE PRUEBAS
-- =============================================

DO $$
BEGIN

    IF (
        SELECT COUNT(*)
        FROM public.semestres
    ) <> 2

    OR NOT EXISTS (
        SELECT 1
        FROM public.semestres
        WHERE codigo = '2090-1'
    )

    OR NOT EXISTS (
        SELECT 1
        FROM public.semestres
        WHERE codigo = '2090-2'
    )

    OR EXISTS (
        SELECT 1
        FROM public.cursos
        WHERE nombre NOT LIKE 'TEST - Curso %'
    )

    THEN

        RAISE EXCEPTION
            'Este script es exclusivo de SIMRA-TEST';

    END IF;

END;
$$;


-- =============================================
-- SIMULAR ROL EFECTIVO DE LA APLICACION
-- =============================================

SET LOCAL ROLE service_role;


DO $$
DECLARE

    v_curso_id uuid;
    v_tarifario_id uuid;
    v_semestre_id uuid;
    v_tarifa_id uuid;

    v_docente_id uuid;
    v_contrato_id uuid;
    v_responsabilidad_id uuid;

    v_asignacion_id uuid;
    v_componente_id uuid;

    v_asignacion_protegida_id uuid;

    v_total integer;
    v_cantidad numeric;
    v_costo numeric;

    v_resultado jsonb;

    v_pruebas integer := 0;

BEGIN

    -- =============================================
    -- VERIFICAR ROL ACTIVO
    -- =============================================

    IF current_user <> 'service_role' THEN

        RAISE EXCEPTION
            'El rol activo debe ser service_role';

    END IF;


    -- =============================================
    -- RECUPERAR DATOS DE PRUEBA
    -- =============================================

    SELECT
        cs.id,
        s.id,
        s.tarifario_id

    INTO STRICT
        v_curso_id,
        v_semestre_id,
        v_tarifario_id

    FROM public.cursos_semestre cs

    JOIN public.cursos c
        ON c.id = cs.curso_id

    JOIN public.semestres s
        ON s.id = cs.semestre_id

    WHERE c.nombre = 'TEST - Curso 09'

    AND s.codigo = '2090-2';


    SELECT
        docente_id,
        contrato_id

    INTO STRICT
        v_docente_id,
        v_contrato_id

    FROM public.asignaciones

    WHERE id =
        '3ce64dde-6166-4370-b172-6fce441f8128';


    SELECT id

    INTO STRICT v_responsabilidad_id

    FROM public.responsabilidades

    WHERE principal =
        'Elaboracion de materiales academicos'

    AND secundaria = 'Silabo';


    SELECT t.id

    INTO STRICT v_tarifa_id

    FROM public.tarifas t

    WHERE t.tarifario_id = v_tarifario_id

    AND t.responsabilidad_id =
        v_responsabilidad_id

    AND t.tramo = '3_a_5';


    SELECT a.id

    INTO STRICT v_asignacion_protegida_id

    FROM public.asignaciones a

    JOIN public.cursos_semestre cs
        ON cs.id = a.curso_semestre_id

    JOIN public.cursos c
        ON c.id = cs.curso_id

    WHERE c.nombre = 'TEST - Curso 01'

    AND EXISTS (
        SELECT 1
        FROM public.trabajos_realizados tr
        WHERE tr.asignacion_id = a.id
    );


    -- Verificar que el curso 09 este vacio.

    IF EXISTS (
        SELECT 1
        FROM public.asignaciones
        WHERE curso_semestre_id = v_curso_id
    )

    OR EXISTS (
        SELECT 1
        FROM public.componentes_curso
        WHERE curso_semestre_id = v_curso_id
    )

    THEN

        RAISE EXCEPTION
            'El curso TEST 09 debe estar vacio';

    END IF;


    -- =============================================
    -- PRUEBA 1: CONSULTA PERMITIDA
    -- =============================================

    SELECT COUNT(*)

    INTO v_total

    FROM public.componentes_curso;


    IF v_total <> 7 THEN

        RAISE EXCEPTION 'Prueba 1 fallida';

    END IF;


    v_pruebas := v_pruebas + 1;

    RAISE NOTICE
        'Prueba 1 correcta: Consulta permitida';


    -- =============================================
    -- PRUEBA 2: INSERT DIRECTO RECHAZADO
    -- =============================================

    BEGIN

        INSERT INTO public.componentes_curso (
            curso_semestre_id,
            tarifa_id,
            cantidad,
            monto_unitario
        )
        VALUES (
            v_curso_id,
            v_tarifa_id,
            1,
            240
        );


        RAISE EXCEPTION
            'Prueba 2 fallida: INSERT permitido';

    EXCEPTION

        WHEN insufficient_privilege THEN

            v_pruebas := v_pruebas + 1;

            RAISE NOTICE
                'Prueba 2 correcta: INSERT rechazado';

    END;


    -- =============================================
    -- PRUEBA 3: UPDATE DIRECTO RECHAZADO
    -- =============================================

    BEGIN

        UPDATE public.componentes_curso

        SET cantidad = cantidad;


        RAISE EXCEPTION
            'Prueba 3 fallida: UPDATE permitido';

    EXCEPTION

        WHEN insufficient_privilege THEN

            v_pruebas := v_pruebas + 1;

            RAISE NOTICE
                'Prueba 3 correcta: UPDATE rechazado';

    END;


    -- =============================================
    -- PRUEBA 4: DELETE DIRECTO RECHAZADO
    -- =============================================

    BEGIN

        DELETE FROM public.componentes_curso

        WHERE curso_semestre_id = v_curso_id;


        RAISE EXCEPTION
            'Prueba 4 fallida: DELETE permitido';

    EXCEPTION

        WHEN insufficient_privilege THEN

            v_pruebas := v_pruebas + 1;

            RAISE NOTICE
                'Prueba 4 correcta: DELETE rechazado';

    END;


    -- =============================================
    -- PRUEBA 5: RPC INDIVIDUAL RECHAZADA
    -- =============================================

    BEGIN

        PERFORM
            public.guardar_costos_curso_transaccional(
                v_curso_id,
                v_tarifario_id,
                jsonb_build_array(
                    jsonb_build_object(
                        'responsabilidad_id',
                        v_responsabilidad_id,
                        'cantidad',
                        1
                    )
                )
            );


        RAISE EXCEPTION
            'Prueba 5 fallida: RPC individual permitida';

    EXCEPTION

        WHEN insufficient_privilege THEN

            v_pruebas := v_pruebas + 1;

            RAISE NOTICE
                'Prueba 5 correcta: RPC individual rechazada';

    END;


    -- =============================================
    -- PRUEBA 6: RPC MASIVA RECHAZADA
    -- =============================================

    BEGIN

        PERFORM
            public.configurar_costos_cursos_masivo(
                v_semestre_id,
                v_tarifario_id,
                ARRAY[v_curso_id],
                jsonb_build_array(
                    jsonb_build_object(
                        'responsabilidad_id',
                        v_responsabilidad_id,
                        'cantidad',
                        NULL
                    )
                )
            );


        RAISE EXCEPTION
            'Prueba 6 fallida: RPC masiva permitida';

    EXCEPTION

        WHEN insufficient_privilege THEN

            v_pruebas := v_pruebas + 1;

            RAISE NOTICE
                'Prueba 6 correcta: RPC masiva rechazada';

    END;


    -- =============================================
    -- PRUEBA 7: SINCRONIZACION PERMITIDA
    -- =============================================

    v_resultado :=

        public.sincronizar_costos_desde_asignaciones(
            v_curso_id
        );


    IF v_resultado ->> 'estado'

        IS DISTINCT FROM 'sin_asignaciones'

    THEN

        RAISE EXCEPTION
            'Prueba 7 fallida: %',
            v_resultado;

    END IF;


    v_pruebas := v_pruebas + 1;

    RAISE NOTICE
        'Prueba 7 correcta: Sincronizacion permitida';


    -- =============================================
    -- PRUEBA 8: CREACION AUTOMATICA
    -- =============================================

    INSERT INTO public.asignaciones (
        curso_semestre_id,
        docente_id,
        contrato_id,
        responsabilidad_id,
        estado_informacion
    )
    VALUES (
        v_curso_id,
        v_docente_id,
        v_contrato_id,
        v_responsabilidad_id,
        'Pendiente'
    )

    RETURNING id INTO v_asignacion_id;


    SELECT
        id,
        cantidad,
        cantidad * monto_unitario

    INTO STRICT
        v_componente_id,
        v_cantidad,
        v_costo

    FROM public.componentes_curso

    WHERE curso_semestre_id = v_curso_id

    AND tarifa_id = v_tarifa_id;


    IF v_cantidad IS DISTINCT FROM 1::numeric

    OR v_costo IS DISTINCT FROM 240::numeric

    THEN

        RAISE EXCEPTION 'Prueba 8 fallida';

    END IF;


    v_pruebas := v_pruebas + 1;

    RAISE NOTICE
        'Prueba 8 correcta: Componente generado';


    -- =============================================
    -- PRUEBA 9: ACTUALIZACION AUTOMATICA
    -- =============================================

    UPDATE public.asignaciones

    SET cantidad_personalizada = 3

    WHERE id = v_asignacion_id;


    SELECT
        cantidad,
        cantidad * monto_unitario

    INTO STRICT
        v_cantidad,
        v_costo

    FROM public.componentes_curso

    WHERE id = v_componente_id;


    IF v_cantidad IS DISTINCT FROM 3::numeric

    OR v_costo IS DISTINCT FROM 720::numeric

    THEN

        RAISE EXCEPTION 'Prueba 9 fallida';

    END IF;


    v_pruebas := v_pruebas + 1;

    RAISE NOTICE
        'Prueba 9 correcta: Costo actualizado';


    -- =============================================
    -- PRUEBA 10: ELIMINACION AUTOMATICA
    -- =============================================

    DELETE FROM public.asignaciones

    WHERE id = v_asignacion_id;


    IF EXISTS (
        SELECT 1
        FROM public.componentes_curso
        WHERE id = v_componente_id
    )

    OR EXISTS (
        SELECT 1
        FROM public.asignaciones
        WHERE id = v_asignacion_id
    )

    THEN

        RAISE EXCEPTION 'Prueba 10 fallida';

    END IF;


    v_pruebas := v_pruebas + 1;

    RAISE NOTICE
        'Prueba 10 correcta: Componente eliminado';


    -- =============================================
    -- PRUEBA 11: CANTIDAD HISTORICA PROTEGIDA
    -- =============================================

    BEGIN

        UPDATE public.asignaciones

        SET cantidad_personalizada = 10

        WHERE id = v_asignacion_protegida_id;


        RAISE EXCEPTION
            'Prueba 11 fallida: Modificacion permitida';

    EXCEPTION

        WHEN raise_exception THEN

            IF SQLERRM IS DISTINCT FROM
                'COMPONENTE_CON_TRABAJOS_REALIZADOS'

            THEN

                RAISE;

            END IF;


            v_pruebas := v_pruebas + 1;

            RAISE NOTICE
                'Prueba 11 correcta: Cantidad protegida';

    END;


    -- =============================================
    -- PRUEBA 12: ELIMINACION HISTORICA RECHAZADA
    -- =============================================

    BEGIN

        DELETE FROM public.asignaciones

        WHERE id = v_asignacion_protegida_id;


        RAISE EXCEPTION
            'Prueba 12 fallida: Eliminacion permitida';

    EXCEPTION

        WHEN raise_exception THEN

            IF SQLERRM IS DISTINCT FROM
                'ASIGNACION_CON_TRABAJOS'

            THEN

                RAISE;

            END IF;


            v_pruebas := v_pruebas + 1;

            RAISE NOTICE
                'Prueba 12 correcta: Eliminacion protegida';

    END;


    -- =============================================
    -- VERIFICAR INTEGRIDAD FINAL
    -- =============================================

    IF (
        SELECT COUNT(*)
        FROM public.asignaciones
    ) <> 7

    OR (
        SELECT COUNT(*)
        FROM public.componentes_curso
    ) <> 7

    OR (
        SELECT COUNT(*)
        FROM public.trabajos_realizados
    ) <> 3

    OR (
        SELECT SUM(cantidad * monto_unitario)
        FROM public.componentes_curso
    ) IS DISTINCT FROM 3480::numeric

    THEN

        RAISE EXCEPTION
            'La integridad economica no coincide';

    END IF;


    IF v_pruebas <> 12 THEN

        RAISE EXCEPTION
            'Total de pruebas incorrecto: %',
            v_pruebas;

    END IF;


    RAISE NOTICE
        'RESULTADO FINAL: % de 12 pruebas correctas',
        v_pruebas;

END;
$$;

RESET ROLE;

ROLLBACK;