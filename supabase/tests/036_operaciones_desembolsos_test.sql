BEGIN;

SET LOCAL ROLE service_role;

DO $test$

DECLARE

    v_remuneracion public.remuneraciones%ROWTYPE;

    v_desembolso public.desembolsos%ROWTYPE;

    v_operacion_id uuid := gen_random_uuid();

    v_desembolso_id uuid;

    v_reintento_id uuid;

    v_version timestamptz;

    v_fecha date :=
        (now() AT TIME ZONE 'America/Lima')::date;

    v_total_inicial numeric;

    v_saldo_inicial numeric;

    v_cantidad_inicial bigint;

    v_cantidad_final bigint;

    v_importe numeric := 25.00;

BEGIN

    -- =========================================
    -- SELECCIONAR REMUNERACION DE PRUEBA
    -- =========================================

    SELECT r.*

    INTO v_remuneracion

    FROM public.remuneraciones r

    WHERE r.id =
        '9bf9f7bc-f693-4dd0-a296-c339e78ff02f';

    IF NOT FOUND THEN

        RAISE EXCEPTION
            'No se encontro la remuneracion TEST';

    END IF;

    v_version := v_remuneracion.updated_at;

    v_total_inicial :=
        v_remuneracion.monto_desembolsado;

    v_saldo_inicial :=
        v_remuneracion.monto -
        v_total_inicial;

    IF v_saldo_inicial <= v_importe THEN

        RAISE EXCEPTION
            'Saldo insuficiente para ejecutar las pruebas';

    END IF;

    SELECT COUNT(*)

    INTO v_cantidad_inicial

    FROM public.desembolsos;


    -- =========================================
    -- PRUEBA 01: REGISTRO TRANSACCIONAL
    -- =========================================

    v_desembolso_id :=

        public.registrar_desembolso_transaccional(

            v_remuneracion.id,

            v_version,

            v_operacion_id,

            v_fecha,

            v_importe,

            'TEST-RPC-039',

            'Prueba transaccional'

        );

    IF v_desembolso_id IS NULL THEN

        RAISE EXCEPTION
            'FALLO 01: desembolso no registrado';

    END IF;

    RAISE NOTICE
        'OK 01: registro transaccional';


    -- =========================================
    -- PRUEBA 02: ACTUALIZACION AUTOMATICA
    -- =========================================

    SELECT r.*

    INTO v_remuneracion

    FROM public.remuneraciones r

    WHERE r.id = v_remuneracion.id;

    IF v_remuneracion.monto_desembolsado <>

        v_total_inicial + v_importe

    THEN

        RAISE EXCEPTION
            'FALLO 02: total desembolsado incorrecto';

    END IF;

    RAISE NOTICE
        'OK 02: actualizacion automatica';


    -- =========================================
    -- PRUEBA 03: IDEMPOTENCIA
    -- =========================================

    v_reintento_id :=

        public.registrar_desembolso_transaccional(

            v_remuneracion.id,

            v_version,

            v_operacion_id,

            v_fecha,

            v_importe,

            'TEST-RPC-039',

            'Prueba transaccional'

        );

    IF v_reintento_id IS DISTINCT FROM
        v_desembolso_id

    THEN

        RAISE EXCEPTION
            'FALLO 03: operacion duplicada';

    END IF;

    RAISE NOTICE
        'OK 03: idempotencia';


    -- =========================================
    -- PRUEBA 04: OPERACION INCOMPATIBLE
    -- =========================================

    BEGIN

        PERFORM public.registrar_desembolso_transaccional(

            v_remuneracion.id,
            v_version,
            v_operacion_id,
            v_fecha,
            30.00,
            'TEST-RPC-039',
            'Prueba transaccional'

        );

        RAISE EXCEPTION
            'FALLO 04: operacion incompatible aceptada';

    EXCEPTION WHEN OTHERS THEN

        IF SQLERRM <>
            'OPERACION_DESEMBOLSO_INCOMPATIBLE'
        THEN
            RAISE;
        END IF;

    END;

    RAISE NOTICE
        'OK 04: operacion incompatible rechazada';


    -- =========================================
    -- PRUEBA 05: VERSION DESACTUALIZADA
    -- =========================================

    BEGIN

        PERFORM public.registrar_desembolso_transaccional(

            v_remuneracion.id,
            v_remuneracion.updated_at - interval '1 second',
            gen_random_uuid(),
            v_fecha,
            10.00,
            NULL,
            NULL

        );

        RAISE EXCEPTION
            'FALLO 05: version desactualizada aceptada';

    EXCEPTION WHEN OTHERS THEN

        IF SQLERRM <>
            'VERSION_REMUNERACION_DESACTUALIZADA'
        THEN
            RAISE;
        END IF;

    END;

    RAISE NOTICE
        'OK 05: control de versiones';


    -- =========================================
    -- PRUEBA 06: EXCESO DE PAGO
    -- =========================================

    BEGIN

        PERFORM public.registrar_desembolso_transaccional(

            v_remuneracion.id,
            v_remuneracion.updated_at,
            gen_random_uuid(),
            v_fecha,
            v_saldo_inicial + 1,
            NULL,
            NULL

        );

        RAISE EXCEPTION
            'FALLO 06: exceso de pago aceptado';

    EXCEPTION WHEN OTHERS THEN

        IF SQLERRM <>
            'DESEMBOLSO_SUPERA_SALDO_PENDIENTE'
        THEN
            RAISE;
        END IF;

    END;

    RAISE NOTICE
        'OK 06: exceso de pago rechazado';


    -- =========================================
    -- PRUEBA 07: MONTO CERO
    -- =========================================

    BEGIN

        PERFORM public.registrar_desembolso_transaccional(

            v_remuneracion.id,
            v_remuneracion.updated_at,
            gen_random_uuid(),
            v_fecha,
            0,
            NULL,
            NULL

        );

        RAISE EXCEPTION
            'FALLO 07: monto cero aceptado';

    EXCEPTION WHEN OTHERS THEN

        IF SQLERRM <> 'MONTO_DESEMBOLSO_INVALIDO' THEN
            RAISE;
        END IF;

    END;

    RAISE NOTICE
        'OK 07: monto cero rechazado';


    -- =========================================
    -- PRUEBA 08: MONTO NEGATIVO
    -- =========================================

    BEGIN

        PERFORM public.registrar_desembolso_transaccional(

            v_remuneracion.id,
            v_remuneracion.updated_at,
            gen_random_uuid(),
            v_fecha,
            -10.00,
            NULL,
            NULL

        );

        RAISE EXCEPTION
            'FALLO 08: monto negativo aceptado';

    EXCEPTION WHEN OTHERS THEN

        IF SQLERRM <> 'MONTO_DESEMBOLSO_INVALIDO' THEN
            RAISE;
        END IF;

    END;

    RAISE NOTICE
        'OK 08: monto negativo rechazado';


    -- =========================================
    -- PRUEBA 09: PRECISION MONETARIA
    -- =========================================

    BEGIN

        PERFORM public.registrar_desembolso_transaccional(

            v_remuneracion.id,
            v_remuneracion.updated_at,
            gen_random_uuid(),
            v_fecha,
            10.125,
            NULL,
            NULL

        );

        RAISE EXCEPTION
            'FALLO 09: tres decimales aceptados';

    EXCEPTION WHEN OTHERS THEN

        IF SQLERRM <> 'MONTO_DESEMBOLSO_INVALIDO' THEN
            RAISE;
        END IF;

    END;

    RAISE NOTICE
        'OK 09: precision monetaria';


    -- =========================================
    -- PRUEBA 10: FECHA FUTURA
    -- =========================================

    BEGIN

        PERFORM public.registrar_desembolso_transaccional(

            v_remuneracion.id,
            v_remuneracion.updated_at,
            gen_random_uuid(),
            v_fecha + 1,
            10.00,
            NULL,
            NULL

        );

        RAISE EXCEPTION
            'FALLO 10: fecha futura aceptada';

    EXCEPTION WHEN OTHERS THEN

        IF SQLERRM <> 'FECHA_DESEMBOLSO_INVALIDA' THEN
            RAISE;
        END IF;

    END;

    RAISE NOTICE
        'OK 10: fecha futura rechazada';


    -- =========================================
    -- PRUEBA 11: INSERCION DIRECTA PROHIBIDA
    -- =========================================

    BEGIN

        INSERT INTO public.desembolsos (

            remuneracion_id,
            operacion_id,
            fecha,
            monto

        ) VALUES (

            v_remuneracion.id,
            gen_random_uuid(),
            v_fecha,
            10.00

        );

        RAISE EXCEPTION
            'FALLO 11: insercion directa permitida';

    EXCEPTION

        WHEN insufficient_privilege THEN
            NULL;

    END;

    RAISE NOTICE
        'OK 11: insercion directa bloqueada';


    -- =========================================
    -- PRUEBA 12: MODIFICACION PROHIBIDA
    -- =========================================

    BEGIN

        UPDATE public.desembolsos

        SET monto = 1.00

        WHERE id = v_desembolso_id;

        RAISE EXCEPTION
            'FALLO 12: modificacion permitida';

    EXCEPTION

        WHEN insufficient_privilege THEN
            NULL;

    END;

    RAISE NOTICE
        'OK 12: modificacion bloqueada';


    -- =========================================
    -- PRUEBA 13: ELIMINACION PROHIBIDA
    -- =========================================

    BEGIN

        DELETE FROM public.desembolsos

        WHERE id = v_desembolso_id;

        RAISE EXCEPTION
            'FALLO 13: eliminacion permitida';

    EXCEPTION

        WHEN insufficient_privilege THEN
            NULL;

    END;

    RAISE NOTICE
        'OK 13: eliminacion bloqueada';


    -- =========================================
    -- PRUEBA 14: ALTERACION DIRECTA DEL SALDO
    -- =========================================

    BEGIN

        UPDATE public.remuneraciones

        SET monto_desembolsado = 0

        WHERE id = v_remuneracion.id;

        RAISE EXCEPTION
            'FALLO 14: alteracion directa permitida';

    EXCEPTION

        WHEN insufficient_privilege THEN
            NULL;

    END;

    RAISE NOTICE
        'OK 14: alteracion del saldo bloqueada';


    -- =========================================
    -- PRUEBA 15: INTEGRIDAD DEL REGISTRO
    -- =========================================

    SELECT d.*

    INTO v_desembolso

    FROM public.desembolsos d

    WHERE d.id = v_desembolso_id;

    IF NOT FOUND

        OR v_desembolso.monto <> v_importe

        OR v_desembolso.operacion_id
            IS DISTINCT FROM v_operacion_id

    THEN

        RAISE EXCEPTION
            'FALLO 15: registro inconsistente';

    END IF;

    RAISE NOTICE
        'OK 15: integridad del registro';


    -- =========================================
    -- PRUEBA 16: AUSENCIA DE DUPLICADOS
    -- =========================================

    SELECT COUNT(*)

    INTO v_cantidad_final

    FROM public.desembolsos;

    IF v_cantidad_final <>
        v_cantidad_inicial + 1

    THEN

        RAISE EXCEPTION
            'FALLO 16: cantidad incorrecta de desembolsos';

    END IF;

    RAISE NOTICE
        'OK 16: ausencia de duplicados';


    -- =========================================
    -- PRUEBA 17: CONSISTENCIA FINANCIERA
    -- =========================================

    IF EXISTS (

        SELECT 1

        FROM public.remuneraciones r

        WHERE r.monto_desembolsado <>

            COALESCE(

                (
                    SELECT SUM(d.monto)

                    FROM public.desembolsos d

                    WHERE d.remuneracion_id = r.id
                ),

                0

            )

        OR r.monto_desembolsado > r.monto

    ) THEN

        RAISE EXCEPTION
            'FALLO 17: inconsistencia financiera';

    END IF;

    RAISE NOTICE
        'OK 17: consistencia financiera';


    RAISE NOTICE
        'RESULTADO: 17 pruebas transaccionales conformes';

END;

$test$;

ROLLBACK;