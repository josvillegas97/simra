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
        RAISE EXCEPTION
            'ENTORNO_SIMRA_TEST_NO_IDENTIFICADO';
    END IF;
END;
$$;

SET LOCAL ROLE service_role;

-- =============================================
-- 2. REGISTRAR MONTOS DE PRUEBA
-- =============================================

DO $$
DECLARE
    v_semestre_1 uuid;
    v_semestre_2 uuid;

    v_extras_1 uuid;
    v_extras_2 uuid;

    v_externos_1 uuid;
    v_externos_2 uuid;

    v_version timestamptz;

    v_total numeric;
    v_cantidad integer;

BEGIN

    PERFORM public.adquirir_bloqueo_economico();

    -- Evitar duplicar datos existentes.

    IF EXISTS (
        SELECT 1
        FROM public.montos_equipos_diseno
    )
    OR EXISTS (
        SELECT 1
        FROM public.montos_equipos_diseno_historial
    ) THEN
        RAISE EXCEPTION
            'YA_EXISTEN_MONTOS_EQUIPOS_DISENO';
    END IF;

    -- Obtener semestres TEST.

    SELECT id
    INTO STRICT v_semestre_1
    FROM public.semestres
    WHERE codigo = '2090-1';

    SELECT id
    INTO STRICT v_semestre_2
    FROM public.semestres
    WHERE codigo = '2090-2';

    -- =========================================
    -- SEMESTRE 2090-1
    -- =========================================

    v_extras_1 :=
        public.crear_monto_equipo_diseno_transaccional(
            v_semestre_1,
            'equipo_extras',
            800.00,
            'Asignacion inicial equipo extras TEST'
        );

    v_externos_1 :=
        public.crear_monto_equipo_diseno_transaccional(
            v_semestre_1,
            'disenadores_externos',
            400.00,
            'Asignacion inicial disenadores externos TEST'
        );

    -- Ajustar equipo extras de 800 a 1000.

    SELECT updated_at
    INTO STRICT v_version
    FROM public.montos_equipos_diseno
    WHERE id = v_extras_1;

    PERFORM
        public.actualizar_monto_equipo_diseno_transaccional(
            v_extras_1,
            v_version,
            1000.00,
            'Ampliacion de monto asignado TEST'
        );

    -- =========================================
    -- SEMESTRE 2090-2
    -- =========================================

    v_extras_2 :=
        public.crear_monto_equipo_diseno_transaccional(
            v_semestre_2,
            'equipo_extras',
            2000.00,
            'Asignacion inicial equipo extras TEST'
        );

    v_externos_2 :=
        public.crear_monto_equipo_diseno_transaccional(
            v_semestre_2,
            'disenadores_externos',
            750.00,
            'Asignacion inicial disenadores externos TEST'
        );

    -- Ajustar disenadores externos de 750 a 600.

    SELECT updated_at
    INTO STRICT v_version
    FROM public.montos_equipos_diseno
    WHERE id = v_externos_2;

    PERFORM
        public.actualizar_monto_equipo_diseno_transaccional(
            v_externos_2,
            v_version,
            600.00,
            'Reasignacion de monto destinado TEST'
        );

    -- =========================================
    -- 3. VALIDAR RESULTADOS
    -- =========================================

    SELECT
        count(*),
        sum(monto_asignado)
    INTO
        v_cantidad,
        v_total
    FROM public.montos_equipos_diseno;

    IF v_cantidad <> 4
        OR v_total IS DISTINCT FROM 4000::numeric
    THEN
        RAISE EXCEPTION
            'MONTOS_EQUIPOS_DISENO_INCONSISTENTES';
    END IF;

    IF (
        SELECT count(*)
        FROM public.montos_equipos_diseno_historial
    ) <> 6 THEN
        RAISE EXCEPTION
            'HISTORIAL_EQUIPOS_DISENO_INCONSISTENTE';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.montos_equipos_diseno m
        WHERE m.monto_asignado IS DISTINCT FROM (
            SELECT h.monto_nuevo
            FROM public.montos_equipos_diseno_historial h
            WHERE h.monto_equipo_id = m.id
            ORDER BY h.created_at DESC, h.id DESC
            LIMIT 1
        )
    ) THEN
        RAISE EXCEPTION
            'MONTO_VIGENTE_NO_COINCIDE_HISTORIAL';
    END IF;

    RAISE NOTICE '====================================';
    RAISE NOTICE 'DATOS DE PRUEBA CONFORMES';
    RAISE NOTICE 'Registros economicos: %', v_cantidad;
    RAISE NOTICE 'Monto total asignado: %', v_total;
    RAISE NOTICE 'Registros de historial: 6';
    RAISE NOTICE '====================================';

END;
$$;

SET CONSTRAINTS ALL IMMEDIATE;

RESET ROLE;

COMMIT;

-- =============================================
-- 4. RESULTADO POR SEMESTRE
-- =============================================

SELECT
    s.codigo AS semestre,

    count(m.id) AS registros,

    sum(m.monto_asignado) FILTER (
        WHERE m.concepto = 'equipo_extras'
    ) AS equipo_extras,

    sum(m.monto_asignado) FILTER (
        WHERE m.concepto = 'disenadores_externos'
    ) AS disenadores_externos,

    sum(m.monto_asignado) AS total_asignado,

    (
        SELECT count(*)
        FROM public.montos_equipos_diseno_historial h
        JOIN public.montos_equipos_diseno e
            ON e.id = h.monto_equipo_id
        WHERE e.semestre_id = s.id
    ) AS registros_historial

FROM public.semestres s

JOIN public.montos_equipos_diseno m
    ON m.semestre_id = s.id

WHERE s.codigo IN ('2090-1', '2090-2')

GROUP BY s.id, s.codigo

ORDER BY s.codigo;