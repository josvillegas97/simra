BEGIN;

SET LOCAL ROLE service_role;

DO $test$

DECLARE

    v_id uuid :=
        '9bf9f7bc-f693-4dd0-a296-c339e78ff02f';

    v_version_1 timestamptz;

    v_version_2 timestamptz;

    v_version_3 timestamptz;

    v_operacion_id uuid := gen_random_uuid();

    v_desembolso_id uuid;

    v_reintento_id uuid;

    v_fecha date :=
        (now() AT TIME ZONE 'America/Lima')::date;

BEGIN

    SELECT updated_at

    INTO STRICT v_version_1

    FROM public.remuneraciones

    WHERE id = v_id;


    -- PRUEBA 01: ACTUALIZAR ESTADO

    PERFORM
        public.actualizar_estado_remuneracion_transaccional(

            v_id,

            v_version_1,

            'Aprobado'

        );

    SELECT updated_at

    INTO STRICT v_version_2

    FROM public.remuneraciones

    WHERE id = v_id;

    IF v_version_2 <= v_version_1 THEN

        RAISE EXCEPTION
            'FALLO 01: version no incrementada';

    END IF;

    RAISE NOTICE
        'OK 01: incremento de version';


    -- PRUEBA 02: REGISTRAR DESEMBOLSO

    v_desembolso_id :=

        public.registrar_desembolso_transaccional(

            v_id,

            v_version_2,

            v_operacion_id,

            v_fecha,

            10.00,

            'TEST-VERSION-040',

            NULL

        );

    SELECT updated_at

    INTO STRICT v_version_3

    FROM public.remuneraciones

    WHERE id = v_id;

    IF v_version_3 <= v_version_2 THEN

        RAISE EXCEPTION
            'FALLO 02: version no incrementada por pago';

    END IF;

    RAISE NOTICE
        'OK 02: incremento de version por desembolso';


    -- PRUEBA 03: RECHAZAR VERSION ANTERIOR

    BEGIN

        PERFORM
            public.registrar_desembolso_transaccional(

                v_id,

                v_version_2,

                gen_random_uuid(),

                v_fecha,

                10.00,

                NULL,

                NULL

            );

        RAISE EXCEPTION
            'FALLO 03: version anterior aceptada';

    EXCEPTION WHEN OTHERS THEN

        IF SQLERRM <>
            'VERSION_REMUNERACION_DESACTUALIZADA'
        THEN

            RAISE;

        END IF;

    END;

    RAISE NOTICE
        'OK 03: version anterior rechazada';


    -- PRUEBA 04: REINTENTO IDEMPOTENTE

    v_reintento_id :=

        public.registrar_desembolso_transaccional(

            v_id,

            v_version_2,

            v_operacion_id,

            v_fecha,

            10.00,

            'TEST-VERSION-040',

            NULL

        );

    IF v_reintento_id IS DISTINCT FROM
        v_desembolso_id

    THEN

        RAISE EXCEPTION
            'FALLO 04: desembolso duplicado';

    END IF;

    RAISE NOTICE
        'OK 04: idempotencia conservada';


    -- PRUEBA 05: VERIFICAR IMPORTE ACUMULADO

    IF NOT EXISTS (

        SELECT 1

        FROM public.remuneraciones

        WHERE id = v_id

        AND monto = 200.00

        AND monto_desembolsado = 10.00

    ) THEN

        RAISE EXCEPTION
            'FALLO 05: importe acumulado incorrecto';

    END IF;

    RAISE NOTICE
        'OK 05: integridad monetaria';


    RAISE NOTICE
        'RESULTADO: 5 pruebas conformes';

END;

$test$;

ROLLBACK;