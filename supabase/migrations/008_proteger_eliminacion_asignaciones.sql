BEGIN;

CREATE OR REPLACE FUNCTION
    public.proteger_eliminacion_asignacion()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN

    IF EXISTS (
        SELECT 1
        FROM public.trabajos_realizados
        WHERE asignacion_id = OLD.id
    ) THEN

        RAISE EXCEPTION USING
            ERRCODE = 'P0001',
            MESSAGE = 'ASIGNACION_CON_TRABAJOS';

    END IF;

    RETURN OLD;

END;
$$;

DROP TRIGGER IF EXISTS
    trg_proteger_eliminacion_asignacion
ON public.asignaciones;

CREATE TRIGGER trg_proteger_eliminacion_asignacion
BEFORE DELETE ON public.asignaciones
FOR EACH ROW
EXECUTE FUNCTION public.proteger_eliminacion_asignacion();

GRANT DELETE ON TABLE public.asignaciones
TO service_role;

COMMIT;