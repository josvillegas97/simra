BEGIN;

SET LOCAL ROLE service_role;

DO $test$

DECLARE

    v_asignacion_id uuid;
    v_componente_id uuid;
    v_trabajo_id uuid;
    v_remuneracion_id uuid;

    v_cantidad_requerida numeric;
    v_cantidad_realizada numeric;
    v_cantidad_disponible numeric;

    v_total_pruebas integer := 0;

BEGIN

    -- =========================================
    -- PREPARAR DATOS DE PRUEBA
    -- =========================================

    SELECT
        a.id,
        cc.id,
        cc.cantidad

    INTO STRICT
        v_asignacion_id,
        v_componente_id,
        v_cantidad_requerida

    FROM public.asignaciones a

    JOIN public.cursos_semestre cs
        ON cs.id = a.curso_semestre_id

    JOIN public.semestres s
        ON s.id = cs.semestre_id

    JOIN public.componentes_curso cc
        ON cc.curso_semestre_id = cs.id

    JOIN public.tarifas t
        ON t.id = cc.tarifa_id
        AND t.responsabilidad_id =
            a.responsabilidad_id

    WHERE s.codigo IN ('2090-1', '2090-2')

    AND cc.cantidad = 8

    AND EXISTS (
        SELECT 1
        FROM public.trabajos_realizados tr
        WHERE tr.componente_id = cc.id
    );


    SELECT COALESCE(SUM(cantidad), 0)

    INTO v_cantidad_realizada

    FROM public.trabajos_realizados

    WHERE componente_id = v_componente_id;


    v_cantidad_disponible :=
        v_cantidad_requerida -
        v_cantidad_realizada;


    IF v_cantidad_disponible < 2 THEN

        RAISE EXCEPTION
            'Datos ficticios insuficientes para las pruebas';

    END IF;


    -- =========================================
    -- PRUEBA 01
    -- REGISTRAR ENTREGA PARCIAL
    -- =========================================

    INSERT INTO public.trabajos_realizados (
        asignacion_id,
        componente_id,
        cantidad,
        horas,
        observacion
    )
    VALUES (
        v_asignacion_id,
        v_componente_id,
        1,
        2.5,
        'Prueba temporal'
    )
    RETURNING id INTO v_trabajo_id;

    v_total_pruebas := v_total_pruebas + 1;

    RAISE NOTICE
        '01 CONFORME: Registro de entrega parcial';


    -- =========================================
    -- PRUEBA 02
    -- MODIFICAR TRABAJO SIN REMUNERACION
    -- =========================================

    UPDATE public.trabajos_realizados

    SET cantidad = 2,
        horas = 4

    WHERE id = v_trabajo_id;

    v_total_pruebas := v_total_pruebas + 1;

    RAISE NOTICE
        '02 CONFORME: Modificacion permitida';


    -- =========================================
    -- PRUEBA 03
    -- RECHAZAR CANTIDAD ACUMULADA EXCESIVA
    -- =========================================

    BEGIN

        UPDATE public.trabajos_realizados

        SET cantidad = v_cantidad_disponible + 1

        WHERE id = v_trabajo_id;

        RAISE EXCEPTION 'PRUEBA_FALLIDA_03';

    EXCEPTION WHEN OTHERS THEN

        IF SQLERRM <>
            'CANTIDAD_REALIZADA_SUPERA_REQUERIDA'
        THEN
            RAISE;
        END IF;

    END;

    v_total_pruebas := v_total_pruebas + 1;

    RAISE NOTICE
        '03 CONFORME: Cantidad acumulada protegida';


    -- =========================================
    -- PRUEBA 04
    -- RECHAZAR CANTIDAD CERO
    -- =========================================

    BEGIN

        UPDATE public.trabajos_realizados

        SET cantidad = 0

        WHERE id = v_trabajo_id;

        RAISE EXCEPTION 'PRUEBA_FALLIDA_04';

    EXCEPTION WHEN OTHERS THEN

        IF SQLERRM <> 'CANTIDAD_TRABAJO_INVALIDA'
        THEN
            RAISE;
        END IF;

    END;

    v_total_pruebas := v_total_pruebas + 1;

    RAISE NOTICE
        '04 CONFORME: Cantidad cero rechazada';


    -- =========================================
    -- PRUEBA 05
    -- RECHAZAR CANTIDAD FRACCIONARIA
    -- =========================================

    BEGIN

        UPDATE public.trabajos_realizados

        SET cantidad = 1.5

        WHERE id = v_trabajo_id;

        RAISE EXCEPTION 'PRUEBA_FALLIDA_05';

    EXCEPTION WHEN OTHERS THEN

        IF SQLERRM <> 'CANTIDAD_TRABAJO_INVALIDA'
        THEN
            RAISE;
        END IF;

    END;

    v_total_pruebas := v_total_pruebas + 1;

    RAISE NOTICE
        '05 CONFORME: Cantidad fraccionaria rechazada';


    -- =========================================
    -- PRUEBA 06
    -- RECHAZAR HORAS NEGATIVAS
    -- =========================================

    BEGIN

        UPDATE public.trabajos_realizados

        SET horas = -1

        WHERE id = v_trabajo_id;

        RAISE EXCEPTION 'PRUEBA_FALLIDA_06';

    EXCEPTION WHEN OTHERS THEN

        IF SQLERRM <> 'HORAS_TRABAJO_INVALIDAS'
        THEN
            RAISE;
        END IF;

    END;

    v_total_pruebas := v_total_pruebas + 1;

    RAISE NOTICE
        '06 CONFORME: Horas negativas rechazadas';


    -- =========================================
    -- PRUEBA 07
    -- PERMITIR CERO HORAS
    -- =========================================

    UPDATE public.trabajos_realizados

    SET horas = 0

    WHERE id = v_trabajo_id;

    v_total_pruebas := v_total_pruebas + 1;

    RAISE NOTICE
        '07 CONFORME: Horas informativas opcionales';


    -- =========================================
    -- PRUEBA 08
    -- PROTEGER IDENTIDAD DEL TRABAJO
    -- =========================================

    BEGIN

        UPDATE public.trabajos_realizados

        SET id = gen_random_uuid()

        WHERE id = v_trabajo_id;

        RAISE EXCEPTION 'PRUEBA_FALLIDA_08';

    EXCEPTION WHEN OTHERS THEN

        IF SQLERRM <>
            'IDENTIDAD_TRABAJO_NO_MODIFICABLE'
        THEN
            RAISE;
        END IF;

    END;

    v_total_pruebas := v_total_pruebas + 1;

    RAISE NOTICE
        '08 CONFORME: Identidad protegida';


    -- =========================================
    -- PRUEBA 09
    -- ELIMINAR TRABAJO SIN REMUNERACION
    -- =========================================

    DELETE FROM public.trabajos_realizados

    WHERE id = v_trabajo_id;

    IF NOT FOUND THEN

        RAISE EXCEPTION 'PRUEBA_FALLIDA_09';

    END IF;

    v_total_pruebas := v_total_pruebas + 1;

    RAISE NOTICE
        '09 CONFORME: Eliminacion permitida';


    -- =========================================
    -- PREPARAR TRABAJO CON REMUNERACION
    -- =========================================

    INSERT INTO public.trabajos_realizados (
        asignacion_id,
        componente_id,
        cantidad,
        horas,
        observacion
    )
    VALUES (
        v_asignacion_id,
        v_componente_id,
        1,
        2,
        'Prueba de proteccion economica'
    )
    RETURNING id INTO v_trabajo_id;


    INSERT INTO public.remuneraciones (
        trabajo_id,
        monto
    )
    VALUES (
        v_trabajo_id,
        150.00
    )
    RETURNING id INTO v_remuneracion_id;


    -- =========================================
    -- PRUEBA 10
    -- IMPEDIR MODIFICACION CON REMUNERACION
    -- =========================================

    BEGIN

        UPDATE public.trabajos_realizados

        SET cantidad = 2

        WHERE id = v_trabajo_id;

        RAISE EXCEPTION 'PRUEBA_FALLIDA_10';

    EXCEPTION WHEN OTHERS THEN

        IF SQLERRM <> 'TRABAJO_CON_REMUNERACION'
        THEN
            RAISE;
        END IF;

    END;

    v_total_pruebas := v_total_pruebas + 1;

    RAISE NOTICE
        '10 CONFORME: Trabajo remunerado protegido';


    -- =========================================
    -- PRUEBA 11
    -- IMPEDIR ELIMINACION CON REMUNERACION
    -- =========================================

    BEGIN

        DELETE FROM public.trabajos_realizados

        WHERE id = v_trabajo_id;

        RAISE EXCEPTION 'PRUEBA_FALLIDA_11';

    EXCEPTION WHEN OTHERS THEN

        IF SQLERRM <> 'TRABAJO_CON_REMUNERACION'
        THEN
            RAISE;
        END IF;

    END;

    v_total_pruebas := v_total_pruebas + 1;

    RAISE NOTICE
        '11 CONFORME: Eliminacion protegida';


    -- =========================================
    -- PRUEBA 12
    -- CONSERVAR COMPONENTES DE SOLO LECTURA
    -- =========================================

    BEGIN

        UPDATE public.componentes_curso

        SET cantidad = cantidad

        WHERE id = v_componente_id;

        RAISE EXCEPTION 'PRUEBA_FALLIDA_12';

    EXCEPTION

        WHEN insufficient_privilege THEN
            NULL;

    END;

    v_total_pruebas := v_total_pruebas + 1;

    RAISE NOTICE
        '12 CONFORME: Componentes de solo lectura';


    -- =========================================
    -- RESULTADO FINAL
    -- =========================================

    IF v_total_pruebas <> 12 THEN

        RAISE EXCEPTION
            'TOTAL_PRUEBAS_INCORRECTO';

    END IF;


    RAISE NOTICE
        'RESULTADO FINAL: % DE 12 PRUEBAS CONFORMES',
        v_total_pruebas;

END;

$test$;

ROLLBACK;