
-- =====================================================
-- SIMRA - DIAGNOSTICO FINAL ECONOMICO
-- ETAPA 16.5.8.3.D.1
-- CONSULTAS EXCLUSIVAMENTE DE LECTURA
-- =====================================================

BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;

-- =====================================================
-- 1. RESUMEN GENERAL DE REGISTROS
-- =====================================================

SELECT '01 - Semestres' AS entidad, COUNT(*) AS total
FROM public.semestres

UNION ALL

SELECT '02 - Facultades', COUNT(*)
FROM public.facultades

UNION ALL

SELECT '03 - Escuelas', COUNT(*)
FROM public.escuelas

UNION ALL

SELECT '04 - Docentes', COUNT(*)
FROM public.docentes

UNION ALL

SELECT '05 - Tipos de contrato', COUNT(*)
FROM public.tipos_contrato

UNION ALL

SELECT '06 - Contratos docentes', COUNT(*)
FROM public.docentes_contratos

UNION ALL

SELECT '07 - Cursos', COUNT(*)
FROM public.cursos

UNION ALL

SELECT '08 - Cursos por semestre', COUNT(*)
FROM public.cursos_semestre

UNION ALL

SELECT '09 - Asignaciones', COUNT(*)
FROM public.asignaciones

UNION ALL

SELECT '10 - Tarifarios', COUNT(*)
FROM public.tarifarios

UNION ALL

SELECT '11 - Tarifas', COUNT(*)
FROM public.tarifas

UNION ALL

SELECT '12 - Tarifarios protegidos', COUNT(*)
FROM public.tarifarios
WHERE bloqueado_at IS NOT NULL

UNION ALL

SELECT '13 - Componentes economicos', COUNT(*)
FROM public.componentes_curso

UNION ALL

SELECT '14 - Componentes protegidos',
    COUNT(DISTINCT componente_id)
FROM public.trabajos_realizados

UNION ALL

SELECT '15 - Trabajos realizados', COUNT(*)
FROM public.trabajos_realizados

UNION ALL

SELECT '16 - Remuneraciones', COUNT(*)
FROM public.remuneraciones

UNION ALL

SELECT '17 - Desembolsos', COUNT(*)
FROM public.desembolsos

ORDER BY entidad;


-- =====================================================
-- 2. RESUMEN ECONOMICO POR SEMESTRE
-- =====================================================

SELECT
    s.codigo AS semestre,

    t.nombre AS tarifario,

    CASE
        WHEN t.id IS NULL
            THEN 'Sin tarifario'
        WHEN t.bloqueado_at IS NOT NULL
            THEN 'Protegido'
        ELSE 'Sin proteccion'
    END AS estado_tarifario,

    COUNT(DISTINCT cs.id)
        AS total_cursos,

    COUNT(DISTINCT cs.id) FILTER (
        WHERE cc.id IS NOT NULL
    ) AS cursos_configurados,

    COUNT(DISTINCT cs.id) -
    COUNT(DISTINCT cs.id) FILTER (
        WHERE cc.id IS NOT NULL
    ) AS cursos_sin_configurar,

    COUNT(cc.id)
        AS total_componentes,

    COUNT(cc.id) FILTER (
        WHERE EXISTS (
            SELECT 1
            FROM public.trabajos_realizados tr
            WHERE tr.componente_id = cc.id
        )
    ) AS componentes_protegidos,

    COALESCE(
        SUM(cc.cantidad * cc.monto_unitario),
        0
    ) AS costo_real

FROM public.semestres s

LEFT JOIN public.tarifarios t
    ON t.id = s.tarifario_id

LEFT JOIN public.cursos_semestre cs
    ON cs.semestre_id = s.id

LEFT JOIN public.componentes_curso cc
    ON cc.curso_semestre_id = cs.id

GROUP BY
    s.id,
    s.codigo,
    t.id,
    t.nombre,
    t.bloqueado_at

ORDER BY s.codigo;


-- =====================================================
-- 3. INTEGRIDAD DE COMPONENTES ECONOMICOS
-- =====================================================

SELECT
    '01 - Componentes sin tarifario de semestre'
        AS verificacion,
    COUNT(*) AS inconsistencias

FROM public.componentes_curso cc

