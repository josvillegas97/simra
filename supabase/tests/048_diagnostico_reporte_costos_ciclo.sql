-- =============================================
-- SIMRA
-- DIAGNOSTICO REPORTE DE COSTOS POR CICLO
-- =============================================

SELECT jsonb_build_object(

    -- ESTRUCTURA DE TABLAS

    'columnas', (
        SELECT jsonb_agg(
            jsonb_build_object(
                'tabla', table_name,
                'columna', column_name,
                'tipo', data_type,
                'nullable', is_nullable,
                'default', column_default
            )
            ORDER BY table_name, ordinal_position
        )
        FROM information_schema.columns
        WHERE table_schema = 'public'
        AND table_name IN (
            'semestres',
            'facultades',
            'escuelas',
            'cursos',
            'cursos_semestre',
            'componentes_curso',
            'asignaciones',
            'trabajos_realizados',
            'remuneraciones',
            'desembolsos',
            'asesores',
            'pagos_asesores',
            'montos_equipos_diseno',
            'presupuestos'
        )
    ),

    -- RELACIONES ENTRE TABLAS

    'relaciones', (
        SELECT jsonb_agg(
            jsonb_build_object(
                'tabla', t.relname,
                'restriccion', c.conname,
                'definicion',
                    pg_get_constraintdef(c.oid)
            )
            ORDER BY t.relname, c.conname
        )
        FROM pg_constraint c
        JOIN pg_class t
            ON t.oid = c.conrelid
        JOIN pg_namespace n
            ON n.oid = t.relnamespace
        WHERE n.nspname = 'public'
        AND c.contype IN ('f', 'u', 'p')
        AND t.relname IN (
            'semestres',
            'facultades',
            'escuelas',
            'cursos',
            'cursos_semestre',
            'componentes_curso',
            'asignaciones',
            'trabajos_realizados',
            'remuneraciones',
            'desembolsos',
            'asesores',
            'pagos_asesores',
            'montos_equipos_diseno',
            'presupuestos'
        )
    ),

    -- SEMESTRES DISPONIBLES

    'semestres', (
        SELECT jsonb_agg(
            to_jsonb(s)
            ORDER BY s.codigo
        )
        FROM public.semestres s
    ),

    -- CANTIDAD DE REGISTROS

    'registros', jsonb_build_object(

        'facultades', (
            SELECT count(*)
            FROM public.facultades
        ),

        'escuelas', (
            SELECT count(*)
            FROM public.escuelas
        ),

        'cursos', (
            SELECT count(*)
            FROM public.cursos
        ),

        'cursos_semestre', (
            SELECT count(*)
            FROM public.cursos_semestre
        ),

        'componentes_curso', (
            SELECT count(*)
            FROM public.componentes_curso
        ),

        'asignaciones', (
            SELECT count(*)
            FROM public.asignaciones
        ),

        'trabajos_realizados', (
            SELECT count(*)
            FROM public.trabajos_realizados
        ),

        'remuneraciones', (
            SELECT count(*)
            FROM public.remuneraciones
        ),

        'desembolsos', (
            SELECT count(*)
            FROM public.desembolsos
        ),

        'pagos_asesores', (
            SELECT count(*)
            FROM public.pagos_asesores
        ),

        'montos_equipos_diseno', (
            SELECT count(*)
            FROM public.montos_equipos_diseno
        ),

        'presupuestos', (
            SELECT count(*)
            FROM public.presupuestos
        )
    ),

    -- MONTOS DE DISENO POR SEMESTRE

    'montos_diseno', (
        SELECT jsonb_agg(
            jsonb_build_object(
                'semestre', s.codigo,
                'concepto', m.concepto,
                'monto_asignado', m.monto_asignado
            )
            ORDER BY s.codigo, m.concepto
        )
        FROM public.montos_equipos_diseno m
        JOIN public.semestres s
            ON s.id = m.semestre_id
    ),

    -- ASESORIAS POR SEMESTRE

    'asesorias', (
        SELECT jsonb_agg(to_jsonb(a))
        FROM (
            SELECT
                s.codigo AS semestre,
                count(p.id) AS servicios,
                sum(p.monto_total) AS reconocido,
                sum(p.monto_desembolsado)
                    AS desembolsado
            FROM public.pagos_asesores p
            JOIN public.semestres s
                ON s.id = p.semestre_id
            GROUP BY s.codigo
            ORDER BY s.codigo
        ) a
    )

) AS diagnostico_reporte_costos_ciclo;