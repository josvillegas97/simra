BEGIN;

-- =============================================
-- 1. VERIFICAR ENTORNO SIMRA-TEST
-- =============================================

DO $$
BEGIN
    IF (
        SELECT count(*)
        FROM public.semestres
        WHERE codigo IN ('2090-1', '2090-2')
    ) <> 2 THEN
        RAISE EXCEPTION 'ENTORNO_SIMRA_TEST_NO_IDENTIFICADO';
    END IF;
END;
$$;

-- =============================================
-- 2. UTILIZAR EL ROL DEL SERVIDOR
-- =============================================

SET LOCAL ROLE service_role;

-- =============================================
-- 3. CARGAR DATOS DE PRUEBA
-- =============================================

DO $$
DECLARE
    v_semestre_1 uuid;
    v_semestre_2 uuid;

    v_escuela_1 uuid :=
        '5026a872-eb62-4ce2-b6ef-de010ab7b0a1';

    v_escuela_2 uuid :=
        '0f5bcd1a-391d-4145-a58c-eb844c55c992';

    v_escuela_3 uuid :=
        '0971de2f-0e5f-4a4d-a4bb-8bc46e4f3faf';

    v_escuela_4 uuid :=
        '35fde56e-b207-42cf-9804-72a8b7c29bb6';

    v_docente uuid;

    v_asesor_docente uuid;
    v_asesor_externo uuid;
    v_asesor_empresa uuid;

    v_servicios uuid[];

    v_servicio_1 uuid;
    v_servicio_2 uuid;
    v_servicio_3 uuid;
    v_servicio_4 uuid;
    v_servicio_5 uuid;
    v_servicio_6 uuid;
    v_servicio_7 uuid;

    v_version_1 timestamptz;
    v_version_2 timestamptz;

    v_fecha date :=
        (clock_timestamp() AT TIME ZONE 'America/Lima')::date;

    v_total numeric;
    v_desembolsado numeric;
    v_cantidad integer;

