
BEGIN;

-- =============================================
-- MIGRACION 024
-- PROTECCION DE COMPONENTES ECONOMICOS
-- Y DATOS ACADEMICOS RELACIONADOS
-- =============================================


-- =============================================
-- 1. INDICES PARA CONSULTAR DEPENDENCIAS
-- =============================================

CREATE INDEX IF NOT EXISTS
    idx_trabajos_realizados_componente_id

ON public.trabajos_realizados (
    componente_id
);


CREATE INDEX IF NOT EXISTS
    idx_cursos_semestre_curso_id

ON public.cursos_semestre (
    curso_id
);


-- =============================================
-- 2. PROTEGER COMPONENTES CON TRABAJOS
-- =============================================

CREATE OR REPLACE FUNCTION
public.proteger_componente_historico()

RETURNS trigger

LANGUAGE plpgsql

SECURITY INVOKER

SET search_path = ''

AS $function$

BEGIN

    -- Permitir actualizaciones que no
    -- modifiquen los datos economicos.

    IF TG_OP = 'UPDATE' THEN

        IF NEW.cantidad
           IS NOT DISTINCT FROM OLD.cantidad

           AND NEW.monto_unitario
               IS NOT DISTINCT FROM OLD.monto_unitario

        THEN

            RETURN NEW;

        END IF;

    END IF;


    -- Verificar trabajos realizados asociados.

    IF EXISTS (

        SELECT 1

        FROM public.trabajos_realizados tr

        WHERE tr.componente_id = OLD.id

    ) THEN

        RAISE EXCEPTION
            'COMPONENTE_CON_TRABAJOS_REALIZADOS'

        USING ERRCODE = 'P0001';

    END IF;


    IF TG_OP = 'DELETE' THEN

        RETURN OLD;

    END IF;


    RETURN NEW;

END;

$function$;


CREATE TRIGGER
trg_01_proteger_componente_historico

BEFORE UPDATE OR DELETE

ON public.componentes_curso

FOR EACH ROW

EXECUTE FUNCTION
public.proteger_componente_historico();


-- =============================================
-- 3. PROTEGER CREDITOS DE CURSOS CONFIGURADOS
-- =============================================

CREATE OR REPLACE FUNCTION
public.proteger_creditos_curso_economico()

RETURNS trigger

LANGUAGE plpgsql

SECURITY INVOKER

SET search_path = ''

AS $function$

DECLARE

    v_tramo_anterior text;

    v_tramo_nuevo text;

BEGIN

    -- Permitir actualizaciones sin
    -- modificaciones de creditos.

    IF NEW.creditos
       IS NOT DISTINCT FROM OLD.creditos

    THEN

        RETURN NEW;

    END IF;


    -- Si el curso no tiene componentes
    -- economicos, conservar la edicion normal.

    IF NOT EXISTS (

        SELECT 1

        FROM public.cursos_semestre cs

        INNER JOIN public.componentes_curso cc

            ON cc.curso_semestre_id = cs.id

        WHERE cs.curso_id = OLD.id

    ) THEN

        RETURN NEW;

    END IF;


    -- Determinar los tramos tarifarios.

    v_tramo_anterior :=

        public.obtener_tramo_creditos(
            OLD.creditos
        );


    v_tramo_nuevo :=

        public.obtener_tramo_creditos(
            NEW.creditos
        );


    -- Impedir cambios que generen
    -- inconsistencias economicas.

    IF v_tramo_nuevo

       IS DISTINCT FROM v_tramo_anterior

    THEN

        RAISE EXCEPTION
            'CURSO_CON_TRAMO_ECONOMICO_PROTEGIDO'

        USING ERRCODE = 'P0001';

    END IF;


    RETURN NEW;

END;

$function$;


CREATE TRIGGER
trg_proteger_creditos_curso_economico

BEFORE UPDATE OF creditos

ON public.cursos

FOR EACH ROW

EXECUTE FUNCTION
public.proteger_creditos_curso_economico();


-- =============================================
-- 4. PROTEGER RELACION CURSO-SEMESTRE
-- =============================================

CREATE OR REPLACE FUNCTION
public.proteger_curso_semestre_economico()

RETURNS trigger

LANGUAGE plpgsql

SECURITY INVOKER

SET search_path = ''

AS $function$

