BEGIN;

-- =============================================
-- MIGRACION 040
-- CONTROL MONOTONICO DE VERSIONES ECONOMICAS
-- =============================================

CREATE OR REPLACE FUNCTION
    public.actualizar_version_economica()

RETURNS trigger

LANGUAGE plpgsql

SET search_path = ''

AS $function$

BEGIN

    NEW.updated_at := GREATEST(

        clock_timestamp(),

        OLD.updated_at + interval '1 microsecond'

    );

    RETURN NEW;

END;

$function$;


-- =============================================
-- REEMPLAZAR TRIGGERS DE FECHA
-- =============================================

DO $migration$

DECLARE

    v_trigger record;

BEGIN

    FOR v_trigger IN (

        SELECT

            c.relname AS tabla,

            t.tgname AS trigger_nombre

        FROM pg_trigger t

        INNER JOIN pg_class c

            ON c.oid = t.tgrelid

        INNER JOIN pg_namespace n

            ON n.oid = c.relnamespace

        INNER JOIN pg_proc p

            ON p.oid = t.tgfoid

        INNER JOIN pg_namespace pn

            ON pn.oid = p.pronamespace

        WHERE n.nspname = 'public'

        AND pn.nspname = 'public'

        AND c.relname IN (

            'trabajos_realizados',

            'remuneraciones'

        )

        AND p.proname = 'actualizar_fecha'

        AND NOT t.tgisinternal

    )

    LOOP

        EXECUTE format(

            'DROP TRIGGER %I ON public.%I',

            v_trigger.trigger_nombre,

            v_trigger.tabla

        );

    END LOOP;

END;

$migration$;


CREATE TRIGGER trg_98_version_economica

BEFORE UPDATE

ON public.trabajos_realizados

FOR EACH ROW

EXECUTE FUNCTION
    public.actualizar_version_economica();


CREATE TRIGGER trg_98_version_economica

BEFORE UPDATE

ON public.remuneraciones

FOR EACH ROW

EXECUTE FUNCTION
    public.actualizar_version_economica();


-- =============================================
-- RESTRINGIR EJECUCION DIRECTA
-- =============================================

REVOKE ALL

ON FUNCTION public.actualizar_version_economica()

FROM PUBLIC, anon, authenticated, service_role;


COMMENT ON FUNCTION
    public.actualizar_version_economica()

IS 'Garantiza versiones estrictamente crecientes
para trabajos realizados y remuneraciones.';


COMMIT;