BEGIN;

-- =============================================
-- MIGRACION 031
-- VALIDACION DEL TARIFARIO INICIAL DEL SEMESTRE
-- =============================================

CREATE OR REPLACE FUNCTION
public.validar_tarifario_inicial_semestre()

RETURNS trigger

LANGUAGE plpgsql

SECURITY INVOKER

SET search_path = ''

AS $function$

BEGIN

    -- Permitir crear semestres sin tarifario.

    IF NEW.tarifario_id IS NULL THEN

        RETURN NEW;

    END IF;


    -- Bloquear tarifario antes de consultar.

    PERFORM 1

    FROM public.tarifarios t

    WHERE t.id = NEW.tarifario_id

    FOR UPDATE;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'TARIFARIO_NO_ENCONTRADO';

    END IF;


    -- Verificar que exista el catalogo economico.

    IF NOT EXISTS (

        SELECT 1

        FROM public.responsabilidades r

        WHERE r.principal =
            'Elaboracion de materiales academicos'

    ) THEN

        RAISE EXCEPTION
            'CATALOGO_MATERIALES_VACIO';

    END IF;


    -- Verificar todas las tarifas requeridas.

    IF EXISTS (

        SELECT 1

        FROM public.responsabilidades r

        CROSS JOIN (

            VALUES
                ('hasta_2'),
                ('3_a_5'),
                ('6_o_mas')

        ) AS tramos(tramo)

        WHERE r.principal =
            'Elaboracion de materiales academicos'

        AND NOT EXISTS (

            SELECT 1

            FROM public.tarifas t

            WHERE t.tarifario_id =
                NEW.tarifario_id

            AND t.responsabilidad_id = r.id

            AND t.tramo = tramos.tramo

        )

    ) THEN

        RAISE EXCEPTION
            'TARIFARIO_INCOMPLETO';

    END IF;


    RETURN NEW;

END;

$function$;


-- =============================================
-- PERMISOS
-- =============================================

REVOKE ALL

ON FUNCTION
public.validar_tarifario_inicial_semestre()

FROM PUBLIC, anon, authenticated;


GRANT EXECUTE

ON FUNCTION
public.validar_tarifario_inicial_semestre()

TO service_role;


-- =============================================
-- TRIGGER DE VALIDACION
-- =============================================

CREATE TRIGGER
trg_validar_tarifario_inicial_semestre

BEFORE INSERT

ON public.semestres

FOR EACH ROW

EXECUTE FUNCTION
public.validar_tarifario_inicial_semestre();


-- =============================================
-- DOCUMENTACION
-- =============================================

COMMENT ON FUNCTION
public.validar_tarifario_inicial_semestre()

IS 'Valida que el tarifario asociado durante
la creacion de un semestre contenga todas
las tarifas requeridas por el catalogo
economico y los tramos de creditos.';


COMMIT;