BEGIN;

-- =============================================
-- MIGRACION 030
-- SINCRONIZACION ECONOMICA AL ASOCIAR TARIFARIOS
-- =============================================

CREATE OR REPLACE FUNCTION
public.sincronizar_costos_tarifario_semestre()

RETURNS trigger

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = ''

AS $function$

DECLARE
    v_curso_semestre_id uuid;

BEGIN

    -- =========================================
    -- 1. IGNORAR CAMBIOS SIN EFECTO ECONOMICO
    -- =========================================

    IF NEW.tarifario_id
        IS NOT DISTINCT FROM OLD.tarifario_id
    THEN

        RETURN NEW;

    END IF;


    -- =========================================
    -- 2. SEMESTRE SIN TARIFARIO
    -- =========================================

    IF NEW.tarifario_id IS NULL THEN

        IF EXISTS (

            SELECT 1

            FROM public.componentes_curso cc

            JOIN public.cursos_semestre cs
                ON cs.id = cc.curso_semestre_id

            WHERE cs.semestre_id = NEW.id

        ) THEN

            RAISE EXCEPTION
                'SEMESTRE_CON_COMPONENTES_ECONOMICOS';

        END IF;

        RETURN NEW;

    END IF;


    -- =========================================
    -- 3. VALIDAR CATALOGO ECONOMICO
    -- =========================================

    IF NOT EXISTS (

        SELECT 1

        FROM public.responsabilidades r

        WHERE r.principal =
            'Elaboracion de materiales academicos'

    ) THEN

        RAISE EXCEPTION
            'CATALOGO_MATERIALES_VACIO';

    END IF;


    -- =========================================
    -- 4. VALIDAR TARIFARIO COMPLETO
    -- =========================================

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


    -- =========================================
    -- 5. SINCRONIZAR CURSOS CON ASIGNACIONES
    -- =========================================

    FOR v_curso_semestre_id IN

        SELECT cs.id

        FROM public.cursos_semestre cs

        WHERE cs.semestre_id = NEW.id

        AND EXISTS (

            SELECT 1

            FROM public.asignaciones a

            JOIN public.responsabilidades r
                ON r.id = a.responsabilidad_id

            WHERE a.curso_semestre_id = cs.id

            AND r.principal =
                'Elaboracion de materiales academicos'

        )

        ORDER BY cs.id

    LOOP

        PERFORM
            public.sincronizar_costos_desde_asignaciones(
                v_curso_semestre_id
            );

    END LOOP;


    RETURN NEW;

END;

$function$;


-- =============================================
-- 6. PROTEGER PERMISOS
-- =============================================

REVOKE ALL

ON FUNCTION
public.sincronizar_costos_tarifario_semestre()

FROM PUBLIC, anon, authenticated;


-- =============================================
-- 7. CREAR TRIGGER
-- =============================================

CREATE TRIGGER
trg_99_sincronizar_costos_tarifario_semestre

AFTER UPDATE OF tarifario_id

ON public.semestres

FOR EACH ROW

EXECUTE FUNCTION
public.sincronizar_costos_tarifario_semestre();


-- =============================================
-- 8. DOCUMENTACION
-- =============================================

COMMENT ON FUNCTION
public.sincronizar_costos_tarifario_semestre()

IS 'Genera automaticamente los componentes
economicos de los cursos con asignaciones
cuando se asocia un tarifario al semestre.
La operacion es transaccional y conserva
las protecciones historicas existentes.';


COMMIT;