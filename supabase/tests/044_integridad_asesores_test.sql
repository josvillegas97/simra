BEGIN;

-- =============================================
-- VERIFICAR ENTORNO DE PRUEBAS
-- =============================================

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM public.semestres
        WHERE codigo = '2090-1'
    ) THEN
        RAISE EXCEPTION 'ENTORNO_SIMRA_TEST_NO_IDENTIFICADO';
    END IF;
END;
$$;

-- =============================================
-- 1. VERIFICAR PERMISOS
-- =============================================

DO $$
DECLARE
    v_tabla text;
BEGIN
    FOREACH v_tabla IN ARRAY ARRAY[
        'asesores',
        'pagos_asesores',
        'pagos_asesores_historial',
        'desembolsos_asesores',
        'operaciones_servicios_asesores',
        'desembolsos_asesores_grupos',
        'operaciones_asesores_canceladas'
    ]
    LOOP
        IF has_table_privilege(
            'service_role',
            'public.' || v_tabla,
            'INSERT,UPDATE,DELETE,TRUNCATE'
        ) THEN
            RAISE EXCEPTION
                'ESCRITURA_DIRECTA_PERMITIDA: %', v_tabla;
        END IF;
    END LOOP;

    IF has_function_privilege(
        'service_role',
        'public.crear_servicio_asesor_transaccional(uuid,uuid,uuid,text,numeric,numeric,text,text)',
        'EXECUTE'
    ) THEN
        RAISE EXCEPTION 'RPC_ANTIGUA_PERMITIDA';
    END IF;

    IF has_function_privilege(
        'service_role',
        'public.crear_servicios_asesor_masivo(uuid,uuid,jsonb)',
        'EXECUTE'
    ) THEN
        RAISE EXCEPTION 'RPC_MASIVA_ANTIGUA_PERMITIDA';
    END IF;

    IF NOT has_function_privilege(
        'service_role',
        'public.crear_servicios_asesor_idempotente(uuid,uuid,uuid,jsonb)',
        'EXECUTE'
    ) THEN
        RAISE EXCEPTION 'RPC_IDEMPOTENTE_NO_DISPONIBLE';
    END IF;

    IF NOT has_function_privilege(
        'service_role',
        'public.cancelar_operacion_asesor_transaccional(uuid)',
        'EXECUTE'
    ) THEN
        RAISE EXCEPTION 'RPC_CANCELACION_NO_DISPONIBLE';
    END IF;

    RAISE NOTICE 'OK: Permisos de operaciones de asesores';
END;
$$;

-- Ejecutar las operaciones como el rol utilizado
-- por el servidor de SIMRA.

SET LOCAL ROLE service_role;

-- =============================================
-- 2. PRUEBAS TRANSACCIONALES
-- =============================================

DO $$
DECLARE
    v_asesor uuid;
    v_semestre uuid;
    v_escuela uuid;

    v_operacion uuid := gen_random_uuid();

    v_operacion_pago uuid := gen_random_uuid();
    v_operacion_grupo uuid := gen_random_uuid();

    v_cancelada uuid := gen_random_uuid();

    v_servicios jsonb;
    v_distribucion jsonb;

    v_ids uuid[];
    v_reintento uuid[];

    v_servicio_1 uuid;
    v_servicio_2 uuid;

    v_version_1 timestamptz;
    v_version_2 timestamptz;

    v_pago uuid;
    v_pago_reintento uuid;

    v_grupo uuid;

    v_fecha date :=
        (clock_timestamp() AT TIME ZONE 'America/Lima')::date;

    v_estado text;

    v_total numeric;
    v_desembolsado numeric;
    v_cantidad integer;

