BEGIN;

DO $$
DECLARE

    v_curso_01 uuid;
    v_curso_02 uuid;
    v_curso_03 uuid;
    v_curso_05 uuid;

    v_asignacion_id uuid;
    v_nueva_asignacion_id uuid;

    v_docente_id uuid;
    v_contrato_id uuid;
    v_responsabilidad_id uuid;

    v_componente_id uuid;

    v_resultado jsonb;
    v_pruebas integer := 0;

BEGIN

    -- =============================================
    -- PROTEGER ENTORNO DE PRUEBAS
    -- =============================================

    IF NOT EXISTS (
        SELECT 1
        FROM public.semestres
        WHERE codigo = '2090-1'
    )
    OR EXISTS (
        SELECT 1
        FROM public.semestres
        WHERE codigo NOT IN ('2090-1', '2090-2')
    ) THEN

        RAISE EXCEPTION
            'Este script es exclusivo de SIMRA-TEST';

    END IF;


    -- =============================================
    -- RECUPERAR CURSOS FICTICIOS
    -- =============================================

    SELECT cs.id INTO STRICT v_curso_01
    FROM public.cursos_semestre cs
    JOIN public.cursos c ON c.id = cs.curso_id
    JOIN public.semestres s ON s.id = cs.semestre_id
    WHERE c.nombre = 'TEST - Curso 01'
    AND s.codigo = '2090-1';


    SELECT cs.id INTO STRICT v_curso_02
    FROM public.cursos_semestre cs
    JOIN public.cursos c ON c.id = cs.curso_id
    JOIN public.semestres s ON s.id = cs.semestre_id
    WHERE c.nombre = 'TEST - Curso 02'
    AND s.codigo = '2090-1';


    SELECT cs.id INTO STRICT v_curso_03
    FROM public.cursos_semestre cs
    JOIN public.cursos c ON c.id = cs.curso_id
    JOIN public.semestres s ON s.id = cs.semestre_id
    WHERE c.nombre = 'TEST - Curso 03'
    AND s.codigo = '2090-1';


    SELECT cs.id INTO STRICT v_curso_05
    FROM public.cursos_semestre cs
    JOIN public.cursos c ON c.id = cs.curso_id
    JOIN public.semestres s ON s.id = cs.semestre_id
    WHERE c.nombre = 'TEST - Curso 05'
    AND s.codigo = '2090-1';


    -- =============================================
    -- PRUEBA 1: SINCRONIZAR CURSO 01
    -- =============================================

    v_resultado :=
        public.sincronizar_costos_desde_asignaciones(
            v_curso_01
        );

    IF (v_resultado ->> 'costo_total')::numeric
        IS DISTINCT FROM 1200::numeric

    OR (v_resultado ->> 'total_componentes')::integer
        IS DISTINCT FROM 1

    THEN

        RAISE EXCEPTION
            'Prueba 1 fallida: %', v_resultado;

    END IF;

    v_pruebas := v_pruebas + 1;

    RAISE NOTICE
        'Prueba 1 correcta: Curso 01, S/ 1200';


    -- =============================================
    -- PRUEBA 2: SINCRONIZAR CURSO 03
    -- =============================================

    v_resultado :=
        public.sincronizar_costos_desde_asignaciones(
            v_curso_03
        );

    IF (v_resultado ->> 'costo_total')::numeric
        IS DISTINCT FROM 600::numeric

    OR (v_resultado ->> 'total_componentes')::integer
        IS DISTINCT FROM 1

    THEN

        RAISE EXCEPTION
            'Prueba 2 fallida: %', v_resultado;

    END IF;

    v_pruebas := v_pruebas + 1;

    RAISE NOTICE
        'Prueba 2 correcta: Curso 03, S/ 600';


    -- =============================================
    -- PRUEBA 3: SINCRONIZAR CURSO 05
    -- =============================================

    v_resultado :=
        public.sincronizar_costos_desde_asignaciones(
            v_curso_05
        );

    IF (v_resultado ->> 'costo_total')::numeric
        IS DISTINCT FROM 600::numeric

    OR (v_resultado ->> 'total_componentes')::integer
        IS DISTINCT FROM 1

    THEN

        RAISE EXCEPTION
            'Prueba 3 fallida: %', v_resultado;

    END IF;

    v_pruebas := v_pruebas + 1;

    RAISE NOTICE
        'Prueba 3 correcta: Curso 05, S/ 600';


    -- =============================================
    -- PRUEBA 4: CURSO SIN ASIGNACIONES
    -- =============================================

    v_resultado :=
        public.sincronizar_costos_desde_asignaciones(
            v_curso_02
        );

    IF v_resultado ->> 'estado'
        IS DISTINCT FROM 'sin_asignaciones'

    OR (v_resultado ->> 'total_componentes')::integer
        IS DISTINCT FROM 0

    OR (v_resultado ->> 'costo_total')::numeric
        IS DISTINCT FROM 0::numeric

    THEN

        RAISE EXCEPTION
            'Prueba 4 fallida: %', v_resultado;

    END IF;

    v_pruebas := v_pruebas + 1;

    RAISE NOTICE
        'Prueba 4 correcta: Curso sin asignaciones';


    -- =============================================
    -- PRUEBA 5: SINCRONIZACION REPETIDA
    -- =============================================

    v_resultado :=
        public.sincronizar_costos_desde_asignaciones(
            v_curso_01
        );

    IF (v_resultado ->> 'componentes_insertados')::integer
        IS DISTINCT FROM 0

    OR (v_resultado ->> 'componentes_actualizados')::integer
        IS DISTINCT FROM 0

    OR (v_resultado ->> 'componentes_eliminados')::integer
        IS DISTINCT FROM 0

    OR (v_resultado ->> 'componentes_conservados')::integer
        IS DISTINCT FROM 1

    THEN

        RAISE EXCEPTION
            'Prueba 5 fallida: %', v_resultado;

    END IF;

    v_pruebas := v_pruebas + 1;

    RAISE NOTICE
        'Prueba 5 correcta: Sincronizacion idempotente';


    -- =============================================
    -- RECUPERAR ASIGNACION HISTORICA
    -- =============================================

    SELECT
        a.id,
        a.docente_id,
        a.contrato_id,
        tr.componente_id

    INTO STRICT
        v_asignacion_id,
        v_docente_id,
        v_contrato_id,
        v_componente_id

    FROM public.asignaciones a

    JOIN public.trabajos_realizados tr
        ON tr.asignacion_id = a.id

    WHERE a.curso_semestre_id = v_curso_01;


    -- =============================================
    -- PRUEBA 6: PROTECCION HISTORICA
    -- =============================================

    BEGIN

        UPDATE public.asignaciones

        SET cantidad_personalizada = 10

        WHERE id = v_asignacion_id;


        PERFORM
            public.sincronizar_costos_desde_asignaciones(
                v_curso_01
            );


        RAISE EXCEPTION
            'Prueba 6 fallida: Se modifico un componente protegido';

    EXCEPTION

        WHEN raise_exception THEN

            IF SQLERRM IS DISTINCT FROM
                'COMPONENTE_CON_TRABAJOS_REALIZADOS'
            THEN

                RAISE;

            END IF;

            v_pruebas := v_pruebas + 1;

            RAISE NOTICE
                'Prueba 6 correcta: Componente protegido';

    END;


    -- =============================================
    -- RECUPERAR RESPONSABILIDAD SILABO
    -- =============================================

    SELECT id

    INTO STRICT v_responsabilidad_id

    FROM public.responsabilidades

    WHERE principal =
        'Elaboracion de materiales academicos'

    AND secundaria = 'Silabo';


    -- =============================================
    -- PRUEBA 7: AGREGAR ASIGNACION
    -- =============================================

    INSERT INTO public.asignaciones (

        curso_semestre_id,
        docente_id,
        contrato_id,
        responsabilidad_id,
        estado_informacion,
        cantidad_personalizada

    ) VALUES (

        v_curso_01,
        v_docente_id,
        v_contrato_id,
        v_responsabilidad_id,
        'Pendiente',
        NULL

    )

    RETURNING id INTO v_nueva_asignacion_id;


    v_resultado :=
        public.sincronizar_costos_desde_asignaciones(
            v_curso_01
        );


    IF (v_resultado ->> 'costo_total')::numeric
        IS DISTINCT FROM 1440::numeric

    OR (v_resultado ->> 'total_componentes')::integer
        IS DISTINCT FROM 2

    THEN

        RAISE EXCEPTION
            'Prueba 7 fallida: %', v_resultado;

    END IF;

    v_pruebas := v_pruebas + 1;

    RAISE NOTICE
        'Prueba 7 correcta: Componente generado';


    -- =============================================
    -- PRUEBA 8: PERSONALIZAR CANTIDAD
    -- =============================================

    UPDATE public.asignaciones

    SET cantidad_personalizada = 2

    WHERE id = v_nueva_asignacion_id;


    v_resultado :=
        public.sincronizar_costos_desde_asignaciones(
            v_curso_01
        );


    IF (v_resultado ->> 'costo_total')::numeric
        IS DISTINCT FROM 1680::numeric

    OR (v_resultado ->> 'componentes_actualizados')::integer
        IS DISTINCT FROM 1

    THEN

        RAISE EXCEPTION
            'Prueba 8 fallida: %', v_resultado;

    END IF;

    v_pruebas := v_pruebas + 1;

    RAISE NOTICE
        'Prueba 8 correcta: Cantidad personalizada';


    -- =============================================
    -- PRUEBA 9: RETIRAR ASIGNACION
    -- =============================================

    DELETE FROM public.asignaciones

    WHERE id = v_nueva_asignacion_id;


    v_resultado :=
        public.sincronizar_costos_desde_asignaciones(
            v_curso_01
        );


    IF (v_resultado ->> 'costo_total')::numeric
        IS DISTINCT FROM 1200::numeric

    OR (v_resultado ->> 'componentes_eliminados')::integer
        IS DISTINCT FROM 1

    THEN

        RAISE EXCEPTION
            'Prueba 9 fallida: %', v_resultado;

    END IF;

    v_pruebas := v_pruebas + 1;

    RAISE NOTICE
        'Prueba 9 correcta: Componente eliminado';


    -- =============================================
    -- PRUEBA 10: INTEGRIDAD HISTORICA
    -- =============================================

    IF (
        SELECT COUNT(*)
        FROM public.trabajos_realizados
    ) <> 3

    OR (
        SELECT COUNT(*)
        FROM public.asignaciones
    ) <> 3

    OR NOT EXISTS (

        SELECT 1

        FROM public.componentes_curso cc

        JOIN public.trabajos_realizados tr
            ON tr.componente_id = cc.id

        WHERE cc.id = v_componente_id

        AND cc.cantidad = 8

        AND cc.monto_unitario = 150

        AND tr.asignacion_id = v_asignacion_id

    )

    OR EXISTS (

        SELECT 1

        FROM public.trabajos_realizados tr

        JOIN public.asignaciones a
            ON a.id = tr.asignacion_id

        JOIN public.componentes_curso cc
            ON cc.id = tr.componente_id

        JOIN public.tarifas t
            ON t.id = cc.tarifa_id

        WHERE COALESCE(
            a.cantidad_personalizada,
            t.cantidad_referencia
        ) IS DISTINCT FROM cc.cantidad

    )

    THEN

        RAISE EXCEPTION
            'Prueba 10 fallida: Inconsistencia historica';

    END IF;

    v_pruebas := v_pruebas + 1;

    RAISE NOTICE
        'Prueba 10 correcta: Historial conservado';


    -- =============================================
    -- RESULTADO FINAL
    -- =============================================

    RAISE NOTICE
        'RESULTADO FINAL: % de 10 pruebas correctas',
        v_pruebas;

END;
$$;

ROLLBACK;