INNER JOIN public.cursos_semestre cs
    ON cs.id = cc.curso_semestre_id

INNER JOIN public.semestres s
    ON s.id = cs.semestre_id

WHERE s.tarifario_id IS NULL

UNION ALL

SELECT
    '02 - Componentes con tarifario incompatible',
    COUNT(*)

FROM public.componentes_curso cc

INNER JOIN public.tarifas ta
    ON ta.id = cc.tarifa_id

INNER JOIN public.cursos_semestre cs
    ON cs.id = cc.curso_semestre_id

INNER JOIN public.semestres s
    ON s.id = cs.semestre_id

WHERE ta.tarifario_id
    IS DISTINCT FROM s.tarifario_id

UNION ALL

SELECT
    '03 - Componentes con precio incompatible',
    COUNT(*)

FROM public.componentes_curso cc

INNER JOIN public.tarifas ta
    ON ta.id = cc.tarifa_id

WHERE cc.monto_unitario
    IS DISTINCT FROM ta.monto_unitario

UNION ALL

SELECT
    '04 - Componentes con cantidad invalida',
    COUNT(*)

FROM public.componentes_curso

WHERE cantidad <= 0
   OR cantidad <> TRUNC(cantidad)
   OR cantidad > 99999999

UNION ALL

SELECT
    '05 - Componentes con responsabilidad duplicada',
    COUNT(*)

FROM (

    SELECT
        cc.curso_semestre_id,
        ta.responsabilidad_id

    FROM public.componentes_curso cc

    INNER JOIN public.tarifas ta
        ON ta.id = cc.tarifa_id

    GROUP BY
        cc.curso_semestre_id,
        ta.responsabilidad_id

    HAVING COUNT(*) > 1

) duplicados

UNION ALL

SELECT
    '06 - Componentes con tarifario no protegido',
    COUNT(*)

FROM public.componentes_curso cc

INNER JOIN public.tarifas ta
    ON ta.id = cc.tarifa_id

INNER JOIN public.tarifarios t
    ON t.id = ta.tarifario_id

WHERE t.bloqueado_at IS NULL

UNION ALL

SELECT
    '07 - Componentes con tramo incompatible',
    COUNT(*)

FROM public.componentes_curso cc

INNER JOIN public.tarifas ta
    ON ta.id = cc.tarifa_id

INNER JOIN public.cursos_semestre cs
    ON cs.id = cc.curso_semestre_id

INNER JOIN public.cursos c
    ON c.id = cs.curso_id

WHERE ta.tramo IS DISTINCT FROM
    CASE
        WHEN c.creditos > 0
         AND c.creditos <= 2
            THEN 'hasta_2'
        WHEN c.creditos >= 3
         AND c.creditos <= 5
            THEN '3_a_5'
        WHEN c.creditos >= 6
         AND c.creditos <= 9999.99
            THEN '6_o_mas'
        ELSE NULL
    END

UNION ALL

SELECT
    '08 - Componentes con responsabilidad no economica',
    COUNT(*)

FROM public.componentes_curso cc

INNER JOIN public.tarifas ta
    ON ta.id = cc.tarifa_id

INNER JOIN public.responsabilidades r
    ON r.id = ta.responsabilidad_id

WHERE r.principal IS DISTINCT FROM
    'Elaboracion de materiales academicos'

UNION ALL

SELECT
    '09 - Trabajos con asignacion incompatible',
    COUNT(*)

FROM public.trabajos_realizados tr

INNER JOIN public.asignaciones a
    ON a.id = tr.asignacion_id

INNER JOIN public.componentes_curso cc
    ON cc.id = tr.componente_id

INNER JOIN public.tarifas ta
    ON ta.id = cc.tarifa_id

WHERE a.curso_semestre_id
    IS DISTINCT FROM cc.curso_semestre_id

   OR a.responsabilidad_id
    IS DISTINCT FROM ta.responsabilidad_id

UNION ALL

SELECT
    '10 - Trabajos con cantidades u horas invalidas',
    COUNT(*)

FROM public.trabajos_realizados

WHERE cantidad <= 0
   OR horas < 0

ORDER BY verificacion;


-- =====================================================
-- 4. VERIFICAR INTEGRIDAD DE LOS TARIFARIOS
-- =====================================================

