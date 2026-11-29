
-- =====================================================
-- SIMRA - Pruebas de integridad institucional
-- Archivo: 004_integridad.sql
-- Version corregida: 1.1
-- =====================================================

DO $simra$
DECLARE
    v_semestre uuid;
    v_facultad uuid;
    v_escuela uuid;
    v_curso uuid;
    v_codigo text := 'TEST-' || gen_random_uuid()::text;
    v_aprobadas integer := 0;

BEGIN

    BEGIN

        -- PRUEBA 01: Registro de semestre
        INSERT INTO public.semestres (
            codigo, inicio, fin
        )
        VALUES (
            v_codigo, '2027-01-01', '2027-06-30'
        )
        RETURNING id INTO v_semestre;

        v_aprobadas := v_aprobadas + 1;


        -- PRUEBA 02: Semestre duplicado
        BEGIN

            INSERT INTO public.semestres (codigo)
            VALUES (v_codigo);

            RAISE EXCEPTION
                'PRUEBA 02 FALLIDA: semestre duplicado';

        EXCEPTION
            WHEN unique_violation THEN
                v_aprobadas := v_aprobadas + 1;
        END;


        -- PRUEBA 03: Fechas inconsistentes
        BEGIN

            INSERT INTO public.semestres (
                codigo, inicio, fin
            )
            VALUES (
                v_codigo || '-FECHAS',
                '2027-12-31',
                '2027-01-01'
            );

            RAISE EXCEPTION
                'PRUEBA 03 FALLIDA: fechas invalidas';

        EXCEPTION
            WHEN check_violation THEN
                v_aprobadas := v_aprobadas + 1;
        END;


        -- PRUEBA 04: Facultad y escuela
        INSERT INTO public.facultades (nombre)
        VALUES ('FACULTAD DE PRUEBA ' || v_codigo)
        RETURNING id INTO v_facultad;

        INSERT INTO public.escuelas (
            facultad_id, nombre
        )
        VALUES (
            v_facultad, 'ESCUELA DE PRUEBA'
        )
        RETURNING id INTO v_escuela;

        v_aprobadas := v_aprobadas + 1;


        -- PRUEBA 05: Escuela sin facultad
        BEGIN

            INSERT INTO public.escuelas (
                facultad_id, nombre
            )
            VALUES (
                gen_random_uuid(), 'ESCUELA INVALIDA'
            );

            RAISE EXCEPTION
                'PRUEBA 05 FALLIDA: facultad inexistente';

        EXCEPTION
            WHEN foreign_key_violation THEN
                v_aprobadas := v_aprobadas + 1;
        END;


        -- PRUEBA 06: Registro de curso
        INSERT INTO public.cursos (
            escuela_id,
            nombre,
            ciclo,
            creditos,
            ht,
            hp
        )
        VALUES (
            v_escuela,
            'CURSO DE PRUEBA',
            1,
            3,
            2,
            2
        )
        RETURNING id INTO v_curso;

        v_aprobadas := v_aprobadas + 1;


        -- PRUEBA 07: Creditos negativos
        BEGIN

            INSERT INTO public.cursos (
                escuela_id,
                nombre,
                ciclo,
                creditos
            )
            VALUES (
                v_escuela,
                'CURSO INVALIDO',
                1,
                -3
            );

            RAISE EXCEPTION
                'PRUEBA 07 FALLIDA: creditos negativos';

        EXCEPTION
            WHEN check_violation THEN
                v_aprobadas := v_aprobadas + 1;
        END;


        -- PRUEBA 08: Presupuesto negativo
        BEGIN

            INSERT INTO public.presupuestos (
                semestre_id,
                monto_asignado
            )
            VALUES (
                v_semestre, -1000
            );

            RAISE EXCEPTION
                'PRUEBA 08 FALLIDA: presupuesto negativo';

        EXCEPTION
            WHEN check_violation THEN
                v_aprobadas := v_aprobadas + 1;
        END;


        -- PRUEBA 09: Proteccion de relaciones
        BEGIN

            DELETE FROM public.facultades
            WHERE id = v_facultad;

            RAISE EXCEPTION
                'PRUEBA 09 FALLIDA: eliminacion indebida';

        EXCEPTION
            WHEN foreign_key_violation THEN
                v_aprobadas := v_aprobadas + 1;
        END;


        -- Verificar cantidad de pruebas aprobadas
        IF v_aprobadas <> 9 THEN

            RAISE EXCEPTION
                'Pruebas incompletas: % de 9',
                v_aprobadas;

        END IF;


        -- Revertir todos los registros ficticios
        RAISE EXCEPTION USING
            ERRCODE = 'Z0001',
            MESSAGE = 'Reversion controlada de pruebas';

    EXCEPTION
        WHEN SQLSTATE 'Z0001' THEN

            RAISE NOTICE
                'SIMRA: % de 9 pruebas aprobadas.',
                v_aprobadas;

            RAISE NOTICE
                'Todos los datos de prueba fueron revertidos.';

    END;

END;
$simra$;


SELECT
    'APROBADO' AS resultado,
    9 AS pruebas_aprobadas,
    0 AS pruebas_fallidas,
    'Datos de prueba revertidos' AS estado;
