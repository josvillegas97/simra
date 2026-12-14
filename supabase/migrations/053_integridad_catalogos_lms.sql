BEGIN;

-- =====================================================
-- SIMRA - MIGRACION 053
-- INTEGRIDAD DE CATALOGOS OFICIALES LMS
-- =====================================================


-- =====================================================
-- 1. VALIDAR SELECCIONES DE CATALOGOS LMS
-- =====================================================

CREATE FUNCTION public.validar_catalogos_lms_053()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$

DECLARE

    v_validar_programa boolean := true;

    v_validar_planificacion boolean := true;

    v_validar_ciclo boolean := true;

BEGIN

    -- En una actualizacion, validar solamente
    -- los campos que realmente han cambiado.

    IF TG_OP = 'UPDATE' THEN

        v_validar_programa :=
            NEW.programa_curricular
            IS DISTINCT FROM
            OLD.programa_curricular;

        v_validar_planificacion :=
            NEW.planificacion_base
            IS DISTINCT FROM
            OLD.planificacion_base;

        v_validar_ciclo :=
            NEW.ciclo_lms
            IS DISTINCT FROM
            OLD.ciclo_lms;

    END IF;


    -- =================================================
    -- 2. VALIDAR PROGRAMA CURRICULAR
    -- =================================================

    IF v_validar_programa
       AND NEW.programa_curricular IS NOT NULL
    THEN

        PERFORM 1
        FROM public.programas_curriculares
        WHERE nombre = NEW.programa_curricular
          AND activo = true
        FOR SHARE;

        IF NOT FOUND THEN

            RAISE EXCEPTION
                USING
                    ERRCODE = '23514',
                    MESSAGE =
                        'PROGRAMA_CURRICULAR_LMS_INVALIDO';

        END IF;

    END IF;


    -- =================================================
    -- 3. VALIDAR PLANIFICACION BASE
    -- =================================================

    IF v_validar_planificacion
       AND NEW.planificacion_base IS NOT NULL
    THEN

        PERFORM 1
        FROM public.planificaciones_base
        WHERE nombre = NEW.planificacion_base
          AND activo = true
        FOR SHARE;

        IF NOT FOUND THEN

            RAISE EXCEPTION
                USING
                    ERRCODE = '23514',
                    MESSAGE =
                        'PLANIFICACION_BASE_LMS_INVALIDA';

        END IF;

    END IF;


    -- =================================================
    -- 4. VALIDAR CICLO LMS
    -- =================================================

    IF v_validar_ciclo
       AND NEW.ciclo_lms IS NOT NULL
    THEN

        PERFORM 1
        FROM public.ciclos_lms
        WHERE nombre = NEW.ciclo_lms
          AND activo = true
        FOR SHARE;

        IF NOT FOUND THEN

            RAISE EXCEPTION
                USING
                    ERRCODE = '23514',
                    MESSAGE =
                        'CICLO_LMS_INVALIDO';

        END IF;

    END IF;

    RETURN NEW;

END;

$function$;


-- =====================================================
-- 5. INCORPORAR TRIGGER DE INTEGRIDAD
-- =====================================================

CREATE TRIGGER trg_20_validar_catalogos_lms

BEFORE INSERT OR UPDATE

ON public.monitoreo_lms

FOR EACH ROW

EXECUTE FUNCTION
    public.validar_catalogos_lms_053();


-- =====================================================
-- 6. PROTEGER FUNCION INTERNA
-- =====================================================

REVOKE ALL ON FUNCTION
    public.validar_catalogos_lms_053()

FROM PUBLIC, anon, authenticated, service_role;


-- =====================================================
-- 7. DOCUMENTACION
-- =====================================================

COMMENT ON FUNCTION
    public.validar_catalogos_lms_053()

IS 'Valida nuevas selecciones contra los catalogos LMS
activos. Conserva valores historicos cuando no son
modificados. Permite campos nulos y no modifica
las observaciones.';


COMMIT;