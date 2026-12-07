SELECT jsonb_pretty(
    jsonb_build_object(

        'columnas', (
            SELECT jsonb_agg(
                to_jsonb(c)
                ORDER BY table_name, ordinal_position
            )
            FROM (
                SELECT
                    table_name,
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
                AND table_name IN (
                    'asesores',
                    'pagos_asesores'
                )
            ) c
        ),

        'restricciones', (
            SELECT jsonb_agg(
                jsonb_build_object(
                    'tabla', conrelid::regclass::text,
                    'nombre', conname,
                    'tipo', contype,
                    'definicion', pg_get_constraintdef(oid)
                )
            )
            FROM pg_constraint
            WHERE conrelid IN (
                'public.asesores'::regclass,
                'public.pagos_asesores'::regclass
            )
        ),

        'indices', (
            SELECT jsonb_agg(to_jsonb(i))
            FROM pg_indexes i
            WHERE schemaname = 'public'
            AND tablename IN (
                'asesores',
                'pagos_asesores'
            )
        ),

        'triggers', (
            SELECT jsonb_agg(
                jsonb_build_object(
                    'tabla', tgrelid::regclass::text,
                    'nombre', tgname,
                    'definicion', pg_get_triggerdef(oid),
                    'funcion', pg_get_functiondef(tgfoid)
                )
            )
            FROM pg_trigger
            WHERE tgrelid IN (
                'public.asesores'::regclass,
                'public.pagos_asesores'::regclass
            )
            AND NOT tgisinternal
        ),

        'permisos', (
            SELECT jsonb_agg(to_jsonb(p))
            FROM (
                SELECT
                    table_name,
                    grantee,
                    privilege_type
                FROM information_schema.role_table_grants
                WHERE table_schema = 'public'
                AND table_name IN (
                    'asesores',
                    'pagos_asesores'
                )
                ORDER BY
                    table_name,
                    grantee,
                    privilege_type
            ) p
        ),

        'seguridad_rls', (
            SELECT jsonb_agg(
                jsonb_build_object(
                    'tabla', relname,
                    'rls_habilitado', relrowsecurity
                )
            )
            FROM pg_class
            WHERE oid IN (
                'public.asesores'::regclass,
                'public.pagos_asesores'::regclass
            )
        ),

        'politicas_rls', (
            SELECT jsonb_agg(to_jsonb(p))
            FROM pg_policies p
            WHERE schemaname = 'public'
            AND tablename IN (
                'asesores',
                'pagos_asesores'
            )
        ),

        'asesores_registrados', (
            SELECT COALESCE(
                jsonb_agg(to_jsonb(a)),
                '[]'::jsonb
            )
            FROM public.asesores a
        ),

        'pagos_asesores_registrados', (
            SELECT COALESCE(
                jsonb_agg(to_jsonb(p)),
                '[]'::jsonb
            )
            FROM public.pagos_asesores p
        ),

        'facultades', (
            SELECT jsonb_agg(to_jsonb(f))
            FROM public.facultades f
        ),

        'escuelas', (
            SELECT jsonb_agg(to_jsonb(e))
            FROM public.escuelas e
        ),

        'semestres', (
            SELECT jsonb_agg(
                jsonb_build_object(
                    'id', id,
                    'codigo', codigo
                )
                ORDER BY codigo
            )
            FROM public.semestres
        )

    )
) AS diagnostico_asesores;