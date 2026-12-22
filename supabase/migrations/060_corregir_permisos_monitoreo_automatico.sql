BEGIN;

DO $$
DECLARE
    v_propietario oid;
BEGIN
    SELECT proowner
    INTO STRICT v_propietario
    FROM pg_proc
    WHERE oid = 'public.monitoreo_058_inicio_automatico()'::regprocedure;

    IF NOT has_table_privilege(
        v_propietario,
        'public.monitoreo_cursos'::regclass,
        'INSERT'
    ) THEN
        RAISE EXCEPTION 'PROPIETARIO_SIN_PERMISO_INSERCION';
    END IF;
END;
$$;

ALTER FUNCTION public.monitoreo_058_inicio_automatico()
SECURITY DEFINER;

ALTER FUNCTION public.monitoreo_058_inicio_automatico()
SET search_path TO '';

REVOKE ALL ON FUNCTION
    public.monitoreo_058_inicio_automatico()
FROM PUBLIC, anon, authenticated;

COMMIT;