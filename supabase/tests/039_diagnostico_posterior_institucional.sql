SELECT jsonb_pretty(

    jsonb_build_object(

        -- =====================================
        -- REGISTROS INSTITUCIONALES
        -- =====================================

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
                (SELECT COUNT(*) FROM public.desembolsos),

            'historial_remuneraciones',
                (SELECT COUNT(*) FROM public.remuneraciones_historial)

        ),


        -- =====================================
        -- COSTOS INSTITUCIONALES
        -- =====================================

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
                        SUM(cc.cantidad * cc.monto_unitario),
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


        -- =====================================
        -- MIGRACIONES 035 A 040
        -- =====================================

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

                'bloquear_componente_por_trabajo',

                'proteger_trabajo_realizado',

                'validar_cantidad_trabajo_realizado',

                'validar_calculo_remuneracion',

                'registrar_historial_remuneracion',

                'proteger_historial_remuneracion',

                'crear_remuneracion_transaccional',

                'actualizar_remuneracion_transaccional',

                'actualizar_estado_remuneracion_transaccional',

                'registrar_desembolso_transaccional',

                'validar_desembolso',

                'actualizar_version_economica'

            )

        ),


        -- =====================================
        -- ESTRUCTURA DE REMUNERACIONES
        -- =====================================

        'columnas_remuneraciones', (

            SELECT jsonb_agg(

                jsonb_build_object(

                    'columna', column_name,

                    'tipo', data_type,

                    'generada', is_generated

                )

                ORDER BY ordinal_position

            )

            FROM information_schema.columns

            WHERE table_schema = 'public'

            AND table_name = 'remuneraciones'

        ),


        -- =====================================
        -- TRIGGERS ECONOMICOS
        -- =====================================

        'triggers_economicos', (

            SELECT jsonb_agg(to_jsonb(datos))

            FROM (

                SELECT

                    c.relname AS tabla,

                    t.tgname AS trigger_nombre,

                    p.proname AS funcion,

                    t.tgenabled AS habilitado

                FROM pg_trigger t

                INNER JOIN pg_class c

                    ON c.oid = t.tgrelid

                INNER JOIN pg_namespace n

                    ON n.oid = c.relnamespace

                INNER JOIN pg_proc p

                    ON p.oid = t.tgfoid

                WHERE n.nspname = 'public'

                AND NOT t.tgisinternal

                AND c.relname IN (

                    'trabajos_realizados',

                    'remuneraciones',

                    'remuneraciones_historial',

                    'desembolsos'

                )

                ORDER BY c.relname, t.tgname

            ) datos

        ),


        -- =====================================
        -- PERMISOS DE TABLAS
        -- =====================================

        'permisos_economicos', (

            SELECT jsonb_agg(to_jsonb(datos))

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

                    'remuneraciones_historial',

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

            ) datos

        ),


        -- =====================================
        -- PERMISOS EFECTIVOS DE RPC
        -- =====================================

        'permisos_rpc', (

            SELECT jsonb_agg(

                jsonb_build_object(

                    'funcion', p.proname,

                    'service_role',

                        has_function_privilege(
                            'service_role',
                            p.oid,
                            'EXECUTE'
                        ),

                    'anon',

                        has_function_privilege(
                            'anon',
                            p.oid,
                            'EXECUTE'
                        ),

                    'authenticated',

                        has_function_privilege(
                            'authenticated',
                            p.oid,
                            'EXECUTE'
                        )

                )

                ORDER BY p.proname

            )

            FROM pg_proc p

            INNER JOIN pg_namespace n

                ON n.oid = p.pronamespace

            WHERE n.nspname = 'public'

            AND p.proname IN (

                'crear_remuneracion_transaccional',

                'actualizar_remuneracion_transaccional',

                'actualizar_estado_remuneracion_transaccional',

                'registrar_desembolso_transaccional'

            )

        ),


        -- =====================================
        -- SEGURIDAD RLS
        -- =====================================

        'seguridad_rls', (

            SELECT jsonb_agg(

                jsonb_build_object(

                    'tabla', c.relname,

                    'rls_habilitado', c.relrowsecurity

                )

                ORDER BY c.relname

            )

            FROM pg_class c

            INNER JOIN pg_namespace n

                ON n.oid = c.relnamespace

            WHERE n.nspname = 'public'

            AND c.relname IN (

                'componentes_curso',

                'trabajos_realizados',

                'remuneraciones',

                'remuneraciones_historial',

                'desembolsos'

            )

        )

    )

) AS diagnostico_posterior_institucional;