BEGIN

    -- =========================================
    -- A. BLOQUEAR OPERACIONES Y EVITAR DUPLICADOS
    -- =========================================

    IF EXISTS (
        SELECT 1 FROM public.asesores
    )
    OR EXISTS (
        SELECT 1 FROM public.pagos_asesores
    )
    OR EXISTS (
        SELECT 1 FROM public.desembolsos_asesores
    )
    OR EXISTS (
        SELECT 1 FROM public.operaciones_servicios_asesores
    )
    OR EXISTS (
        SELECT 1 FROM public.desembolsos_asesores_grupos
    ) THEN
        RAISE EXCEPTION 'YA_EXISTEN_DATOS_DE_ASESORES';
    END IF;

    -- =========================================
    -- B. OBTENER CATALOGOS EXISTENTES
    -- =========================================

    SELECT id
    INTO STRICT v_semestre_1
    FROM public.semestres
    WHERE codigo = '2090-1';

    SELECT id
    INTO STRICT v_semestre_2
    FROM public.semestres
    WHERE codigo = '2090-2';

    SELECT id
    INTO v_docente
    FROM public.docentes
    ORDER BY id
    LIMIT 1;

    IF v_docente IS NULL THEN
        RAISE EXCEPTION 'DOCENTE_TEST_NO_DISPONIBLE';
    END IF;

    IF (
        SELECT count(*)
        FROM public.escuelas
        WHERE id IN (
            v_escuela_1,
            v_escuela_2,
            v_escuela_3,
            v_escuela_4
        )
    ) <> 4 THEN
        RAISE EXCEPTION 'ESCUELAS_TEST_NO_DISPONIBLES';
    END IF;

    -- =========================================
    -- C. CREAR CATALOGO DE ASESORES
    -- =========================================

    v_asesor_docente :=
        public.crear_asesor_transaccional(
            'docente',
            v_docente,
            NULL,
            NULL,
            NULL
        );

    v_asesor_externo :=
        public.crear_asesor_transaccional(
            'persona_externa',
            NULL,
            'ASESOR EXTERNO',
            'TEST',
            NULL
        );

    v_asesor_empresa :=
        public.crear_asesor_transaccional(
            'empresa_externa',
            NULL,
            NULL,
            NULL,
            'CONSULTORA TEST SAC'
        );

    RAISE NOTICE 'OK: Tres asesores registrados';

    -- =========================================
    -- D. SERVICIOS DEL SEMESTRE 2090-1
    -- =========================================

    -- Docente: 4 cursos y 3 cursos.

    v_servicios :=
        public.crear_servicios_asesor_idempotente(
            gen_random_uuid(),
            v_asesor_docente,
            v_semestre_1,
            jsonb_build_array(
                jsonb_build_object(
                    'escuela_id', v_escuela_1,
                    'modalidad', 'curso',
                    'cantidad', 4,
                    'monto_unitario', 800,
                    'descripcion', 'Asesoria academica de materiales TEST',
                    'observacion', 'Registro de prueba'
                ),
                jsonb_build_object(
                    'escuela_id', v_escuela_2,
                    'modalidad', 'curso',
                    'cantidad', 3,
                    'monto_unitario', 800,
                    'descripcion', 'Revision de materiales TEST',
                    'observacion', 'Registro de prueba'
                )
            )
        );

    v_servicio_1 := v_servicios[1];
    v_servicio_2 := v_servicios[2];

    -- Persona externa: 5 cursos.

    v_servicios :=
        public.crear_servicios_asesor_idempotente(
            gen_random_uuid(),
            v_asesor_externo,
            v_semestre_1,
            jsonb_build_array(
                jsonb_build_object(
                    'escuela_id', v_escuela_3,
                    'modalidad', 'curso',
                    'cantidad', 5,
                    'monto_unitario', 800,
                    'descripcion', 'Asesoria externa especializada TEST',
                    'observacion', 'Registro de prueba'
                )
            )
        );

    v_servicio_3 := v_servicios[1];

    -- Empresa: 2 sesiones.

    v_servicios :=
        public.crear_servicios_asesor_idempotente(
            gen_random_uuid(),
            v_asesor_empresa,
            v_semestre_1,
            jsonb_build_array(
                jsonb_build_object(
                    'escuela_id', v_escuela_4,
                    'modalidad', 'sesion',
                    'cantidad', 2,
                    'monto_unitario', 150,
                    'descripcion', 'Sesiones de asesoramiento TEST',
                    'observacion', 'Registro de prueba'
                )
            )
        );

    v_servicio_4 := v_servicios[1];

    -- =========================================
    -- E. SERVICIOS DEL SEMESTRE 2090-2
    -- =========================================

    -- Docente: 2 cursos.

    v_servicios :=
        public.crear_servicios_asesor_idempotente(
            gen_random_uuid(),
            v_asesor_docente,
            v_semestre_2,
            jsonb_build_array(
                jsonb_build_object(
                    'escuela_id', v_escuela_1,
                    'modalidad', 'curso',
                    'cantidad', 2,
                    'monto_unitario', 800,
                    'descripcion', 'Asesoria academica segundo semestre TEST',
                    'observacion', 'Registro de prueba'
                )
            )
        );

    v_servicio_5 := v_servicios[1];

    -- Persona externa: 3 cursos.

    v_servicios :=
        public.crear_servicios_asesor_idempotente(
            gen_random_uuid(),
            v_asesor_externo,
            v_semestre_2,
            jsonb_build_array(
                jsonb_build_object(
                    'escuela_id', v_escuela_2,
                    'modalidad', 'curso',
                    'cantidad', 3,
                    'monto_unitario', 800,
                    'descripcion', 'Asesoria externa segundo semestre TEST',
                    'observacion', 'Registro de prueba'
                )
            )
        );

    v_servicio_6 := v_servicios[1];

    -- Empresa: 4 sesiones.

    v_servicios :=
        public.crear_servicios_asesor_idempotente(
            gen_random_uuid(),
            v_asesor_empresa,
            v_semestre_2,
            jsonb_build_array(
                jsonb_build_object(
                    'escuela_id', v_escuela_4,
                    'modalidad', 'sesion',
                    'cantidad', 4,
                    'monto_unitario', 150,
                    'descripcion', 'Sesiones especializadas TEST',
                    'observacion', 'Registro de prueba'
                )
            )
        );

    v_servicio_7 := v_servicios[1];

    RAISE NOTICE 'OK: Siete servicios registrados';

    -- =========================================
    -- F. ACTUALIZAR ESTADOS ADMINISTRATIVOS
    -- =========================================

    SELECT updated_at
    INTO v_version_1
    FROM public.pagos_asesores
    WHERE id = v_servicio_1;

    PERFORM public.actualizar_servicio_asesor_transaccional(
        v_servicio_1,
        v_version_1,
        'curso',
        4,
        800,
        'Asesoria academica de materiales TEST',
        'Registro de prueba',
        'Aprobado'
    );

    SELECT updated_at
    INTO v_version_1
    FROM public.pagos_asesores
    WHERE id = v_servicio_2;

    PERFORM public.actualizar_servicio_asesor_transaccional(
        v_servicio_2,
        v_version_1,
        'curso',
        3,
        800,
        'Revision de materiales TEST',
        'Registro de prueba',
        'En proceso'
    );

    SELECT updated_at
    INTO v_version_1
    FROM public.pagos_asesores
    WHERE id = v_servicio_4;

    PERFORM public.actualizar_servicio_asesor_transaccional(
        v_servicio_4,
        v_version_1,
        'sesion',
        2,
        150,
        'Sesiones de asesoramiento TEST',
        'Registro de prueba',
        'Aprobado'
    );

    SELECT updated_at
    INTO v_version_1
    FROM public.pagos_asesores
    WHERE id = v_servicio_5;

    PERFORM public.actualizar_servicio_asesor_transaccional(
        v_servicio_5,
        v_version_1,
        'curso',
        2,
        800,
        'Asesoria academica segundo semestre TEST',
        'Registro de prueba',
        'Aprobado'
    );

    -- =========================================
    -- G. DESEMBOLSO AGRUPADO DEL DOCENTE
    -- =========================================

    SELECT updated_at
    INTO v_version_1
    FROM public.pagos_asesores
    WHERE id = v_servicio_1;

    SELECT updated_at
    INTO v_version_2
    FROM public.pagos_asesores
    WHERE id = v_servicio_2;

    PERFORM public.registrar_desembolso_asesor_agrupado(
        gen_random_uuid(),
        v_asesor_docente,
        v_semestre_1,
        v_fecha,
        3000,
        'TEST-GRUPO-001',
        'Desembolso agrupado de prueba',
        jsonb_build_array(
            jsonb_build_object(
                'pago_asesor_id', v_servicio_1,
                'operacion_id', gen_random_uuid(),
                'updated_at_esperado', v_version_1,
                'monto', 2000
            ),
            jsonb_build_object(
                'pago_asesor_id', v_servicio_2,
                'operacion_id', gen_random_uuid(),
                'updated_at_esperado', v_version_2,
                'monto', 1000
            )
        )
    );

    -- =========================================
    -- H. DESEMBOLSOS INDIVIDUALES
    -- =========================================

    -- Persona externa: pago parcial de 1000.

    SELECT updated_at
    INTO v_version_1
    FROM public.pagos_asesores
    WHERE id = v_servicio_3;

    PERFORM public.registrar_desembolso_asesor_transaccional(
        v_servicio_3,
        v_version_1,
        gen_random_uuid(),
        v_fecha,
        1000,
        'TEST-PAGO-001',
        'Pago parcial TEST'
    );

    -- Empresa: pago completo de 300.

    SELECT updated_at
    INTO v_version_1
    FROM public.pagos_asesores
    WHERE id = v_servicio_4;

    PERFORM public.registrar_desembolso_asesor_transaccional(
        v_servicio_4,
        v_version_1,
        gen_random_uuid(),
        v_fecha,
        300,
        'TEST-PAGO-002',
        'Pago completo TEST'
    );

    -- Docente segundo semestre: pago completo.

    SELECT updated_at
    INTO v_version_1
    FROM public.pagos_asesores
    WHERE id = v_servicio_5;

    PERFORM public.registrar_desembolso_asesor_transaccional(
        v_servicio_5,
        v_version_1,
        gen_random_uuid(),
        v_fecha,
        1600,
        'TEST-PAGO-003',
        'Pago completo TEST'
    );

    -- Empresa segundo semestre: pago parcial.

    SELECT updated_at
    INTO v_version_1
    FROM public.pagos_asesores
    WHERE id = v_servicio_7;

    PERFORM public.registrar_desembolso_asesor_transaccional(
        v_servicio_7,
        v_version_1,
        gen_random_uuid(),
        v_fecha,
        200,
        'TEST-PAGO-004',
        'Pago parcial TEST'
    );

    -- El servicio 6 permanece sin desembolso.

    RAISE NOTICE 'OK: Desembolsos registrados';

    -- =========================================
    -- I. VERIFICAR RESULTADOS ANTES DEL COMMIT
    -- =========================================

    SELECT
        count(*),
        sum(monto_total),
        sum(monto_desembolsado)
    INTO
        v_cantidad,
        v_total,
        v_desembolsado
    FROM public.pagos_asesores;

    IF v_cantidad <> 7
        OR v_total IS DISTINCT FROM 14500::numeric
        OR v_desembolsado IS DISTINCT FROM 6100::numeric
    THEN
        RAISE EXCEPTION
            'DATOS_PRUEBA_ASESORES_INCONSISTENTES';
    END IF;

    IF (
        SELECT count(*)
        FROM public.asesores
    ) <> 3 THEN
        RAISE EXCEPTION 'CANTIDAD_ASESORES_INCORRECTA';
    END IF;

    IF (
        SELECT count(*)
        FROM public.desembolsos_asesores
    ) <> 6 THEN
        RAISE EXCEPTION 'CANTIDAD_DESEMBOLSOS_INCORRECTA';
    END IF;

    IF (
        SELECT count(*)
        FROM public.desembolsos_asesores_grupos
    ) <> 1 THEN
        RAISE EXCEPTION 'CANTIDAD_GRUPOS_INCORRECTA';
    END IF;

    RAISE NOTICE '====================================';
    RAISE NOTICE 'DATOS DE PRUEBA CONFORMES';
    RAISE NOTICE 'Asesores: 3';
    RAISE NOTICE 'Servicios: %', v_cantidad;
    RAISE NOTICE 'Reconocido: %', v_total;
    RAISE NOTICE 'Desembolsado: %', v_desembolsado;
    RAISE NOTICE 'Pendiente: %', v_total - v_desembolsado;
    RAISE NOTICE '====================================';

END;
$$;

-- =============================================
-- 4. VERIFICAR RESTRICCIONES DIFERIDAS
-- =============================================

SET CONSTRAINTS ALL IMMEDIATE;

RESET ROLE;

-- =============================================
-- 5. CONSERVAR DATOS DE PRUEBA
-- =============================================

COMMIT;

-- =============================================
-- 6. RESULTADO POR SEMESTRE
-- =============================================

SELECT
    s.codigo AS semestre,

    count(DISTINCT p.asesor_id) AS asesores,

    count(p.id) AS servicios,

    sum(
        CASE
            WHEN p.modalidad = 'curso'
            THEN p.cantidad
            ELSE 0
        END
    ) AS cursos,

    sum(
        CASE
            WHEN p.modalidad = 'sesion'
            THEN p.cantidad
            ELSE 0
        END
    ) AS sesiones,

    sum(p.monto_total) AS reconocido,

    sum(p.monto_desembolsado) AS desembolsado,

    sum(
        p.monto_total - p.monto_desembolsado
    ) AS pendiente

FROM public.pagos_asesores p

JOIN public.semestres s
    ON s.id = p.semestre_id

GROUP BY s.codigo

ORDER BY s.codigo;