SELECT jsonb_pretty(
    jsonb_build_object(

        'tablas_relacionadas', (
            SELECT jsonb_agg(table_name)
            FROM information_schema.tables
            WHERE table_schema = 'public'
            AND table_name ~
                '(presupuesto|asesor|disen|recurso|extra)'
        ),

        'columnas_presupuestos', (
            SELECT jsonb_agg(
                to_jsonb(c)
                ORDER BY ordinal_position
            )
            FROM (
                SELECT
                    ordinal_position,
                    column_name,
                    data_type,
                    is_nullable,
                    column_default,
                    numeric_precision,
                    numeric_scale,
                    is_generated
                FROM information_schema.columns
                WHERE table_schema = 'public'
                AND table_name = 'presupuestos'
            ) c
        ),

        'restricciones', (
            SELECT jsonb_agg(
                jsonb_build_object(
                    'nombre', conname,
                    'tipo', contype,
                    'definicion',
                        pg_get_constraintdef(oid)
                )
            )
            FROM pg_constraint
            WHERE conrelid =
                'public.presupuestos'::regclass
        ),

        'indices', (
            SELECT jsonb_agg(
                jsonb_build_object(
                    'nombre', indexname,
                    'definicion', indexdef
                )
            )
            FROM pg_indexes
            WHERE schemaname = 'public'
            AND tablename = 'presupuestos'
        ),

        'triggers', (
            SELECT jsonb_agg(
                jsonb_build_object(
                    'nombre', tgname,
                    'definicion',
                        pg_get_triggerdef(oid),
                    'funcion',
                        pg_get_functiondef(tgfoid)
                )
            )
            FROM pg_trigger
            WHERE tgrelid =
                'public.presupuestos'::regclass
            AND NOT tgisinternal
        ),

        'permisos', (
            SELECT jsonb_agg(
                jsonb_build_object(
                    'rol', grantee,
                    'permiso', privilege_type
                )
            )
            FROM information_schema.role_table_grants
            WHERE table_schema = 'public'
            AND table_name = 'presupuestos'
        ),

        'seguridad_rls', (
            SELECT relrowsecurity
            FROM pg_class
            WHERE oid =
                'public.presupuestos'::regclass
        ),

        'politicas_rls', (
            SELECT jsonb_agg(to_jsonb(p))
            FROM pg_policies p
            WHERE schemaname = 'public'
            AND tablename = 'presupuestos'
        ),

        'registros_presupuestos', (
            SELECT COALESCE(
                jsonb_agg(to_jsonb(p)),
                '[]'::jsonb
            )
            FROM public.presupuestos p
        ),

        'semestres_disponibles', (
            SELECT jsonb_agg(
                jsonb_build_object(
                    'id', id,
                    'codigo', codigo,
                    'inicio', inicio,
                    'fin', fin
                )
                ORDER BY codigo
            )
            FROM public.semestres
        )

    )
) AS diagnostico_presupuestos;