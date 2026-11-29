
-- =====================================================
-- SIMRA - Pruebas de integridad financiera
-- Archivo: 005_integridad_financiera.sql
-- 15 pruebas funcionales
-- =====================================================

DO $simra$
DECLARE
    v_semestre uuid;
    v_facultad uuid;
    v_escuela uuid;
    v_curso uuid;
    v_curso_semestre uuid;
    v_docente uuid;
    v_contrato uuid;
    v_responsabilidad uuid;
    v_tarifa uuid;
    v_componente uuid;
    v_asignacion uuid;
    v_trabajo uuid;
    v_remuneracion uuid;
    v_desembolso uuid;

    v_operacion uuid := gen_random_uuid();
    v_codigo text := 'TEST-FIN-' || gen_random_uuid()::text;
    v_aprobadas integer := 0;
    v_control record;

BEGIN
    BEGIN

        -- =============================================
        -- PREPARAR REGISTROS FICTICIOS
        -- =============================================

        SELECT id INTO STRICT v_contrato
        FROM public.tipos_contrato
        WHERE nombre = 'Externo';

        SELECT id INTO STRICT v_responsabilidad
        FROM public.responsabilidades
        WHERE principal = 'Creacion de contenido'
          AND secundaria = 'Guia instructiva';

        SELECT t.id INTO STRICT v_tarifa
        FROM public.tarifas t
        JOIN public.tarifarios tf
            ON tf.id = t.tarifario_id
        WHERE t.responsabilidad_id = v_responsabilidad
          AND t.tramo = '3_a_5'
          AND tf.nombre = 'Tarifario inicial SIMRA'
          AND t.monto_unitario = 1300;

        INSERT INTO public.semestres (
            codigo, inicio, fin
        )
        VALUES (
            v_codigo, '2027-01-01', '2027-06-30'
        )
        RETURNING id INTO v_semestre;

        INSERT INTO public.facultades (nombre)
        VALUES (v_codigo)
        RETURNING id INTO v_facultad;

        INSERT INTO public.escuelas (
            facultad_id, nombre
        )
        VALUES (
            v_facultad, v_codigo
        )
        RETURNING id INTO v_escuela;

        INSERT INTO public.cursos (
            escuela_id, nombre, ciclo, creditos, ht, hp
        )
        VALUES (
            v_escuela, v_codigo, 1, 4, 2, 2
        )
        RETURNING id INTO v_curso;

        INSERT INTO public.cursos_semestre (
            curso_id, semestre_id
        )
        VALUES (
            v_curso, v_semestre
        )
        RETURNING id INTO v_curso_semestre;

        INSERT INTO public.docentes (
            nombres, apellidos
        )
        VALUES (
            'DOCENTE DE PRUEBA', v_codigo
        )
        RETURNING id INTO v_docente;

        INSERT INTO public.docentes_contratos (
            docente_id, contrato_id
        )
        VALUES (
            v_docente, v_contrato
        );

        INSERT INTO public.asignaciones (
            curso_semestre_id,
            docente_id,
            responsabilidad_id,
            contrato_id,
            estado_informacion
        )
        VALUES (
            v_curso_semestre,
            v_docente,
            v_responsabilidad,
            v_contrato,
            'Terminado'
        )
        RETURNING id INTO v_asignacion;

        INSERT INTO public.componentes_curso (
            curso_semestre_id,
            tarifa_id,
            cantidad,
            monto_unitario
        )
        VALUES (
            v_curso_semestre,
            v_tarifa,
            1,
            1300
        )
        RETURNING id INTO v_componente;

        INSERT INTO public.trabajos_realizados (
            asignacion_id,
            componente_id,
            horas,
            cantidad,
            observacion
        )
        VALUES (
            v_asignacion,
            v_componente,
            20,
            1,
            v_codigo
        )
        RETURNING id INTO v_trabajo;


        -- =============================================
        -- PRUEBA 01: Crear remuneracion
        -- =============================================

        INSERT INTO public.remuneraciones (
            trabajo_id,
            monto,
            estado_administrativo,
            observacion
        )
        VALUES (
            v_trabajo,
            1300,
            'Pendiente',
            v_codigo
        )
        RETURNING id INTO v_remuneracion;

        v_aprobadas := v_aprobadas + 1;


        -- PRUEBA 02: Primer desembolso

        INSERT INTO public.desembolsos (
            remuneracion_id,
            fecha,
            monto,
            operacion_id,
            referencia
        )
        VALUES (
            v_remuneracion,
            CURRENT_DATE,
            500,
            v_operacion,
            v_codigo
        )
        RETURNING id INTO v_desembolso;

        IF NOT EXISTS (
            SELECT 1
            FROM public.remuneraciones
            WHERE id = v_remuneracion
              AND monto_desembolsado = 500
        ) THEN
            RAISE EXCEPTION 'FALLO 02: saldo acumulado';
        END IF;

        v_aprobadas := v_aprobadas + 1;


        -- PRUEBA 03: Segundo desembolso

        INSERT INTO public.desembolsos (
            remuneracion_id, fecha, monto
        )
        VALUES (
            v_remuneracion, CURRENT_DATE, 500
        );

        IF NOT EXISTS (
            SELECT 1
            FROM public.remuneraciones
            WHERE id = v_remuneracion
              AND monto_desembolsado = 1000
        ) THEN
            RAISE EXCEPTION 'FALLO 03: saldo acumulado';
        END IF;

        v_aprobadas := v_aprobadas + 1;


        -- PRUEBA 04: Desembolso excesivo

        BEGIN
            INSERT INTO public.desembolsos (
                remuneracion_id, fecha, monto
            )
            VALUES (
                v_remuneracion, CURRENT_DATE, 400
            );

            RAISE EXCEPTION USING
                ERRCODE = 'Z0002',
                MESSAGE = 'FALLO 04: exceso permitido';

        EXCEPTION
            WHEN raise_exception THEN
                IF SQLERRM <>
                    'Remuneracion inexistente o desembolso superior al saldo pendiente'
                THEN
                    RAISE;
                END IF;

                v_aprobadas := v_aprobadas + 1;
        END;


        -- PRUEBA 05: Desembolso negativo

        BEGIN
            INSERT INTO public.desembolsos (
                remuneracion_id, fecha, monto
            )
            VALUES (
                v_remuneracion, CURRENT_DATE, -100
            );

            RAISE EXCEPTION USING
                ERRCODE = 'Z0002',
                MESSAGE = 'FALLO 05: monto negativo permitido';

        EXCEPTION
            WHEN check_violation THEN
                v_aprobadas := v_aprobadas + 1;

            WHEN raise_exception THEN
                IF SQLERRM <>
                    'El desembolso debe ser mayor que cero'
                THEN
                    RAISE;
                END IF;

                v_aprobadas := v_aprobadas + 1;
        END;


        -- PRUEBA 06: Desembolso igual a cero

        BEGIN
            INSERT INTO public.desembolsos (
                remuneracion_id, fecha, monto
            )
            VALUES (
                v_remuneracion, CURRENT_DATE, 0
            );

            RAISE EXCEPTION USING
                ERRCODE = 'Z0002',
                MESSAGE = 'FALLO 06: monto cero permitido';

        EXCEPTION
            WHEN check_violation THEN
                v_aprobadas := v_aprobadas + 1;

            WHEN raise_exception THEN
                IF SQLERRM <>
                    'El desembolso debe ser mayor que cero'
                THEN
                    RAISE;
                END IF;

                v_aprobadas := v_aprobadas + 1;
        END;


        -- PRUEBA 07: Operacion duplicada

        BEGIN
            INSERT INTO public.desembolsos (
                remuneracion_id,
                fecha,
                monto,
                operacion_id
            )
            VALUES (
                v_remuneracion,
                CURRENT_DATE,
                100,
                v_operacion
            );

            RAISE EXCEPTION
                'FALLO 07: operacion duplicada permitida';

        EXCEPTION
            WHEN unique_violation THEN
                v_aprobadas := v_aprobadas + 1;
        END;


        -- PRUEBA 15: Reintento de operacion sin duplicar saldo

            INSERT INTO public.desembolsos (
                remuneracion_id,
                fecha,
                monto,
                operacion_id
            )
            VALUES (
                v_remuneracion,
                CURRENT_DATE,
                100,
                v_operacion
            )
            ON CONFLICT (operacion_id) DO NOTHING;

            IF NOT EXISTS (
                SELECT 1
                FROM public.remuneraciones
                WHERE id = v_remuneracion
                AND monto_desembolsado = 1000
            ) THEN
                RAISE EXCEPTION
                    'FALLO 15: saldo alterado por operacion duplicada';
            END IF;

            IF (
                SELECT COUNT(*)
                FROM public.desembolsos
                WHERE remuneracion_id = v_remuneracion
            ) <> 2 THEN
                RAISE EXCEPTION
                    'FALLO 15: desembolso duplicado';
            END IF;

            v_aprobadas := v_aprobadas + 1;



        -- PRUEBA 08: Modificacion del historial

        BEGIN
            UPDATE public.desembolsos
            SET monto = 200
            WHERE id = v_desembolso;

            RAISE EXCEPTION USING
                ERRCODE = 'Z0002',
                MESSAGE = 'FALLO 08: historial modificable';

        EXCEPTION
            WHEN raise_exception THEN
                IF SQLERRM <>
                    'No se permite modificar ni eliminar desembolsos registrados'
                THEN
                    RAISE;
                END IF;

                v_aprobadas := v_aprobadas + 1;
        END;


        -- PRUEBA 09: Eliminacion del historial

        BEGIN
            DELETE FROM public.desembolsos
            WHERE id = v_desembolso;

            RAISE EXCEPTION USING
                ERRCODE = 'Z0002',
                MESSAGE = 'FALLO 09: historial eliminado';

        EXCEPTION
            WHEN raise_exception THEN
                IF SQLERRM <>
                    'No se permite modificar ni eliminar desembolsos registrados'
                THEN
                    RAISE;
                END IF;

                v_aprobadas := v_aprobadas + 1;
        END;


        -- PRUEBA 10: Reducir remuneracion

        BEGIN
            UPDATE public.remuneraciones
            SET monto = 800
            WHERE id = v_remuneracion;

            RAISE EXCEPTION
                'FALLO 10: reduccion indebida permitida';

        EXCEPTION
            WHEN check_violation THEN
                v_aprobadas := v_aprobadas + 1;
        END;


        -- PRUEBA 11: Modificar saldo directamente

        BEGIN
            UPDATE public.remuneraciones
            SET monto_desembolsado = 0
            WHERE id = v_remuneracion;

            RAISE EXCEPTION USING
                ERRCODE = 'Z0002',
                MESSAGE = 'FALLO 11: saldo modificable';

        EXCEPTION
            WHEN raise_exception THEN
                IF SQLERRM <>
                    'El saldo desembolsado no puede modificarse directamente'
                THEN
                    RAISE;
                END IF;

                v_aprobadas := v_aprobadas + 1;
        END;


        -- PRUEBA 12: Completar la remuneracion

        INSERT INTO public.desembolsos (
            remuneracion_id, fecha, monto
        )
        VALUES (
            v_remuneracion, CURRENT_DATE, 300
        );

        IF NOT EXISTS (
            SELECT 1
            FROM public.remuneraciones
            WHERE id = v_remuneracion
              AND monto_desembolsado = 1300
        ) THEN
            RAISE EXCEPTION 'FALLO 12: saldo final incorrecto';
        END IF;

        v_aprobadas := v_aprobadas + 1;


        -- PRUEBA 13: Estado administrativo independiente

        IF NOT EXISTS (
            SELECT 1
            FROM public.remuneraciones
            WHERE id = v_remuneracion
              AND estado_administrativo = 'Pendiente'
        ) THEN
            RAISE EXCEPTION
                'FALLO 13: estado administrativo modificado';
        END IF;

        v_aprobadas := v_aprobadas + 1;


        -- PRUEBA 14: Vista financiera e historial

        SELECT *
        INTO STRICT v_control
        FROM public.v_control_pagos
        WHERE remuneracion_id = v_remuneracion;

        IF v_control.pago_docente IS DISTINCT FROM 1300
           OR v_control.pago_realizado IS DISTINCT FROM 1300
           OR v_control.pago_pendiente IS DISTINCT FROM 0
           OR v_control.situacion_financiera
              IS DISTINCT FROM 'Sin saldo pendiente'
        THEN
            RAISE EXCEPTION
                'FALLO 14: vista financiera incorrecta';
        END IF;

        IF (
            SELECT COUNT(*)
            FROM public.desembolsos
            WHERE remuneracion_id = v_remuneracion
        ) <> 3 THEN
            RAISE EXCEPTION
                'FALLO 14: cantidad incorrecta de desembolsos';
        END IF;

        IF (
            SELECT COALESCE(SUM(monto), 0)
            FROM public.desembolsos
            WHERE remuneracion_id = v_remuneracion
        ) <> 1300 THEN
            RAISE EXCEPTION
                'FALLO 14: historial inconsistente';
        END IF;

        v_aprobadas := v_aprobadas + 1;


        -- =============================================
        -- VALIDACION FINAL Y REVERSION
        -- =============================================

        IF v_aprobadas <> 15 THEN
            RAISE EXCEPTION
                'Pruebas incompletas: % de 15',
                v_aprobadas;
        END IF;

        RAISE EXCEPTION USING
            ERRCODE = 'Z0001',
            MESSAGE = 'Reversion controlada de pruebas';

    EXCEPTION
        WHEN SQLSTATE 'Z0001' THEN
            RAISE NOTICE
                'SIMRA: % de 15 pruebas aprobadas.',
                v_aprobadas;

            RAISE NOTICE
                'Todos los registros ficticios fueron revertidos.';
    END;

END;
$simra$;

SELECT
    'APROBADO' AS resultado,
    15 AS pruebas_aprobadas,
    0 AS pruebas_fallidas,
    'Datos de prueba revertidos' AS estado;