BEGIN

    -- =========================================
    -- A. OBTENER CATALOGOS TEST
    -- =========================================

    SELECT id
    INTO STRICT v_semestre
    FROM public.semestres
    WHERE codigo = '2090-1';

    SELECT id
    INTO v_escuela
    FROM public.escuelas
    ORDER BY id
    LIMIT 1;

    IF v_escuela IS NULL THEN
        RAISE EXCEPTION 'ESCUELA_TEST_NO_DISPONIBLE';
    END IF;

    -- =========================================
    -- B. CREAR ASESOR EXTERNO
    -- =========================================

    v_asesor := public.crear_asesor_transaccional(
        'persona_externa',
        NULL,
        'ASESOR INTEGRIDAD',
        'TEST',
        NULL
    );

    IF NOT EXISTS (
        SELECT 1
        FROM public.asesores
        WHERE id = v_asesor
        AND activo = true
    ) THEN
        RAISE EXCEPTION 'ERROR_CREACION_ASESOR';
    END IF;

    RAISE NOTICE 'OK: Creacion de asesor';

    -- =========================================
    -- C. REGISTRAR SERVICIOS
    -- =========================================

    v_servicios := jsonb_build_array(
        jsonb_build_object(
            'escuela_id', v_escuela,
            'modalidad', 'curso',
            'cantidad', 4,
            'monto_unitario', 800,
            'descripcion', 'Cursos TEST',
            'observacion', NULL
        ),
        jsonb_build_object(
            'escuela_id', v_escuela,
            'modalidad', 'sesion',
            'cantidad', 2,
            'monto_unitario', 150,
            'descripcion', 'Sesiones TEST',
            'observacion', NULL
        )
    );

    v_ids := public.crear_servicios_asesor_idempotente(
        v_operacion,
        v_asesor,
        v_semestre,
        v_servicios
    );

    IF cardinality(v_ids) IS DISTINCT FROM 2 THEN
        RAISE EXCEPTION 'ERROR_REGISTRO_SERVICIOS';
    END IF;

    v_servicio_1 := v_ids[1];
    v_servicio_2 := v_ids[2];

    SELECT sum(monto_total)
    INTO v_total
    FROM public.pagos_asesores
    WHERE id = ANY(v_ids);

    IF v_total IS DISTINCT FROM 3500::numeric THEN
        RAISE EXCEPTION 'ERROR_VALORIZACION_SERVICIOS';
    END IF;

    RAISE NOTICE 'OK: Registro multiple por S/ 3500';

    -- =========================================
    -- D. IDEMPOTENCIA DEL REGISTRO
    -- =========================================

    v_reintento :=
        public.crear_servicios_asesor_idempotente(
            v_operacion,
            v_asesor,
            v_semestre,
            v_servicios
        );

    IF v_reintento IS DISTINCT FROM v_ids THEN
        RAISE EXCEPTION 'ERROR_IDEMPOTENCIA_SERVICIOS';
    END IF;

    SELECT count(*)
    INTO v_cantidad
    FROM public.pagos_asesores
    WHERE grupo_id = v_operacion;

    IF v_cantidad <> 2 THEN
        RAISE EXCEPTION 'SERVICIOS_DUPLICADOS';
    END IF;

    RAISE NOTICE 'OK: Registro idempotente';

    -- Rechazar el mismo UUID con datos diferentes.

    BEGIN
        PERFORM public.crear_servicios_asesor_idempotente(
            v_operacion,
            v_asesor,
            v_semestre,
            jsonb_set(
                v_servicios,
                '{0,cantidad}',
                '5'::jsonb
            )
        );

        RAISE EXCEPTION 'PRUEBA_NO_RECHAZADA';
    EXCEPTION
        WHEN OTHERS THEN
            IF SQLERRM <>
                'OPERACION_SERVICIOS_ASESOR_INCOMPATIBLE'
            THEN
                RAISE;
            END IF;
    END;

    RAISE NOTICE 'OK: UUID incompatible rechazado';

    -- =========================================
    -- E. DESEMBOLSO INDIVIDUAL
    -- =========================================

    SELECT updated_at
    INTO v_version_1
    FROM public.pagos_asesores
    WHERE id = v_servicio_1;

    v_pago :=
        public.registrar_desembolso_asesor_transaccional(
            v_servicio_1,
            v_version_1,
            v_operacion_pago,
            v_fecha,
            1000,
            'PAGO TEST',
            NULL
        );

    v_pago_reintento :=
        public.registrar_desembolso_asesor_transaccional(
            v_servicio_1,
            v_version_1,
            v_operacion_pago,
            v_fecha,
            1000,
            'PAGO TEST',
            NULL
        );

    IF v_pago_reintento IS DISTINCT FROM v_pago THEN
        RAISE EXCEPTION 'ERROR_IDEMPOTENCIA_DESEMBOLSO';
    END IF;

    SELECT monto_desembolsado
    INTO v_desembolsado
    FROM public.pagos_asesores
    WHERE id = v_servicio_1;

    IF v_desembolsado IS DISTINCT FROM 1000::numeric THEN
        RAISE EXCEPTION 'ERROR_SALDO_DESEMBOLSADO';
    END IF;

    RAISE NOTICE 'OK: Desembolso individual idempotente';

    -- =========================================
    -- F. RECHAZAR VERSION DESACTUALIZADA
    -- =========================================

    BEGIN
        PERFORM public.registrar_desembolso_asesor_transaccional(
            v_servicio_1,
            v_version_1,
            gen_random_uuid(),
            v_fecha,
            100,
            NULL,
            NULL
        );

        RAISE EXCEPTION 'PRUEBA_NO_RECHAZADA';
    EXCEPTION
        WHEN OTHERS THEN
            IF SQLERRM <>
                'VERSION_ASESORIA_DESACTUALIZADA'
            THEN
                RAISE;
            END IF;
    END;

    RAISE NOTICE 'OK: Version desactualizada rechazada';

    -- =========================================
    -- G. RECHAZAR SOBREPAGO
    -- =========================================

    SELECT updated_at
    INTO v_version_1
    FROM public.pagos_asesores
    WHERE id = v_servicio_1;

    BEGIN
        PERFORM public.registrar_desembolso_asesor_transaccional(
            v_servicio_1,
            v_version_1,
            gen_random_uuid(),
            v_fecha,
            2201,
            NULL,
            NULL
        );

        RAISE EXCEPTION 'PRUEBA_NO_RECHAZADA';
    EXCEPTION
        WHEN OTHERS THEN
            IF SQLERRM <>
                'DESEMBOLSO_ASESOR_SUPERA_SALDO'
            THEN
                RAISE;
            END IF;
    END;

    RAISE NOTICE 'OK: Sobrepago rechazado';

    -- =========================================
    -- H. DESEMBOLSO AGRUPADO
    -- =========================================

    SELECT updated_at
    INTO v_version_2
    FROM public.pagos_asesores
    WHERE id = v_servicio_2;

    v_distribucion := jsonb_build_array(
        jsonb_build_object(
            'pago_asesor_id', v_servicio_1,
            'operacion_id', gen_random_uuid(),
            'updated_at_esperado', v_version_1,
            'monto', 500
        ),
        jsonb_build_object(
            'pago_asesor_id', v_servicio_2,
            'operacion_id', gen_random_uuid(),
            'updated_at_esperado', v_version_2,
            'monto', 300
        )
    );

    v_grupo := public.registrar_desembolso_asesor_agrupado(
        v_operacion_grupo,
        v_asesor,
        v_semestre,
        v_fecha,
        800,
        'GRUPO TEST',
        NULL,
        v_distribucion
    );

    IF v_grupo IS DISTINCT FROM v_operacion_grupo THEN
        RAISE EXCEPTION 'ERROR_DESEMBOLSO_AGRUPADO';
    END IF;

    IF public.registrar_desembolso_asesor_agrupado(
        v_operacion_grupo,
        v_asesor,
        v_semestre,
        v_fecha,
        800,
        'GRUPO TEST',
        NULL,
        v_distribucion
    ) IS DISTINCT FROM v_grupo THEN
        RAISE EXCEPTION 'ERROR_IDEMPOTENCIA_GRUPO';
    END IF;

    SELECT count(*), sum(monto)
    INTO v_cantidad, v_total
    FROM public.desembolsos_asesores
    WHERE grupo_id = v_grupo;

    IF v_cantidad <> 2
        OR v_total IS DISTINCT FROM 800::numeric
    THEN
        RAISE EXCEPTION 'ERROR_DISTRIBUCION_GRUPO';
    END IF;

    RAISE NOTICE 'OK: Desembolso agrupado idempotente';

    -- =========================================
    -- I. VERIFICAR HISTORIAL Y SALDOS
    -- =========================================

    SELECT sum(monto_desembolsado)
    INTO v_desembolsado
    FROM public.pagos_asesores
    WHERE id = ANY(v_ids);

    IF v_desembolsado IS DISTINCT FROM 1800::numeric THEN
        RAISE EXCEPTION 'ERROR_TOTAL_DESEMBOLSADO';
    END IF;

    SELECT count(*)
    INTO v_cantidad
    FROM public.pagos_asesores_historial
    WHERE pago_asesor_id = ANY(v_ids)
      AND tipo_operacion = 'creacion';

    IF v_cantidad <> 2 THEN
        RAISE EXCEPTION 'ERROR_HISTORIAL_CREACION';
    END IF;

    SELECT count(*)
    INTO v_cantidad
    FROM public.desembolsos_asesores
    WHERE pago_asesor_id = ANY(v_ids);

    IF v_cantidad <> 3 THEN
        RAISE EXCEPTION 'ERROR_CANTIDAD_DESEMBOLSOS';
    END IF;

    RAISE NOTICE 'OK: Historial y saldos consistentes';

    -- =========================================
    -- J. PROTEGER OPERACIONES REGISTRADAS
    -- =========================================

    FOREACH v_grupo IN ARRAY ARRAY[
        v_operacion,
        v_operacion_pago,
        v_operacion_grupo
    ]
    LOOP
        v_estado :=
            public.cancelar_operacion_asesor_transaccional(
                v_grupo
            );

        IF v_estado IS DISTINCT FROM 'registrada' THEN
            RAISE EXCEPTION 'OPERACION_REGISTRADA_CANCELADA';
        END IF;
    END LOOP;

    RAISE NOTICE 'OK: Operaciones registradas protegidas';

    -- =========================================
    -- K. CANCELACION DEFINITIVA
    -- =========================================

    v_estado :=
        public.cancelar_operacion_asesor_transaccional(
            v_cancelada
        );

    IF v_estado IS DISTINCT FROM 'cancelada' THEN
        RAISE EXCEPTION 'ERROR_CANCELACION';
    END IF;

    IF public.cancelar_operacion_asesor_transaccional(
        v_cancelada
    ) IS DISTINCT FROM 'cancelada' THEN
        RAISE EXCEPTION 'ERROR_IDEMPOTENCIA_CANCELACION';
    END IF;

    SELECT count(*)
    INTO v_cantidad
    FROM public.operaciones_asesores_canceladas
    WHERE id = v_cancelada;

    IF v_cantidad <> 1 THEN
        RAISE EXCEPTION 'CANCELACION_DUPLICADA';
    END IF;

    RAISE NOTICE 'OK: Cancelacion idempotente';

    -- =========================================
    -- L. IMPEDIR REGISTRO CANCELADO
    -- =========================================

    BEGIN
        PERFORM public.crear_servicios_asesor_idempotente(
            v_cancelada,
            v_asesor,
            v_semestre,
            v_servicios
        );

        RAISE EXCEPTION 'PRUEBA_NO_RECHAZADA';
    EXCEPTION
        WHEN OTHERS THEN
            IF SQLERRM <> 'OPERACION_ASESOR_CANCELADA' THEN
                RAISE;
            END IF;
    END;

    RAISE NOTICE 'OK: Creacion cancelada rechazada';

    -- =========================================
    -- M. IMPEDIR DESEMBOLSO CANCELADO
    -- =========================================

    SELECT updated_at
    INTO v_version_1
    FROM public.pagos_asesores
    WHERE id = v_servicio_1;

    BEGIN
        PERFORM public.registrar_desembolso_asesor_transaccional(
            v_servicio_1,
            v_version_1,
            v_cancelada,
            v_fecha,
            100,
            NULL,
            NULL
        );

        RAISE EXCEPTION 'PRUEBA_NO_RECHAZADA';
    EXCEPTION
        WHEN OTHERS THEN
            IF SQLERRM <> 'OPERACION_ASESOR_CANCELADA' THEN
                RAISE;
            END IF;
    END;

    RAISE NOTICE 'OK: Desembolso cancelado rechazado';

    -- =========================================
    -- N. VERIFICACION ECONOMICA FINAL
    -- =========================================

    SELECT
        sum(monto_total),
        sum(monto_desembolsado),
        count(*)
    INTO
        v_total,
        v_desembolsado,
        v_cantidad
    FROM public.pagos_asesores
    WHERE asesor_id = v_asesor;

    IF v_cantidad <> 2
        OR v_total IS DISTINCT FROM 3500::numeric
        OR v_desembolsado IS DISTINCT FROM 1800::numeric
    THEN
        RAISE EXCEPTION 'ERROR_INTEGRIDAD_ECONOMICA_FINAL';
    END IF;

    RAISE NOTICE '====================================';
    RAISE NOTICE 'PRUEBAS PRINCIPALES CONFORMES';
    RAISE NOTICE 'Servicios: %', v_cantidad;
    RAISE NOTICE 'Reconocido: %', v_total;
    RAISE NOTICE 'Desembolsado: %', v_desembolsado;
    RAISE NOTICE 'Pendiente: %', v_total - v_desembolsado;
    RAISE NOTICE '====================================';

END;
$$;

-- Ejecutar las restricciones diferidas antes del
-- rollback para verificar la integridad del grupo.

SET CONSTRAINTS ALL IMMEDIATE;

RESET ROLE;

-- No conservar los registros generados.

ROLLBACK;

SELECT
    'PRUEBAS FINALIZADAS - SIN DATOS PERSISTENTES'
    AS resultado;