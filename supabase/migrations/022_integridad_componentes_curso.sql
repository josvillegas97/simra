
BEGIN;

-- =============================================
-- MIGRACION 022
-- INTEGRIDAD BASICA DE COMPONENTES ECONOMICOS
-- POR CURSO Y SEMESTRE
-- =============================================


-- =============================================
-- 1. DETERMINAR TRAMO TARIFARIO POR CREDITOS
-- =============================================

CREATE OR REPLACE FUNCTION
public.obtener_tramo_creditos(
    p_creditos numeric
)

RETURNS text

LANGUAGE plpgsql

IMMUTABLE

SECURITY INVOKER

SET search_path = ''

AS $function$

BEGIN

    -- Validar el rango de creditos.

    IF p_creditos IS NULL

       OR p_creditos <= 0

       OR p_creditos > 9999.99

    THEN

        RAISE EXCEPTION
            'CREDITOS_INVALIDOS'

        USING ERRCODE = 'P0001';

    END IF;


    -- Hasta dos creditos.

    IF p_creditos <= 2 THEN

        RETURN 'hasta_2';

    END IF;


    -- De tres a cinco creditos.

    IF p_creditos >= 3
       AND p_creditos <= 5 THEN

        RETURN '3_a_5';

    END IF;


    -- Seis o mas creditos.

    IF p_creditos >= 6 THEN

        RETURN '6_o_mas';

    END IF;


    -- Rechazar creditos que no tengan
    -- un tramo tarifario definido.

    RAISE EXCEPTION
        'TRAMO_CREDITOS_NO_DEFINIDO'

    USING ERRCODE = 'P0001';

END;

$function$;


-- =============================================
-- 2. PROTEGER PERMISOS DE EJECUCION
-- =============================================

REVOKE ALL

ON FUNCTION public.obtener_tramo_creditos(numeric)

FROM PUBLIC, anon, authenticated;


GRANT EXECUTE

ON FUNCTION public.obtener_tramo_creditos(numeric)

TO service_role;


-- =============================================
-- 3. VALIDAR CANTIDADES DE MATERIALES
-- =============================================

ALTER TABLE public.componentes_curso

ADD CONSTRAINT
    componentes_curso_cantidad_entera_check

CHECK (

    cantidad = trunc(cantidad)

    AND cantidad > 0

    AND cantidad <= 99999999

);


-- =============================================
-- 4. VALIDAR RANGO MONETARIO
-- =============================================

ALTER TABLE public.componentes_curso

ADD CONSTRAINT
    componentes_curso_monto_rango_check

CHECK (

    monto_unitario >= 0

    AND monto_unitario <= 9999999999.99

);


-- =============================================
-- 5. DOCUMENTACION
-- =============================================

COMMENT ON FUNCTION
public.obtener_tramo_creditos(numeric)

IS 'Determina el tramo tarifario aplicable
segun los creditos del curso. Rechaza valores
invalidos o sin tramo tarifario definido.';


COMMENT ON CONSTRAINT
componentes_curso_cantidad_entera_check

ON public.componentes_curso

IS 'Los componentes de materiales academicos
deben tener cantidades enteras positivas
dentro del rango permitido.';


COMMENT ON CONSTRAINT
componentes_curso_monto_rango_check

ON public.componentes_curso

IS 'Garantiza que el monto unitario se encuentre
dentro del rango monetario permitido.';


COMMIT;