BEGIN

    -- Permitir cambios administrativos
    -- que no modifiquen las relaciones.

    IF NEW.curso_id
       IS NOT DISTINCT FROM OLD.curso_id

       AND NEW.semestre_id
           IS NOT DISTINCT FROM OLD.semestre_id

    THEN

        RETURN NEW;

    END IF;


    -- Impedir el traslado de cursos
    -- con componentes economicos.

    IF EXISTS (

        SELECT 1

        FROM public.componentes_curso cc

        WHERE cc.curso_semestre_id = OLD.id

    ) THEN

        RAISE EXCEPTION
            'CURSO_SEMESTRE_ECONOMICO_PROTEGIDO'

        USING ERRCODE = 'P0001';

    END IF;


    RETURN NEW;

END;

$function$;


CREATE TRIGGER
trg_proteger_curso_semestre_economico

BEFORE UPDATE OF curso_id, semestre_id

ON public.cursos_semestre

FOR EACH ROW

EXECUTE FUNCTION
public.proteger_curso_semestre_economico();


-- =============================================
-- 5. COORDINAR REGISTRO DE TRABAJOS CON
-- MODIFICACIONES DEL COMPONENTE ECONOMICO
-- =============================================

CREATE OR REPLACE FUNCTION
public.bloquear_componente_por_trabajo()

RETURNS trigger

LANGUAGE plpgsql

SECURITY INVOKER

SET search_path = ''

AS $function$

BEGIN

    -- Conservar la relacion original
    -- del trabajo realizado.

    IF TG_OP = 'UPDATE' THEN

        IF NEW.componente_id
           IS DISTINCT FROM OLD.componente_id

        THEN

            RAISE EXCEPTION
                'COMPONENTE_TRABAJO_NO_MODIFICABLE'

            USING ERRCODE = 'P0001';

        END IF;

    END IF;


    -- Bloquear el componente antes de
    -- validar el registro del trabajo.

    PERFORM 1

    FROM public.componentes_curso cc

    WHERE cc.id = NEW.componente_id

    FOR UPDATE;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'COMPONENTE_NO_ENCONTRADO'

        USING ERRCODE = 'P0001';

    END IF;


    RETURN NEW;

END;

$function$;


CREATE TRIGGER
trg_00_bloquear_componente_por_trabajo

BEFORE INSERT OR UPDATE

ON public.trabajos_realizados

FOR EACH ROW

EXECUTE FUNCTION
public.bloquear_componente_por_trabajo();


-- =============================================
-- 6. PROTEGER PERMISOS DE EJECUCION
-- =============================================

REVOKE ALL

ON FUNCTION public.proteger_componente_historico()

FROM PUBLIC, anon, authenticated;


REVOKE ALL

ON FUNCTION public.proteger_creditos_curso_economico()

FROM PUBLIC, anon, authenticated;


REVOKE ALL

ON FUNCTION public.proteger_curso_semestre_economico()

FROM PUBLIC, anon, authenticated;


REVOKE ALL

ON FUNCTION public.bloquear_componente_por_trabajo()

FROM PUBLIC, anon, authenticated;


GRANT EXECUTE

ON FUNCTION public.proteger_componente_historico()

TO service_role;


GRANT EXECUTE

ON FUNCTION public.proteger_creditos_curso_economico()

TO service_role;


GRANT EXECUTE

ON FUNCTION public.proteger_curso_semestre_economico()

TO service_role;


GRANT EXECUTE

ON FUNCTION public.bloquear_componente_por_trabajo()

TO service_role;


-- =============================================
-- 7. DOCUMENTACION
-- =============================================

COMMENT ON FUNCTION
public.proteger_componente_historico()

IS 'Impide modificar cantidades o eliminar
componentes economicos vinculados a
trabajos realizados.';


COMMENT ON FUNCTION
public.proteger_creditos_curso_economico()

IS 'Impide modificar los creditos de un
curso configurado economicamente cuando
el cambio altera su tramo tarifario.';


COMMENT ON FUNCTION
public.proteger_curso_semestre_economico()

IS 'Impide modificar la relacion del curso
con su semestre cuando existen componentes
economicos registrados.';


COMMENT ON FUNCTION
public.bloquear_componente_por_trabajo()

IS 'Coordina el registro de trabajos realizados
con las modificaciones de componentes
economicos y protege su relacion original.';


COMMIT;
