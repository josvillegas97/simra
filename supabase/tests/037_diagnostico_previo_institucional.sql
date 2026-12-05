SELECT jsonb_pretty(
    jsonb_build_object(

        'registros_actuales',

        jsonb_build_object(

            'semestres',
                (SELECT COUNT(*) FROM public.semestres),

            'docentes',
                (SELECT COUNT(*) FROM public.docentes),

            'cursos',
                (SELECT COUNT(*) FROM public.cursos),

            'cursos_semestre',
                (SELECT COUNT(*) FROM public.cursos_semestre),

            'asignaciones',
                (SELECT COUNT(*) FROM public.asignaciones),

            'tarifarios',
                (SELECT COUNT(*) FROM public.tarifarios),

            'tarifas',
                (SELECT COUNT(*) FROM public.tarifas),

            'componentes_curso',
                (SELECT COUNT(*) FROM public.componentes_curso),

            'trabajos_realizados',
                (SELECT COUNT(*) FROM public.trabajos_realizados),

            'remuneraciones',
                (SELECT COUNT(*) FROM public.remuneraciones),

            'desembolsos',
                (SELECT COUNT(*) FROM public.desembolsos)

        ),

        'costo_economico_total', (

            SELECT COALESCE(
                SUM(cantidad * monto_unitario),
                0
            )

            FROM public.componentes_curso

        ),

        'costos_por_semestre', (

            SELECT jsonb_agg(to_jsonb(datos))

            FROM (

                SELECT

                    s.codigo AS semestre,

                    COUNT(DISTINCT cs.id)
                        AS total_cursos,

                    COUNT(
                        DISTINCT CASE
                            WHEN cc.id IS NOT NULL
                            THEN cs.id
                        END
                    ) AS cursos_valorizados,

                    COUNT(cc.id)
                        AS componentes,

                    COALESCE(
                        SUM(
                            cc.cantidad *
                            cc.monto_unitario
                        ),
                        0
                    ) AS costo_total

                FROM public.semestres s

                LEFT JOIN public.cursos_semestre cs
                    ON cs.semestre_id = s.id

                LEFT JOIN public.componentes_curso cc
                    ON cc.curso_semestre_id = cs.id

                GROUP BY s.id, s.codigo

                ORDER BY s.codigo

            ) datos

        ),

        'trabajos_con_cantidad_fraccionaria', (

            SELECT COUNT(*)

            FROM public.trabajos_realizados

            WHERE cantidad <> trunc(cantidad)

        ),

        'trabajos_con_exceso_de_cantidad', (

            SELECT COUNT(*)

            FROM (

                SELECT

                    cc.id

                FROM public.componentes_curso cc

                INNER JOIN public.trabajos_realizados tr

                    ON tr.componente_id = cc.id

                GROUP BY cc.id, cc.cantidad

                HAVING SUM(tr.cantidad) > cc.cantidad

            ) inconsistencias

        ),

        'trabajos_con_componentes_incompatibles', (

            SELECT COUNT(*)

            FROM public.trabajos_realizados tr

            INNER JOIN public.asignaciones a

                ON a.id = tr.asignacion_id

            INNER JOIN public.componentes_curso cc

                ON cc.id = tr.componente_id

            INNER JOIN public.tarifas t

                ON t.id = cc.tarifa_id

            WHERE

                a.curso_semestre_id <>
                    cc.curso_semestre_id

                OR a.responsabilidad_id <>
                    t.responsabilidad_id

        ),

        'estructura_remuneraciones', (

            SELECT jsonb_agg(
                column_name ORDER BY ordinal_position
            )

            FROM information_schema.columns

            WHERE table_schema = 'public'

            AND table_name = 'remuneraciones'

        ),

        'historial_remuneraciones_existe', (

            SELECT to_regclass(
                'public.remuneraciones_historial'
            ) IS NOT NULL

        ),

        'funciones_economicas', (

            SELECT jsonb_agg(

                jsonb_build_object(

                    'funcion', p.proname,

                    'security_definer', p.prosecdef,

                    'argumentos',
                        pg_get_function_identity_arguments(p.oid)

                )

                ORDER BY p.proname

            )

            FROM pg_proc p

            INNER JOIN pg_namespace n

                ON n.oid = p.pronamespace

            WHERE n.nspname = 'public'

            AND p.proname IN (

                'adquirir_bloqueo_economico',

                'bloquear_componente_por_trabajo',

                'proteger_trabajo_realizado',

                'validar_cantidad_trabajo_realizado',

                'validar_calculo_remuneracion',

                'crear_remuneracion_transaccional',

                'actualizar_remuneracion_transaccional',

                'actualizar_estado_remuneracion_transaccional',

                'registrar_desembolso_transaccional',

                'validar_desembolso'

            )

        ),

        'permisos_economicos', (

            SELECT jsonb_agg(to_jsonb(permisos))

            FROM (

                SELECT

                    table_name,

                    grantee,

                    privilege_type

                FROM information_schema.role_table_grants

                WHERE table_schema = 'public'

                AND table_name IN (

                    'componentes_curso',

                    'trabajos_realizados',

                    'remuneraciones',

                    'desembolsos'

                )

                AND grantee IN (

                    'service_role',

                    'anon',

                    'authenticated',

                    'PUBLIC'

                )

                ORDER BY

                    table_name,

                    grantee,

                    privilege_type

            ) permisos

        )

    )
) AS diagnostico_previo_institucional;