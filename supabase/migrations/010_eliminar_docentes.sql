BEGIN;

CREATE OR REPLACE FUNCTION public.eliminar_docente(
    p_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN

    -- Verificar y bloquear temporalmente el registro.
    PERFORM 1
    FROM public.docentes
    WHERE id = p_id
    FOR UPDATE;

    IF NOT FOUND THEN

        RAISE EXCEPTION USING
            ERRCODE = 'P0002',
            MESSAGE = 'DOCENTE_NO_ENCONTRADO';

    END IF;

    -- Proteger docentes con asignaciones.
    IF EXISTS (
        SELECT 1
        FROM public.asignaciones
        WHERE docente_id = p_id
    ) THEN

        RAISE EXCEPTION USING
            ERRCODE = 'P0001',
            MESSAGE = 'DOCENTE_CON_ASIGNACIONES';

    END IF;

    -- Eliminar las relaciones con los contratos.
    DELETE FROM public.docentes_contratos
    WHERE docente_id = p_id;

    -- Eliminar el docente.
    DELETE FROM public.docentes
    WHERE id = p_id;

END;
$$;

REVOKE ALL ON FUNCTION public.eliminar_docente(uuid)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.eliminar_docente(uuid)
TO service_role;

COMMIT;