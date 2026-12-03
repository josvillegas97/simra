BEGIN;

DO $$
DECLARE
    v_curso_id uuid;
    v_curso_protegido_id uuid;

    v_asignacion_id uuid;
    v_asignacion_protegida_id uuid;

    v_docente_id uuid;
    v_contrato_id uuid;
    v_responsabilidad_id uuid;

    v_componente_id uuid;
    v_componente_protegido_id uuid;

    v_cantidad numeric;
    v_costo numeric;
    v_fecha_anterior timestamptz;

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

    SELECT cs.id
    INTO STRICT v_curso_id
    FROM public.cursos_semestre cs
    JOIN public.cursos c
        ON c.id = cs.curso_id
    JOIN public.semestres s
        ON s.id = cs.semestre_id
    WHERE c.nombre = 'TEST - Curso 07'
    AND s.codigo = '2090-2';


    SELECT
        a.id,
        a.curso_semestre_id,
        a.docente_id,
        a.contrato_id,
        tr.componente_id

    INTO STRICT
        v_asignacion_protegida_id,
        v_curso_protegido_id,
        v_docente_id,
        v_contrato_id,
        v_componente_protegido_id

    FROM public.asignaciones a

    JOIN public.cursos_semestre cs
        ON cs.id = a.curso_semestre_id

    JOIN public.cursos c
        ON c.id = cs.curso_id

    JOIN public.trabajos_realizados tr
        ON tr.asignacion_id = a.id

    WHERE c.nombre = 'TEST - Curso 01';


    SELECT id

    INTO STRICT v_responsabilidad_id

    FROM public.responsabilidades

    WHERE principal =
        'Elaboracion de materiales academicos'

    AND secundaria = 'Silabo';


    -- Verificar que el curso de prueba este vacio.

    IF EXISTS (
        SELECT 1
        FROM public.asignaciones
        WHERE curso_semestre_id = v_curso_id
    )
    OR EXISTS (
        SELECT 1
        FROM public.componentes_curso
        WHERE curso_semestre_id = v_curso_id
    ) THEN

        RAISE EXCEPTION
            'El curso TEST 07 debe estar vacio';

    END IF;


    -- =============================================
    -- PRUEBA 1: GENERACION AUTOMATICA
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
        cc.id,
        cc.cantidad,
        cc.cantidad * cc.monto_unitario

    INTO STRICT
        v_componente_id,
        v_cantidad,
        v_costo

    FROM public.componentes_curso cc
    JOIN public.tarifas t
        ON t.id = cc.tarifa_id

    WHERE cc.curso_semestre_id = v_curso_id

    AND t.responsabilidad_id = v_responsabilidad_id;


    IF v_cantidad IS DISTINCT FROM 1::numeric

    OR v_costo IS DISTINCT FROM 240::numeric

    THEN

        RAISE EXCEPTION 'Prueba 1 fallida';

    END IF;

    v_pruebas := v_pruebas + 1;

    RAISE NOTICE
        'Prueba 1 correcta: Componente automatico, S/ 240';


    -- =============================================
    -- PRUEBA 2: PERSONALIZAR CANTIDAD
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

        RAISE EXCEPTION 'Prueba 2 fallida';

    END IF;

    v_pruebas := v_pruebas + 1;

    RAISE NOTICE
        'Prueba 2 correcta: Cantidad 3, S/ 720';


    -- =============================================
    -- PRUEBA 3: RESTABLECER REFERENCIA
    -- =============================================

    UPDATE public.asignaciones

    SET cantidad_personalizada = NULL

    WHERE id = v_asignacion_id;


    SELECT
        cantidad,
        cantidad * monto_unitario

    INTO STRICT
        v_cantidad,
        v_costo

    FROM public.componentes_curso

    WHERE id = v_componente_id;


    IF v_cantidad IS DISTINCT FROM 1::numeric

    OR v_costo IS DISTINCT FROM 240::numeric

    THEN

        RAISE EXCEPTION 'Prueba 3 fallida';

    END IF;

    v_pruebas := v_pruebas + 1;

    RAISE NOTICE
        'Prueba 3 correcta: Referencia restablecida';


    -- =============================================
    -- PRUEBA 4: CAMBIO DE ESTADO
    -- =============================================

    SELECT updated_at

    INTO STRICT v_fecha_anterior

    FROM public.componentes_curso

    WHERE id = v_componente_id;


    UPDATE public.asignaciones

    SET estado_informacion = 'Terminado'

    WHERE id = v_asignacion_id;


    IF NOT EXISTS (

        SELECT 1

        FROM public.componentes_curso

        WHERE id = v_componente_id

        AND cantidad = 1

        AND monto_unitario = 240

        AND updated_at = v_fecha_anterior

    ) THEN

        RAISE EXCEPTION 'Prueba 4 fallida';

    END IF;

    v_pruebas := v_pruebas + 1;

    RAISE NOTICE
        'Prueba 4 correcta: Costo sin cambios';


    -- =============================================
    -- PRUEBA 5: ELIMINAR ASIGNACION
    -- =============================================

    DELETE FROM public.asignaciones

    WHERE id = v_asignacion_id;


    IF EXISTS (

        SELECT 1

        FROM public.componentes_curso

        WHERE id = v_componente_id

    ) THEN

        RAISE EXCEPTION 'Prueba 5 fallida';

    END IF;

    v_pruebas := v_pruebas + 1;

    RAISE NOTICE
        'Prueba 5 correcta: Componente eliminado';


    -- =============================================
    -- PRUEBA 6: CURSO SIN COMPONENTES
    -- =============================================

    IF EXISTS (

        SELECT 1

        FROM public.componentes_curso

        WHERE curso_semestre_id = v_curso_id

    )

    OR EXISTS (

        SELECT 1

        FROM public.asignaciones

        WHERE curso_semestre_id = v_curso_id

    ) THEN

        RAISE EXCEPTION 'Prueba 6 fallida';

    END IF;

    v_pruebas := v_pruebas + 1;

    RAISE NOTICE
        'Prueba 6 correcta: Curso sin costo asignado';


    -- =============================================
    -- PRUEBA 7: CANTIDAD PROTEGIDA
    -- =============================================

    BEGIN

        UPDATE public.asignaciones

        SET cantidad_personalizada = 10

        WHERE id = v_asignacion_protegida_id;


        RAISE EXCEPTION
            'Prueba 7 fallida: Cambio permitido';

    EXCEPTION

        WHEN raise_exception THEN

            IF SQLERRM IS DISTINCT FROM
                'COMPONENTE_CON_TRABAJOS_REALIZADOS'
            THEN

                RAISE;

            END IF;

            v_pruebas := v_pruebas + 1;

            RAISE NOTICE
                'Prueba 7 correcta: Cantidad protegida';

    END;


    -- =============================================
    -- PRUEBA 8: ELIMINACION PROTEGIDA
    -- =============================================

    BEGIN

        DELETE FROM public.asignaciones

        WHERE id = v_asignacion_protegida_id;


        RAISE EXCEPTION
            'Prueba 8 fallida: Eliminacion permitida';

    EXCEPTION

        WHEN raise_exception THEN

            IF SQLERRM IS DISTINCT FROM
                'ASIGNACION_CON_TRABAJOS'
            THEN

                RAISE;

            END IF;

            v_pruebas := v_pruebas + 1;

            RAISE NOTICE
                'Prueba 8 correcta: Eliminacion bloqueada';

    END;


    -- =============================================
    -- PRUEBA 9: IDENTIDAD PROTEGIDA
    -- =============================================

    BEGIN

        UPDATE public.asignaciones

        SET responsabilidad_id = v_responsabilidad_id

        WHERE id = v_asignacion_protegida_id;


        RAISE EXCEPTION
            'Prueba 9 fallida: Identidad modificada';

    EXCEPTION

        WHEN raise_exception THEN

            IF SQLERRM IS DISTINCT FROM
                'IDENTIDAD_ASIGNACION_NO_MODIFICABLE'
            THEN

                RAISE;

            END IF;

            v_pruebas := v_pruebas + 1;

            RAISE NOTICE
                'Prueba 9 correcta: Identidad protegida';

    END;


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

    OR (

        SELECT COUNT(*)
        FROM public.componentes_curso

    ) <> 18

    OR NOT EXISTS (

        SELECT 1

        FROM public.componentes_curso cc

        JOIN public.trabajos_realizados tr
            ON tr.componente_id = cc.id

        JOIN public.asignaciones a
            ON a.id = tr.asignacion_id

        WHERE cc.id = v_componente_protegido_id

        AND cc.cantidad = 8

        AND cc.monto_unitario = 150

        AND a.cantidad_personalizada = 8

        AND a.id = v_asignacion_protegida_id

    ) THEN

        RAISE EXCEPTION
            'Prueba 10 fallida: Historial inconsistente';

    END IF;

    v_pruebas := v_pruebas + 1;

    RAISE NOTICE
        'Prueba 10 correcta: Historial intacto';


    RAISE NOTICE
        'RESULTADO FINAL: % de 10 pruebas correctas',
        v_pruebas;

END;
$$;

ROLLBACK;