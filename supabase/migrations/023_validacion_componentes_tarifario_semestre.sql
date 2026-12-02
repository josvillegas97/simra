
BEGIN;

-- =============================================
-- MIGRACION 023
-- VALIDACION DE COMPONENTES ECONOMICOS
-- SEGUN EL TARIFARIO DEL SEMESTRE
-- =============================================


-- =============================================
-- 1. FUNCION DE VALIDACION
-- =============================================

CREATE OR REPLACE FUNCTION
public.validar_componente_tarifario_semestre()

RETURNS trigger

LANGUAGE plpgsql

SECURITY INVOKER

SET search_path = ''

AS $function$

DECLARE

    v_semestre_id uuid;

    v_curso_id uuid;

    v_creditos numeric;

    v_tramo_esperado text;

    v_tarifario_semestre_id uuid;

    v_tarifario_tarifa_id uuid;

    v_responsabilidad_id uuid;

    v_tramo_tarifa text;

    v_monto_tarifa numeric;

    v_principal text;

BEGIN

    -- =========================================
    -- 1. PROTEGER IDENTIDAD DEL COMPONENTE
    -- =========================================

    IF TG_OP = 'UPDATE' THEN

        IF NEW.id IS DISTINCT FROM OLD.id

           OR NEW.curso_semestre_id
              IS DISTINCT FROM OLD.curso_semestre_id

           OR NEW.tarifa_id
              IS DISTINCT FROM OLD.tarifa_id

        THEN

            RAISE EXCEPTION
                'IDENTIDAD_COMPONENTE_NO_MODIFICABLE'

            USING ERRCODE = 'P0001';

        END IF;

    END IF;


    -- =========================================
    -- 2. CONSULTAR CURSO POR SEMESTRE
    -- =========================================

    SELECT

        cs.semestre_id,

        cs.curso_id

    INTO

        v_semestre_id,

        v_curso_id

    FROM public.cursos_semestre cs

    WHERE cs.id = NEW.curso_semestre_id

    FOR UPDATE;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'CURSO_SEMESTRE_NO_ENCONTRADO'

        USING ERRCODE = 'P0001';

    END IF;


    -- =========================================
    -- 3. CONSULTAR TARIFARIO DEL SEMESTRE
    -- =========================================

    SELECT

        s.tarifario_id

    INTO

        v_tarifario_semestre_id

    FROM public.semestres s

    WHERE s.id = v_semestre_id

    FOR UPDATE;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'SEMESTRE_NO_ENCONTRADO'

        USING ERRCODE = 'P0001';

    END IF;


    IF v_tarifario_semestre_id IS NULL THEN

        RAISE EXCEPTION
            'SEMESTRE_SIN_TARIFARIO'

        USING ERRCODE = 'P0001';

    END IF;


    -- =========================================
    -- 4. RECUPERAR CREDITOS DEL CURSO
    -- =========================================

    SELECT

        c.creditos

    INTO

        v_creditos

    FROM public.cursos c

    WHERE c.id = v_curso_id

    FOR SHARE;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'CURSO_NO_ENCONTRADO'

        USING ERRCODE = 'P0001';

    END IF;


    v_tramo_esperado :=

        public.obtener_tramo_creditos(
            v_creditos
        );


    -- =========================================
    -- 5. BLOQUEAR TARIFARIO ANTES DE LEER PRECIOS
    -- =========================================

    PERFORM 1

    FROM public.tarifarios tf

    WHERE tf.id = v_tarifario_semestre_id

    FOR UPDATE;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'TARIFARIO_NO_ENCONTRADO'

        USING ERRCODE = 'P0001';

    END IF;


    -- =========================================
    -- 6. CONSULTAR TARIFA Y RESPONSABILIDAD
    -- =========================================

    SELECT

        t.tarifario_id,

        t.responsabilidad_id,

        t.tramo,

        t.monto_unitario,

        r.principal

    INTO

        v_tarifario_tarifa_id,

        v_responsabilidad_id,

        v_tramo_tarifa,

        v_monto_tarifa,

        v_principal

    FROM public.tarifas t

    INNER JOIN public.responsabilidades r

        ON r.id = t.responsabilidad_id

    WHERE t.id = NEW.tarifa_id;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'TARIFA_NO_ENCONTRADA'

        USING ERRCODE = 'P0001';

    END IF;


    -- =========================================
    -- 7. VALIDAR TARIFARIO DEL SEMESTRE
    -- =========================================

    IF v_tarifario_tarifa_id

       IS DISTINCT FROM v_tarifario_semestre_id

    THEN

        RAISE EXCEPTION
            'TARIFA_NO_PERTENECE_AL_SEMESTRE'

        USING ERRCODE = 'P0001';

    END IF;


    -- =========================================
    -- 8. VALIDAR TRAMO TARIFARIO
    -- =========================================

    IF v_tramo_tarifa

       IS DISTINCT FROM v_tramo_esperado

    THEN

        RAISE EXCEPTION
            'TRAMO_TARIFARIO_INCORRECTO'

        USING ERRCODE = 'P0001';

    END IF;


    -- =========================================
    -- 9. VALIDAR RESPONSABILIDAD ACADEMICA
    -- =========================================

    IF v_principal IS DISTINCT FROM
        'Elaboracion de materiales academicos'

    THEN

        RAISE EXCEPTION
            'RESPONSABILIDAD_NO_ECONOMICA'

        USING ERRCODE = 'P0001';

    END IF;


    -- =========================================
    -- 10. VALIDAR PRECIO UNITARIO
    -- =========================================

    IF NEW.monto_unitario

       IS DISTINCT FROM v_monto_tarifa

    THEN

        RAISE EXCEPTION
            'MONTO_UNITARIO_INCORRECTO'

        USING ERRCODE = 'P0001';

    END IF;


    -- =========================================
    -- 11. IMPEDIR MATERIALES DUPLICADOS
    -- =========================================

    IF EXISTS (

        SELECT 1

        FROM public.componentes_curso cc

        INNER JOIN public.tarifas t

            ON t.id = cc.tarifa_id

        WHERE cc.curso_semestre_id =
            NEW.curso_semestre_id

        AND t.responsabilidad_id =
            v_responsabilidad_id

        AND cc.id IS DISTINCT FROM NEW.id

    ) THEN

        RAISE EXCEPTION
            'COMPONENTE_RESPONSABILIDAD_DUPLICADO'

        USING ERRCODE = 'P0001';

    END IF;


    RETURN NEW;

END;

$function$;


-- =============================================
-- 2. TRIGGER DE VALIDACION
-- =============================================

CREATE TRIGGER
trg_00_validar_componente_tarifario_semestre

BEFORE INSERT OR UPDATE

ON public.componentes_curso

FOR EACH ROW

EXECUTE FUNCTION
public.validar_componente_tarifario_semestre();


-- =============================================
-- 3. PROTEGER PERMISOS DE EJECUCION
-- =============================================

REVOKE ALL

ON FUNCTION
public.validar_componente_tarifario_semestre()

FROM PUBLIC, anon, authenticated;


GRANT EXECUTE

ON FUNCTION
public.validar_componente_tarifario_semestre()

TO service_role;


-- =============================================
-- 4. DOCUMENTACION
-- =============================================

COMMENT ON FUNCTION
public.validar_componente_tarifario_semestre()

IS 'Valida que cada componente economico
utilice el tarifario exclusivo del semestre,
el tramo correspondiente a los creditos,
una responsabilidad academica valida y
el monto unitario definido en la tarifa.
Impide duplicar materiales por curso.';


COMMIT;
