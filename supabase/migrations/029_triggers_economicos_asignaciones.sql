BEGIN;

-- =============================================
-- MIGRACION 029
-- TRIGGERS ECONOMICOS DE ASIGNACIONES
-- =============================================


-- =============================================
-- 1. PROTEGER Y BLOQUEAR EL CURSO
-- ANTES DE MODIFICAR ASIGNACIONES
-- =============================================

CREATE OR REPLACE FUNCTION
public.preparar_sincronizacion_economica_asignacion()

RETURNS trigger

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = ''

AS $function$

DECLARE

    v_curso_semestre_id uuid;

BEGIN

    -- No sincronizar cambios administrativos
    -- que no afectan el costo economico.

    IF TG_OP = 'UPDATE' THEN

        -- Proteger identidad de la asignacion.

        IF NEW.id IS DISTINCT FROM OLD.id

        OR NEW.curso_semestre_id
            IS DISTINCT FROM OLD.curso_semestre_id

        OR NEW.responsabilidad_id
            IS DISTINCT FROM OLD.responsabilidad_id

        THEN

            RAISE EXCEPTION
                'IDENTIDAD_ASIGNACION_NO_MODIFICABLE';

        END IF;


        -- Proteger docente y contrato historicos.

        IF (

            NEW.docente_id
                IS DISTINCT FROM OLD.docente_id

            OR NEW.contrato_id
                IS DISTINCT FROM OLD.contrato_id

        )

        AND EXISTS (

            SELECT 1

            FROM public.trabajos_realizados tr

            WHERE tr.asignacion_id = OLD.id

        )

        THEN

            RAISE EXCEPTION
                'ASIGNACION_CON_TRABAJOS';

        END IF;


        IF NEW.cantidad_personalizada
            IS NOT DISTINCT FROM
                OLD.cantidad_personalizada

        THEN

            RETURN NEW;

        END IF;

    END IF;


    -- Identificar curso afectado.

    IF TG_OP = 'DELETE' THEN

        v_curso_semestre_id :=
            OLD.curso_semestre_id;

    ELSE

        v_curso_semestre_id :=
            NEW.curso_semestre_id;

    END IF;


    -- Serializar operaciones economicas
    -- sobre el mismo curso.

    PERFORM 1

    FROM public.cursos_semestre cs

    WHERE cs.id = v_curso_semestre_id

    FOR UPDATE;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'CURSO_SEMESTRE_NO_ENCONTRADO';

    END IF;


    IF TG_OP = 'DELETE' THEN

        RETURN OLD;

    END IF;


    RETURN NEW;

END;

$function$;


-- =============================================
-- 2. SINCRONIZAR COSTOS DESPUES
-- DE MODIFICAR ASIGNACIONES
-- =============================================

CREATE OR REPLACE FUNCTION
public.ejecutar_sincronizacion_economica_asignacion()

RETURNS trigger

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = ''

AS $function$

DECLARE

    v_curso_semestre_id uuid;

    v_responsabilidad_id uuid;

BEGIN

    IF TG_OP = 'UPDATE' THEN

        IF NEW.cantidad_personalizada
            IS NOT DISTINCT FROM
                OLD.cantidad_personalizada

        THEN

            RETURN NEW;

        END IF;

    END IF;


    -- Identificar curso y responsabilidad.

    IF TG_OP = 'DELETE' THEN

        v_curso_semestre_id :=
            OLD.curso_semestre_id;

        v_responsabilidad_id :=
            OLD.responsabilidad_id;

    ELSE

        v_curso_semestre_id :=
            NEW.curso_semestre_id;

        v_responsabilidad_id :=
            NEW.responsabilidad_id;

    END IF;


    -- Considerar exclusivamente materiales
    -- academicos del catalogo economico.

    IF EXISTS (

        SELECT 1

        FROM public.responsabilidades r

        WHERE r.id = v_responsabilidad_id

        AND r.principal =
            'Elaboracion de materiales academicos'

    ) THEN

        PERFORM
            public.sincronizar_costos_desde_asignaciones(
                v_curso_semestre_id
            );

    END IF;


    IF TG_OP = 'DELETE' THEN

        RETURN OLD;

    END IF;


    RETURN NEW;

END;

$function$;


-- =============================================
-- 3. PROTEGER PERMISOS
-- =============================================

REVOKE ALL

ON FUNCTION
public.preparar_sincronizacion_economica_asignacion()

FROM PUBLIC, anon, authenticated;


REVOKE ALL

ON FUNCTION
public.ejecutar_sincronizacion_economica_asignacion()

FROM PUBLIC, anon, authenticated;


-- =============================================
-- 4. CREAR TRIGGER PREVIO
-- =============================================

CREATE TRIGGER
trg_00_preparar_sincronizacion_economica_asignacion

BEFORE INSERT OR UPDATE OR DELETE

ON public.asignaciones

FOR EACH ROW

EXECUTE FUNCTION
public.preparar_sincronizacion_economica_asignacion();


-- =============================================
-- 5. CREAR TRIGGER POSTERIOR
-- =============================================

CREATE TRIGGER
trg_99_sincronizar_costos_asignacion

AFTER INSERT OR UPDATE OR DELETE

ON public.asignaciones

FOR EACH ROW

EXECUTE FUNCTION
public.ejecutar_sincronizacion_economica_asignacion();


-- =============================================
-- 6. DOCUMENTACION
-- =============================================

COMMENT ON FUNCTION
public.preparar_sincronizacion_economica_asignacion()

IS 'Protege la identidad de las asignaciones
y bloquea el curso antes de realizar
modificaciones con efectos economicos.';


COMMENT ON FUNCTION
public.ejecutar_sincronizacion_economica_asignacion()

IS 'Sincroniza automaticamente los componentes
economicos derivados de las asignaciones
dentro de la misma transaccion.';


COMMIT;