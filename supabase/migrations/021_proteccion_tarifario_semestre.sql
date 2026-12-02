
BEGIN;


-- =============================================
-- MIGRACION 021
-- PROTECCION HISTORICA DE LA ASOCIACION
-- ENTRE SEMESTRES Y TARIFARIOS
-- =============================================


-- =============================================
-- 1. FUNCION DE PROTECCION
-- =============================================

CREATE OR REPLACE FUNCTION
public.proteger_tarifario_semestre()

RETURNS trigger

LANGUAGE plpgsql

SECURITY INVOKER

SET search_path = ''

AS $function$

DECLARE

    v_bloqueado_at timestamptz;

BEGIN

    -- =========================================
    -- VALIDAR CAMBIOS EN SEMESTRES EXISTENTES
    -- =========================================

    IF TG_OP = 'UPDATE' THEN

        -- Permitir actualizaciones que no
        -- modifiquen el tarifario asociado.

        IF NEW.tarifario_id
           IS NOT DISTINCT FROM OLD.tarifario_id
        THEN

            RETURN NEW;

        END IF;


        -- Verificar el tarifario anterior.

        IF OLD.tarifario_id IS NOT NULL THEN

            SELECT tf.bloqueado_at

            INTO v_bloqueado_at

            FROM public.tarifarios tf

            WHERE tf.id = OLD.tarifario_id

            FOR UPDATE;


            IF NOT FOUND THEN

                RAISE EXCEPTION
                    'TARIFARIO_NO_ENCONTRADO'

                USING ERRCODE = 'P0001';

            END IF;


            -- Impedir el cambio de un tarifario
            -- protegido por uso historico.

            IF v_bloqueado_at IS NOT NULL THEN

                RAISE EXCEPTION
                    'TARIFARIO_SEMESTRE_PROTEGIDO'

                USING ERRCODE = 'P0001';

            END IF;

        END IF;


        -- Verificar si existen componentes
        -- economicos asociados al semestre.

        IF EXISTS (

            SELECT 1

            FROM public.cursos_semestre cs

            INNER JOIN public.componentes_curso cc

                ON cc.curso_semestre_id = cs.id

            WHERE cs.semestre_id = OLD.id

        ) THEN

            RAISE EXCEPTION
                'SEMESTRE_CON_COMPONENTES_ECONOMICOS'

            USING ERRCODE = 'P0001';

        END IF;

    END IF;


    -- =========================================
    -- PERMITIR SEMESTRES SIN TARIFARIO
    -- =========================================

    IF NEW.tarifario_id IS NULL THEN

        RETURN NEW;

    END IF;


    -- =========================================
    -- VALIDAR EL NUEVO TARIFARIO
    -- =========================================

    SELECT tf.bloqueado_at

    INTO v_bloqueado_at

    FROM public.tarifarios tf

    WHERE tf.id = NEW.tarifario_id

    FOR UPDATE;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'TARIFARIO_NO_ENCONTRADO'

        USING ERRCODE = 'P0001';

    END IF;


    -- No asociar tarifarios protegidos
    -- previamente por uso historico.

    IF v_bloqueado_at IS NOT NULL THEN

        RAISE EXCEPTION
            'TARIFARIO_PROTEGIDO_NO_ASOCIABLE'

        USING ERRCODE = 'P0001';

    END IF;


    RETURN NEW;

END;

$function$;


-- =============================================
-- 2. CREAR TRIGGER DE PROTECCION
-- =============================================

CREATE TRIGGER
trg_proteger_tarifario_semestre

BEFORE INSERT OR UPDATE OF tarifario_id

ON public.semestres

FOR EACH ROW

EXECUTE FUNCTION
public.proteger_tarifario_semestre();


-- =============================================
-- 3. PROTEGER PERMISOS DE EJECUCION
-- =============================================

REVOKE ALL

ON FUNCTION public.proteger_tarifario_semestre()

FROM PUBLIC, anon, authenticated;


GRANT EXECUTE

ON FUNCTION public.proteger_tarifario_semestre()

TO service_role;


-- =============================================
-- 4. DOCUMENTACION
-- =============================================

COMMENT ON FUNCTION
public.proteger_tarifario_semestre()

IS 'Protege la asociacion historica entre
semestres y tarifarios, impidiendo sustituir
tarifarios utilizados en operaciones
economicas.';


COMMIT;
