SELECT jsonb_pretty(

    jsonb_build_object(

        'total_presupuestos', (

            SELECT COUNT(*)

            FROM public.presupuestos

        ),

        'presupuesto_total', (

            SELECT COALESCE(
                SUM(monto_asignado),
                0
            )

            FROM public.presupuestos

        ),

        'total_historial', (

            SELECT COUNT(*)

            FROM public.presupuestos_historial

        ),

        'presupuestos_duplicados', (

            SELECT COUNT(*)

            FROM (

                SELECT semestre_id

                FROM public.presupuestos

                GROUP BY semestre_id

                HAVING COUNT(*) > 1

            ) duplicados

        ),

        'presupuestos_inconsistentes', (

            SELECT COUNT(*)

            FROM public.presupuestos p

            WHERE p.monto_asignado IS DISTINCT FROM (

                SELECT h.monto_nuevo

                FROM public.presupuestos_historial h

                WHERE h.presupuesto_id = p.id

                ORDER BY h.created_at DESC, h.id DESC

                LIMIT 1

            )

        ),

        'detalle', (

            SELECT jsonb_agg(

                jsonb_build_object(

                    'presupuesto_id', p.id,

                    'semestre', s.codigo,

                    'monto_asignado', p.monto_asignado,

                    'observacion', p.observacion,

                    'updated_at', p.updated_at,

                    'total_historial', (

                        SELECT COUNT(*)

                        FROM public.presupuestos_historial h

                        WHERE h.presupuesto_id = p.id

                    ),

                    'historial', (

                        SELECT jsonb_agg(

                            jsonb_build_object(

                                'operacion', h.tipo_operacion,

                                'monto_anterior', h.monto_anterior,

                                'monto_nuevo', h.monto_nuevo,

                                'observacion', h.observacion

                            )

                            ORDER BY h.created_at, h.id

                        )

                        FROM public.presupuestos_historial h

                        WHERE h.presupuesto_id = p.id

                    )

                )

                ORDER BY s.codigo

            )

            FROM public.presupuestos p

            INNER JOIN public.semestres s

                ON s.id = p.semestre_id

        ),

        'permisos', (

            SELECT jsonb_agg(to_jsonb(datos))

            FROM (

                SELECT

                    table_name,

                    grantee,

                    privilege_type

                FROM information_schema.role_table_grants

                WHERE table_schema = 'public'

                AND table_name IN (

                    'presupuestos',

                    'presupuestos_historial'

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

                'crear_presupuesto_transaccional',

                'actualizar_presupuesto_transaccional'

            )

        )

    )

) AS validacion_integral_presupuestos;