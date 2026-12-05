BEGIN;

SET LOCAL ROLE service_role;

DO $test$

DECLARE

    v_presupuesto public.presupuestos%ROWTYPE;

    v_id uuid :=
        'b6499cbd-6413-4657-a137-8f35ac97f441';

    v_version timestamptz;

    v_version_nueva timestamptz;

    v_monto_inicial numeric;

    v_historial_inicial bigint;

    v_historial_final bigint;

    v_caso record;

BEGIN

    SELECT *

    INTO STRICT v_presupuesto

    FROM public.presupuestos

    WHERE id = v_id;

    v_version := v_presupuesto.updated_at;

    v_monto_inicial := v_presupuesto.monto_asignado;

    SELECT COUNT(*)

    INTO v_historial_inicial

    FROM public.presupuestos_historial

    WHERE presupuesto_id = v_id;


    -- PRUEBA 01: IMPEDIR DUPLICADOS

    BEGIN

        PERFORM public.crear_presupuesto_transaccional(
            v_presupuesto.semestre_id,
            8000.00,
            'TEST duplicado'
        );

        RAISE EXCEPTION 'FALLO 01';

    EXCEPTION WHEN OTHERS THEN

        IF SQLERRM <> 'PRESUPUESTO_SEMESTRE_EXISTENTE' THEN
            RAISE;
        END IF;

    END;

    RAISE NOTICE 'OK 01: duplicado rechazado';


    -- PRUEBAS 02 A 04: IMPORTES INVALIDOS

    FOR v_caso IN

        SELECT *
        FROM (
            VALUES
                (2, -100.00::numeric),
                (3, 100.125::numeric),
                (4, 1000000000000.00::numeric)
        ) AS casos(numero, monto)

    LOOP

        BEGIN

            PERFORM public.actualizar_presupuesto_transaccional(
                v_id,
                v_version,
                v_caso.monto,
                'TEST importe invalido'
            );

            RAISE EXCEPTION 'FALLO %', v_caso.numero;

        EXCEPTION WHEN OTHERS THEN

            IF SQLERRM <> 'MONTO_PRESUPUESTO_INVALIDO' THEN
                RAISE;
            END IF;

        END;

        RAISE NOTICE 'OK %: importe invalido rechazado',
            v_caso.numero;

    END LOOP;


    -- PRUEBA 05: JUSTIFICACION OBLIGATORIA

    BEGIN

        PERFORM public.actualizar_presupuesto_transaccional(
            v_id,
            v_version,
            v_monto_inicial + 100,
            '   '
        );

        RAISE EXCEPTION 'FALLO 05';

    EXCEPTION WHEN OTHERS THEN

        IF SQLERRM <> 'JUSTIFICACION_PRESUPUESTO_REQUERIDA' THEN
            RAISE;
        END IF;

    END;

    RAISE NOTICE 'OK 05: justificacion obligatoria';


    -- PRUEBA 06: AJUSTE VALIDO

    PERFORM public.actualizar_presupuesto_transaccional(
        v_id,
        v_version,
        v_monto_inicial + 100,
        'TEST ampliacion temporal'
    );

    IF NOT EXISTS (

        SELECT 1

        FROM public.presupuestos

        WHERE id = v_id

        AND monto_asignado = v_monto_inicial + 100

    ) THEN

        RAISE EXCEPTION 'FALLO 06';

    END IF;

    RAISE NOTICE 'OK 06: ajuste registrado';


    -- PRUEBA 07: VERSION MONOTONICA

    SELECT updated_at

    INTO STRICT v_version_nueva

    FROM public.presupuestos

    WHERE id = v_id;

    IF v_version_nueva <= v_version THEN

        RAISE EXCEPTION 'FALLO 07';

    END IF;

    RAISE NOTICE 'OK 07: version incrementada';


    -- PRUEBA 08: VERSION DESACTUALIZADA

    BEGIN

        PERFORM public.actualizar_presupuesto_transaccional(
            v_id,
            v_version,
            v_monto_inicial + 200,
            'TEST version anterior'
        );

        RAISE EXCEPTION 'FALLO 08';

    EXCEPTION WHEN OTHERS THEN

        IF SQLERRM <> 'VERSION_PRESUPUESTO_DESACTUALIZADA' THEN
            RAISE;
        END IF;

    END;

    RAISE NOTICE 'OK 08: version anterior rechazada';


    -- PRUEBA 09: HISTORIAL AUTOMATICO

    IF NOT EXISTS (

        SELECT 1

        FROM public.presupuestos_historial

        WHERE presupuesto_id = v_id

        AND monto_anterior = v_monto_inicial

        AND monto_nuevo = v_monto_inicial + 100

        AND tipo_operacion = 'ajuste'

        AND observacion = 'TEST ampliacion temporal'

    ) THEN

        RAISE EXCEPTION 'FALLO 09';

    END IF;

    RAISE NOTICE 'OK 09: historial correcto';


    -- PRUEBA 10: OPERACION SIN CAMBIOS

    PERFORM public.actualizar_presupuesto_transaccional(
        v_id,
        v_version_nueva,
        v_monto_inicial + 100,
        'TEST ampliacion temporal'
    );

    SELECT COUNT(*)

    INTO v_historial_final

    FROM public.presupuestos_historial

    WHERE presupuesto_id = v_id;

    IF v_historial_final <> v_historial_inicial + 1 THEN

        RAISE EXCEPTION 'FALLO 10';

    END IF;

    IF NOT EXISTS (

        SELECT 1

        FROM public.presupuestos

        WHERE id = v_id

        AND updated_at = v_version_nueva

    ) THEN

        RAISE EXCEPTION 'FALLO 10: version modificada';

    END IF;

    RAISE NOTICE 'OK 10: sin historial duplicado';


    -- PRUEBA 11: PRESUPUESTO CERO

    PERFORM public.actualizar_presupuesto_transaccional(
        v_id,
        v_version_nueva,
        0.00,
        'TEST presupuesto cero'
    );

    IF NOT EXISTS (

        SELECT 1

        FROM public.presupuestos

        WHERE id = v_id

        AND monto_asignado = 0

    ) THEN

        RAISE EXCEPTION 'FALLO 11';

    END IF;

    RAISE NOTICE 'OK 11: presupuesto cero permitido';


    -- PRUEBA 12: ESCRITURA DIRECTA BLOQUEADA

    BEGIN

        UPDATE public.presupuestos

        SET monto_asignado = 999

        WHERE id = v_id;

        RAISE EXCEPTION 'FALLO 12';

    EXCEPTION WHEN insufficient_privilege THEN

        NULL;

    END;

    RAISE NOTICE 'OK 12: escritura directa bloqueada';


    -- PRUEBA 13: ELIMINACION BLOQUEADA

    BEGIN

        DELETE FROM public.presupuestos

        WHERE id = v_id;

        RAISE EXCEPTION 'FALLO 13';

    EXCEPTION WHEN insufficient_privilege THEN

        NULL;

    END;

    RAISE NOTICE 'OK 13: eliminacion bloqueada';


    -- PRUEBA 14: HISTORIAL PROTEGIDO

    BEGIN

        UPDATE public.presupuestos_historial

        SET monto_nuevo = 1

        WHERE presupuesto_id = v_id;

        RAISE EXCEPTION 'FALLO 14';

    EXCEPTION WHEN insufficient_privilege THEN

        NULL;

    END;

    RAISE NOTICE 'OK 14: historial protegido';


    -- PRUEBA 15: CONSISTENCIA FINAL

    IF EXISTS (

        SELECT 1

        FROM public.presupuestos p

        WHERE p.monto_asignado IS DISTINCT FROM (

            SELECT h.monto_nuevo

            FROM public.presupuestos_historial h

            WHERE h.presupuesto_id = p.id

            ORDER BY h.created_at DESC, h.id DESC

            LIMIT 1

        )

    ) THEN

        RAISE EXCEPTION 'FALLO 15';

    END IF;

    RAISE NOTICE 'OK 15: consistencia presupuestaria';

    RAISE NOTICE 'RESULTADO: 15 pruebas conformes';

END;

$test$;

ROLLBACK;