WITH materiales AS (

    SELECT id

    FROM public.responsabilidades

    WHERE principal =
        'Elaboracion de materiales academicos'

),

tramos AS (

    SELECT *
    FROM (
        VALUES
            ('hasta_2'),
            ('3_a_5'),
            ('6_o_mas')
    ) AS valores(tramo)

)

SELECT
    t.nombre AS tarifario,

    (
        SELECT COUNT(*)
        FROM materiales
    ) AS materiales_requeridos,

    (
        SELECT COUNT(*)
        FROM materiales
        CROSS JOIN tramos
    ) AS tarifas_requeridas,

    (
        SELECT COUNT(*)
        FROM public.tarifas ta
        WHERE ta.tarifario_id = t.id
    ) AS tarifas_registradas,

    (
        SELECT COUNT(*)

        FROM materiales m

        CROSS JOIN tramos tr

        WHERE NOT EXISTS (

            SELECT 1
            FROM public.tarifas ta

            WHERE ta.tarifario_id = t.id
              AND ta.responsabilidad_id = m.id
              AND ta.tramo = tr.tramo

        )

    ) AS tarifas_faltantes,

    CASE
        WHEN t.bloqueado_at IS NULL
            THEN 'Sin proteccion'
        ELSE 'Protegido'
    END AS estado

FROM public.tarifarios t

ORDER BY t.nombre;


-- =====================================================
-- 5. VERIFICAR SEPARACION DE ENTORNOS
-- =====================================================

SELECT
    (
        SELECT COUNT(*)
        FROM public.semestres
        WHERE codigo IN ('2090-1', '2090-2')
    ) AS semestres_test,

    (
        SELECT COUNT(*)
        FROM public.cursos
        WHERE nombre LIKE 'TEST - Curso %'
    ) AS cursos_test,

    (
        SELECT COUNT(*)
        FROM public.docentes
        WHERE nombres LIKE 'Docente TEST %'
          AND apellidos = 'Ficticio'
    ) AS docentes_test,

    (
        SELECT COUNT(*)
        FROM public.facultades
        WHERE nombre LIKE 'TEST - Facultad %'
    ) AS facultades_test,

    (
        SELECT COUNT(*)
        FROM public.escuelas
        WHERE nombre LIKE 'TEST - Escuela %'
    ) AS escuelas_test,

    (
        SELECT COUNT(*)
        FROM public.trabajos_realizados
        WHERE observacion LIKE 'SIMRA-TEST%'
    ) AS trabajos_test;


-- =====================================================
-- 6. VERIFICAR PERMISOS DE FUNCIONES ECONOMICAS
-- =====================================================

SELECT
    p.proname AS funcion,

    CASE
        WHEN p.prosecdef
            THEN 'SECURITY DEFINER'
        ELSE 'SECURITY INVOKER'
    END AS modalidad,

    has_function_privilege(
        'anon',
        p.oid,
        'EXECUTE'
    ) AS anon_execute,

    has_function_privilege(
        'authenticated',
        p.oid,
        'EXECUTE'
    ) AS authenticated_execute,

    has_function_privilege(
        'service_role',
        p.oid,
        'EXECUTE'
    ) AS service_role_execute

FROM pg_catalog.pg_proc p

INNER JOIN pg_catalog.pg_namespace n
    ON n.oid = p.pronamespace

WHERE n.nspname = 'public'

AND p.proname IN (

    'crear_tarifario_transaccional',

    'guardar_tarifas_transaccional',

    'guardar_costos_curso_transaccional',

    'configurar_costos_cursos_masivo'

)

ORDER BY p.proname;


-- =====================================================
-- 7. VERIFICAR PROTECCION RLS
-- =====================================================

SELECT
    c.relname AS tabla,
    c.relrowsecurity AS rls_habilitado,
    c.relforcerowsecurity AS rls_forzado

FROM pg_catalog.pg_class c

INNER JOIN pg_catalog.pg_namespace n
    ON n.oid = c.relnamespace

WHERE n.nspname = 'public'

AND c.relkind IN ('r', 'p')

ORDER BY c.relname;


-- =====================================================
-- FIN DEL DIAGNOSTICO
-- =====================================================

ROLLBACK;
