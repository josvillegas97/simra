BEGIN;

DO $$
DECLARE
    v_semestre_id uuid;
    v_curso_id uuid;
    v_curso_semestre_id uuid;

    v_tarifario_origen_id uuid;
    v_tarifario_completo_id uuid;
    v_tarifario_incompleto_id uuid;

    v_docente_id uuid;
    v_contrato_id uuid;

    v_silabo_id uuid;
    v_videos_id uuid;

    v_resultado jsonb;
    v_costo numeric;
    v_total integer;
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
    -- RECUPERAR DATOS FICTICIOS
    -- =============================================

    SELECT id
    INTO STRICT v_curso_id
    FROM public.cursos
    WHERE nombre = 'TEST - Curso 07';


    SELECT
        docente_id,
        contrato_id

    INTO STRICT
        v_docente_id,
        v_contrato_id

    FROM public.asignaciones

    WHERE id =
        '3ce64dde-6166-4370-b172-6fce441f8128';


    SELECT tarifario_id

    INTO STRICT v_tarifario_origen_id

    FROM public.semestres

    WHERE codigo = '2090-2';


    SELECT id

    INTO STRICT v_silabo_id

    FROM public.responsabilidades

    WHERE principal =
        'Elaboracion de materiales academicos'

    AND secundaria = 'Silabo';


    SELECT id

    INTO STRICT v_videos_id

    FROM public.responsabilidades

    WHERE principal =
        'Elaboracion de materiales academicos'

    AND secundaria = 'Videos';


    -- =============================================
    -- PREPARAR TARIFARIOS TEMPORALES
    -- =============================================

    v_tarifario_completo_id :=

        public.crear_tarifario_transaccional(
            'TEST TEMP - Tarifario completo 2090-3',
            v_tarifario_origen_id
        );


    v_tarifario_incompleto_id :=

        public.crear_tarifario_transaccional(
            'TEST TEMP - Tarifario incompleto 2090-3',
            NULL
        );


    -- =============================================
    -- PRUEBA 1: SEMESTRE SIN TARIFARIO
    -- =============================================

    INSERT INTO public.semestres (
        codigo,
        inicio,
        fin
    )
    VALUES (
        '2090-3',
        DATE '2090-08-01',
        DATE '2090-12-01'
    )

    RETURNING id INTO v_semestre_id;


    IF NOT EXISTS (
        SELECT 1
        FROM public.semestres
        WHERE id = v_semestre_id
        AND tarifario_id IS NULL
    ) THEN

        RAISE EXCEPTION 'Prueba 1 fallida';

    END IF;

    v_pruebas := v_pruebas + 1;

    RAISE NOTICE
        'Prueba 1 correcta: Semestre sin tarifario';


    -- =============================================
    -- PRUEBA 2: REGISTRAR CURSO
    -- =============================================

    INSERT INTO public.cursos_semestre (
        curso_id,
        semestre_id
    )
    VALUES (
        v_curso_id,
        v_semestre_id
    )

    RETURNING id INTO v_curso_semestre_id;


    IF v_curso_semestre_id IS NULL THEN

        RAISE EXCEPTION 'Prueba 2 fallida';

    END IF;

    v_pruebas := v_pruebas + 1;

    RAISE NOTICE
        'Prueba 2 correcta: Curso registrado';


    -- =============================================
    -- PRUEBA 3: ASIGNACIONES SIN TARIFARIO
    -- =============================================

    INSERT INTO public.asignaciones (
        curso_semestre_id,
        docente_id,
        contrato_id,
        responsabilidad_id,
        estado_informacion,
        cantidad_personalizada
    )
    VALUES
    (
        v_curso_semestre_id,
        v_docente_id,
        v_contrato_id,
        v_silabo_id,
        'Pendiente',
        NULL
    ),
    (
        v_curso_semestre_id,
        v_docente_id,
        v_contrato_id,
        v_videos_id,
        'Pendiente',
        6
    );


    IF (
        SELECT COUNT(*)
        FROM public.asignaciones
        WHERE curso_semestre_id =
            v_curso_semestre_id
    ) <> 2

    OR EXISTS (
        SELECT 1
        FROM public.componentes_curso
        WHERE curso_semestre_id =
            v_curso_semestre_id
    ) THEN

        RAISE EXCEPTION 'Prueba 3 fallida';

    END IF;

    v_pruebas := v_pruebas + 1;

    RAISE NOTICE
        'Prueba 3 correcta: Asignaciones sin costo';


    -- =============================================
    -- PRUEBA 4: PENDIENTE DE VALORIZACION
    -- =============================================

    v_resultado :=

        public.sincronizar_costos_desde_asignaciones(
            v_curso_semestre_id
        );


    IF v_resultado ->> 'estado'

        IS DISTINCT FROM 'pendiente_tarifario'

    OR (v_resultado ->> 'total_asignaciones')::integer

        IS DISTINCT FROM 2

    OR v_resultado ->> 'costo_total' IS NOT NULL

    THEN

        RAISE EXCEPTION
            'Prueba 4 fallida: %',
            v_resultado;

    END IF;

    v_pruebas := v_pruebas + 1;

    RAISE NOTICE
        'Prueba 4 correcta: Pendiente de valorizacion';


    -- =============================================
    -- PRUEBA 5: TARIFARIO INCOMPLETO
    -- =============================================

    BEGIN

        UPDATE public.semestres

        SET tarifario_id =
            v_tarifario_incompleto_id

        WHERE id = v_semestre_id;


        RAISE EXCEPTION
            'Prueba 5 fallida: Tarifario incompleto aceptado';

    EXCEPTION

        WHEN raise_exception THEN

            IF SQLERRM IS DISTINCT FROM
                'TARIFARIO_INCOMPLETO'
            THEN

                RAISE;

            END IF;

    END;


    IF EXISTS (
        SELECT 1
        FROM public.semestres
        WHERE id = v_semestre_id
        AND tarifario_id IS NOT NULL
    )
    OR EXISTS (
        SELECT 1
        FROM public.componentes_curso
        WHERE curso_semestre_id =
            v_curso_semestre_id
    ) THEN

        RAISE EXCEPTION
            'Prueba 5 fallida: Reversion inconsistente';

    END IF;

    v_pruebas := v_pruebas + 1;

    RAISE NOTICE
        'Prueba 5 correcta: Tarifario incompleto rechazado';


    -- =============================================
    -- PRUEBA 6: ASOCIAR TARIFARIO COMPLETO
    -- =============================================

    UPDATE public.semestres

    SET tarifario_id = v_tarifario_completo_id

    WHERE id = v_semestre_id;


    IF NOT EXISTS (
        SELECT 1
        FROM public.semestres
        WHERE id = v_semestre_id
        AND tarifario_id = v_tarifario_completo_id
    ) THEN

        RAISE EXCEPTION 'Prueba 6 fallida';

    END IF;

    v_pruebas := v_pruebas + 1;

    RAISE NOTICE
        'Prueba 6 correcta: Tarifario asociado';


    -- =============================================
    -- PRUEBA 7: COMPONENTES AUTOMATICOS
    -- =============================================

    SELECT
        COUNT(*)::integer,
        SUM(cantidad * monto_unitario)

    INTO
        v_total,
        v_costo

    FROM public.componentes_curso

    WHERE curso_semestre_id =
        v_curso_semestre_id;


    IF v_total IS DISTINCT FROM 2

    OR v_costo IS DISTINCT FROM 1140::numeric

    OR NOT EXISTS (

        SELECT 1

        FROM public.componentes_curso cc

        JOIN public.tarifas t
            ON t.id = cc.tarifa_id

        WHERE cc.curso_semestre_id =
            v_curso_semestre_id

        AND t.responsabilidad_id = v_videos_id

        AND cc.cantidad = 6

        AND cc.monto_unitario = 150

    )

    OR NOT EXISTS (

        SELECT 1

        FROM public.componentes_curso cc

        JOIN public.tarifas t
            ON t.id = cc.tarifa_id

        WHERE cc.curso_semestre_id =
            v_curso_semestre_id

        AND t.responsabilidad_id = v_silabo_id

        AND cc.cantidad = 1

        AND cc.monto_unitario = 240

    )

    THEN

        RAISE EXCEPTION
            'Prueba 7 fallida: Componentes %, Costo %',
            v_total,
            v_costo;

    END IF;

    v_pruebas := v_pruebas + 1;

    RAISE NOTICE
        'Prueba 7 correcta: Costo automatico S/ 1140';


    -- =============================================
    -- PRUEBA 8: PROTEGER TARIFARIO
    -- =============================================

    IF NOT EXISTS (

        SELECT 1

        FROM public.tarifarios

        WHERE id = v_tarifario_completo_id

        AND bloqueado_at IS NOT NULL

    ) THEN

        RAISE EXCEPTION 'Prueba 8 fallida';

    END IF;

    v_pruebas := v_pruebas + 1;

    RAISE NOTICE
        'Prueba 8 correcta: Tarifario protegido';


    -- =============================================
    -- PRUEBA 9: MODIFICAR FECHAS
    -- =============================================

    UPDATE public.semestres

    SET fin = DATE '2090-12-15'

    WHERE id = v_semestre_id;


    SELECT
        COUNT(*)::integer,
        SUM(cantidad * monto_unitario)

    INTO
        v_total,
        v_costo

    FROM public.componentes_curso

    WHERE curso_semestre_id =
        v_curso_semestre_id;


    IF v_total IS DISTINCT FROM 2

    OR v_costo IS DISTINCT FROM 1140::numeric

    THEN

        RAISE EXCEPTION 'Prueba 9 fallida';

    END IF;

    v_pruebas := v_pruebas + 1;

    RAISE NOTICE
        'Prueba 9 correcta: Costo sin modificaciones';


    -- =============================================
    -- PRUEBA 10: RETIRAR TARIFARIO PROTEGIDO
    -- =============================================

    BEGIN

        UPDATE public.semestres

        SET tarifario_id = NULL

        WHERE id = v_semestre_id;


        RAISE EXCEPTION
            'Prueba 10 fallida: Retiro permitido';

    EXCEPTION

        WHEN raise_exception THEN

            IF SQLERRM IS DISTINCT FROM
                'TARIFARIO_SEMESTRE_PROTEGIDO'

            AND SQLERRM IS DISTINCT FROM
                'SEMESTRE_CON_COMPONENTES_ECONOMICOS'

            THEN

                RAISE;

            END IF;

    END;


    IF NOT EXISTS (
        SELECT 1
        FROM public.semestres
        WHERE id = v_semestre_id
        AND tarifario_id = v_tarifario_completo_id
    ) THEN

        RAISE EXCEPTION
            'Prueba 10 fallida: Tarifario desvinculado';

    END IF;

    v_pruebas := v_pruebas + 1;

    RAISE NOTICE
        'Prueba 10 correcta: Retiro bloqueado';


    -- =============================================
    -- RESULTADO FINAL
    -- =============================================

    RAISE NOTICE
        'RESULTADO FINAL: % de 10 pruebas correctas',
        v_pruebas;

END;
$$;

ROLLBACK;