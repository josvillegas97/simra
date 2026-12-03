BEGIN;

-- =============================================
-- REGULARIZACION ECONOMICA DE SIMRA-TEST
-- COMPONENTES DERIVADOS DE ASIGNACIONES
-- =============================================

DO $$
DECLARE
    v_curso record;
    v_resultado jsonb;

    v_total_cursos integer := 0;

    v_asignaciones_antes jsonb;
    v_trabajos_antes jsonb;
    v_componentes_protegidos_antes jsonb;

    v_total_componentes integer;
    v_total_eliminados integer := 0;
    v_total_insertados integer := 0;
    v_total_actualizados integer := 0;

    v_costo_total numeric;

BEGIN

    -- =============================================
    -- 1. ADQUIRIR BLOQUEO ECONOMICO CENTRAL
    -- =============================================

    PERFORM public.adquirir_bloqueo_economico();


    -- =============================================
    -- 2. PROTEGER ENTORNO DE PRUEBAS
    -- =============================================

    IF (
        SELECT COUNT(*)
        FROM public.semestres
    ) <> 2

    OR NOT EXISTS (
        SELECT 1
        FROM public.semestres
        WHERE codigo = '2090-1'
    )

    OR NOT EXISTS (
        SELECT 1
        FROM public.semestres
        WHERE codigo = '2090-2'
    )

    OR EXISTS (
        SELECT 1
        FROM public.cursos
        WHERE nombre NOT LIKE 'TEST - Curso %'
    )

    THEN

        RAISE EXCEPTION
            'Este script es exclusivo de SIMRA-TEST';

    END IF;


    -- =============================================
    -- 3. VALIDAR DATOS INICIALES
    -- =============================================

    IF (
        SELECT COUNT(*)
        FROM public.asignaciones
    ) <> 7

    OR (
        SELECT COUNT(*)
        FROM public.componentes_curso
    ) <> 22

    OR (
        SELECT COUNT(*)
        FROM public.trabajos_realizados
    ) <> 3

    OR (
        SELECT COUNT(*)
        FROM public.asignaciones
        WHERE cantidad_personalizada IS NOT NULL
    ) <> 2

    OR (
        SELECT SUM(cantidad * monto_unitario)
        FROM public.componentes_curso
    ) IS DISTINCT FROM 15240::numeric

    OR EXISTS (
        SELECT 1
        FROM public.remuneraciones
    )

    OR EXISTS (
        SELECT 1
        FROM public.desembolsos
    )

    THEN

        RAISE EXCEPTION
            'Los datos iniciales de SIMRA-TEST no coinciden';

    END IF;


    -- =============================================
    -- 4. CONSERVAR COPIA LOGICA DE ASIGNACIONES
    -- =============================================

    SELECT COALESCE(
        jsonb_agg(to_jsonb(a) ORDER BY a.id),
        '[]'::jsonb
    )

    INTO v_asignaciones_antes

    FROM public.asignaciones a;


    -- =============================================
    -- 5. CONSERVAR HISTORIAL DE TRABAJOS
    -- =============================================

    SELECT COALESCE(
        jsonb_agg(to_jsonb(tr) ORDER BY tr.id),
        '[]'::jsonb
    )

    INTO v_trabajos_antes

    FROM public.trabajos_realizados tr;


    -- =============================================
    -- 6. CONSERVAR COMPONENTES PROTEGIDOS
    -- =============================================

    SELECT COALESCE(
        jsonb_agg(to_jsonb(cc) ORDER BY cc.id),
        '[]'::jsonb
    )

    INTO v_componentes_protegidos_antes

    FROM public.componentes_curso cc

    WHERE EXISTS (
        SELECT 1
        FROM public.trabajos_realizados tr
        WHERE tr.componente_id = cc.id
    );


    -- =============================================
    -- 7. VERIFICAR COMPONENTES HISTORICOS
    -- =============================================

    IF EXISTS (

        SELECT 1

        FROM public.trabajos_realizados tr

        JOIN public.asignaciones a
            ON a.id = tr.asignacion_id

        JOIN public.componentes_curso cc
            ON cc.id = tr.componente_id

        JOIN public.tarifas t
            ON t.id = cc.tarifa_id

        WHERE cc.curso_semestre_id
            IS DISTINCT FROM a.curso_semestre_id

        OR t.responsabilidad_id
            IS DISTINCT FROM a.responsabilidad_id

        OR COALESCE(
            a.cantidad_personalizada,
            t.cantidad_referencia
        ) IS DISTINCT FROM cc.cantidad

    ) THEN

        RAISE EXCEPTION
            'Existen cantidades historicas inconsistentes';

    END IF;


    -- =============================================
    -- 8. SINCRONIZAR TODOS LOS CURSOS TEST
    -- =============================================

    FOR v_curso IN

        SELECT
            cs.id,
            c.nombre,
            s.codigo

        FROM public.cursos_semestre cs

        JOIN public.cursos c
            ON c.id = cs.curso_id

        JOIN public.semestres s
            ON s.id = cs.semestre_id

        ORDER BY s.codigo, c.nombre, cs.id

    LOOP

        v_resultado :=

            public.sincronizar_costos_desde_asignaciones(
                v_curso.id
            );


        v_total_cursos := v_total_cursos + 1;


        v_total_eliminados :=
            v_total_eliminados +

            COALESCE(
                (v_resultado ->>
                    'componentes_eliminados')::integer,
                0
            );


        v_total_insertados :=
            v_total_insertados +

            COALESCE(
                (v_resultado ->>
                    'componentes_insertados')::integer,
                0
            );


        v_total_actualizados :=
            v_total_actualizados +

            COALESCE(
                (v_resultado ->>
                    'componentes_actualizados')::integer,
                0
            );


        RAISE NOTICE
            'Curso: %, Semestre: %, Estado: %, Costo: %',

            v_curso.nombre,
            v_curso.codigo,
            v_resultado ->> 'estado',
            v_resultado ->> 'costo_total';

    END LOOP;


    -- =============================================
    -- 9. VERIFICAR ASIGNACIONES INTACTAS
    -- =============================================

    IF v_asignaciones_antes IS DISTINCT FROM (

        SELECT COALESCE(
            jsonb_agg(to_jsonb(a) ORDER BY a.id),
            '[]'::jsonb
        )

        FROM public.asignaciones a

    ) THEN

        RAISE EXCEPTION
            'Se modificaron las asignaciones existentes';

    END IF;


    -- =============================================
    -- 10. VERIFICAR TRABAJOS INTACTOS
    -- =============================================

    IF v_trabajos_antes IS DISTINCT FROM (

        SELECT COALESCE(
            jsonb_agg(to_jsonb(tr) ORDER BY tr.id),
            '[]'::jsonb
        )

        FROM public.trabajos_realizados tr

    ) THEN

        RAISE EXCEPTION
            'Se modifico el historial de trabajos';

    END IF;


    -- =============================================
    -- 11. VERIFICAR COMPONENTES PROTEGIDOS
    -- =============================================

    IF v_componentes_protegidos_antes
        IS DISTINCT FROM (

        SELECT COALESCE(
            jsonb_agg(to_jsonb(cc) ORDER BY cc.id),
            '[]'::jsonb
        )

        FROM public.componentes_curso cc

        WHERE EXISTS (
            SELECT 1
            FROM public.trabajos_realizados tr
            WHERE tr.componente_id = cc.id
        )

    ) THEN

        RAISE EXCEPTION
            'Se modificaron componentes protegidos';

    END IF;


    -- =============================================
    -- 12. VERIFICAR COMPONENTES SIN ASIGNACION
    -- =============================================

    IF EXISTS (

        SELECT 1

        FROM public.componentes_curso cc

        JOIN public.tarifas t
            ON t.id = cc.tarifa_id

        LEFT JOIN public.asignaciones a
            ON a.curso_semestre_id =
                cc.curso_semestre_id

            AND a.responsabilidad_id =
                t.responsabilidad_id

        WHERE a.id IS NULL

    ) THEN

        RAISE EXCEPTION
            'Existen componentes sin asignacion';

    END IF;


    -- =============================================
    -- 13. VERIFICAR ASIGNACIONES SIN COMPONENTE
    -- =============================================

    IF EXISTS (

        SELECT 1

        FROM public.asignaciones a

        JOIN public.cursos_semestre cs
            ON cs.id = a.curso_semestre_id

        JOIN public.cursos c
            ON c.id = cs.curso_id

        JOIN public.semestres s
            ON s.id = cs.semestre_id

        LEFT JOIN public.tarifas t
            ON t.tarifario_id = s.tarifario_id

            AND t.responsabilidad_id =
                a.responsabilidad_id

            AND t.tramo =
                public.obtener_tramo_creditos(c.creditos)

        LEFT JOIN public.componentes_curso cc
            ON cc.curso_semestre_id =
                a.curso_semestre_id

            AND cc.tarifa_id = t.id

        WHERE cc.id IS NULL

        OR cc.cantidad IS DISTINCT FROM
            COALESCE(
                a.cantidad_personalizada,
                t.cantidad_referencia
            )

        OR cc.monto_unitario
            IS DISTINCT FROM t.monto_unitario

    ) THEN

        RAISE EXCEPTION
            'Existen asignaciones sin valorizacion correcta';

    END IF;


    -- =============================================
    -- 14. VALIDAR RESULTADOS ECONOMICOS
    -- =============================================

    SELECT
        COUNT(*)::integer,
        COALESCE(SUM(cantidad * monto_unitario), 0)

    INTO
        v_total_componentes,
        v_costo_total

    FROM public.componentes_curso;


    IF v_total_cursos <> 12

    OR v_total_componentes <> 7

    OR v_total_eliminados <> 15

    OR v_total_insertados <> 0

    OR v_total_actualizados <> 0

    OR v_costo_total IS DISTINCT FROM 3480::numeric

    THEN

        RAISE EXCEPTION
            'Los resultados de regularizacion no coinciden';

    END IF;


    -- =============================================
    -- 15. RESULTADOS FINALES
    -- =============================================

    RAISE NOTICE
        'REGULARIZACION COMPLETADA';

    RAISE NOTICE
        'Cursos procesados: %',
        v_total_cursos;

    RAISE NOTICE
        'Componentes eliminados: %',
        v_total_eliminados;

    RAISE NOTICE
        'Componentes insertados: %',
        v_total_insertados;

    RAISE NOTICE
        'Componentes actualizados: %',
        v_total_actualizados;

    RAISE NOTICE
        'Componentes finales: %',
        v_total_componentes;

    RAISE NOTICE
        'Costo economico final: S/ %',
        v_costo_total;

    RAISE NOTICE
        'Asignaciones e historial conservados integramente';

END;
$$;

COMMIT;