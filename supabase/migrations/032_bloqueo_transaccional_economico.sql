BEGIN;

-- =============================================
-- MIGRACION 032
-- BLOQUEO TRANSACCIONAL ECONOMICO
-- =============================================


-- =============================================
-- 1. FUNCION CENTRAL DE BLOQUEO
-- =============================================

CREATE OR REPLACE FUNCTION
public.adquirir_bloqueo_economico()

RETURNS void

LANGUAGE plpgsql

SECURITY INVOKER

SET search_path = ''

AS $function$

BEGIN

    PERFORM pg_catalog.pg_advisory_xact_lock(
        736421,
        1
    );

END;

$function$;


-- =============================================
-- 2. FUNCION PARA TRIGGERS DE SENTENCIA
-- =============================================

CREATE OR REPLACE FUNCTION
public.bloquear_operacion_economica()

RETURNS trigger

LANGUAGE plpgsql

SECURITY INVOKER

SET search_path = ''

AS $function$

BEGIN

    PERFORM public.adquirir_bloqueo_economico();

    RETURN NULL;

END;

$function$;


-- =============================================
-- 3. PROTEGER PERMISOS
-- =============================================

REVOKE ALL

ON FUNCTION
public.adquirir_bloqueo_economico()

FROM PUBLIC, anon, authenticated;


GRANT EXECUTE

ON FUNCTION
public.adquirir_bloqueo_economico()

TO service_role;


REVOKE ALL

ON FUNCTION
public.bloquear_operacion_economica()

FROM PUBLIC, anon, authenticated;


GRANT EXECUTE

ON FUNCTION
public.bloquear_operacion_economica()

TO service_role;


-- =============================================
-- 4. BLOQUEO DE ASIGNACIONES
-- =============================================

CREATE TRIGGER
trg_00_bloqueo_economico_sentencia

BEFORE INSERT OR UPDATE OR DELETE

ON public.asignaciones

FOR EACH STATEMENT

EXECUTE FUNCTION
public.bloquear_operacion_economica();


-- =============================================
-- 5. BLOQUEO DE SEMESTRES
-- =============================================

CREATE TRIGGER
trg_00_bloqueo_economico_sentencia

BEFORE INSERT OR UPDATE OR DELETE

ON public.semestres

FOR EACH STATEMENT

EXECUTE FUNCTION
public.bloquear_operacion_economica();


-- =============================================
-- 6. BLOQUEO DE COMPONENTES ECONOMICOS
-- =============================================

CREATE TRIGGER
trg_00_bloqueo_economico_sentencia

BEFORE INSERT OR UPDATE OR DELETE

ON public.componentes_curso

FOR EACH STATEMENT

EXECUTE FUNCTION
public.bloquear_operacion_economica();


-- =============================================
-- 7. BLOQUEO DE TRABAJOS REALIZADOS
-- =============================================

CREATE TRIGGER
trg_00_bloqueo_economico_sentencia

BEFORE INSERT OR UPDATE OR DELETE

ON public.trabajos_realizados

FOR EACH STATEMENT

EXECUTE FUNCTION
public.bloquear_operacion_economica();


-- =============================================
-- 8. BLOQUEO DE CURSOS
-- =============================================

CREATE TRIGGER
trg_00_bloqueo_economico_sentencia

BEFORE INSERT OR UPDATE OR DELETE

ON public.cursos

FOR EACH STATEMENT

EXECUTE FUNCTION
public.bloquear_operacion_economica();


-- =============================================
-- 9. BLOQUEO DE CURSOS POR SEMESTRE
-- =============================================

CREATE TRIGGER
trg_00_bloqueo_economico_sentencia

BEFORE INSERT OR UPDATE OR DELETE

ON public.cursos_semestre

FOR EACH STATEMENT

EXECUTE FUNCTION
public.bloquear_operacion_economica();


-- =============================================
-- 10. BLOQUEO DE TARIFARIOS
-- =============================================

CREATE TRIGGER
trg_00_bloqueo_economico_sentencia

BEFORE INSERT OR UPDATE OR DELETE

ON public.tarifarios

FOR EACH STATEMENT

EXECUTE FUNCTION
public.bloquear_operacion_economica();


-- =============================================
-- 11. BLOQUEO DE TARIFAS
-- =============================================

CREATE TRIGGER
trg_00_bloqueo_economico_sentencia

BEFORE INSERT OR UPDATE OR DELETE

ON public.tarifas

FOR EACH STATEMENT

EXECUTE FUNCTION
public.bloquear_operacion_economica();


-- =============================================
-- 12. DOCUMENTACION
-- =============================================

COMMENT ON FUNCTION
public.adquirir_bloqueo_economico()

IS 'Adquiere un bloqueo consultivo transaccional
compartido por las operaciones economicas de SIMRA.
El bloqueo se libera al finalizar la transaccion.';


COMMENT ON FUNCTION
public.bloquear_operacion_economica()

IS 'Adquiere el bloqueo economico antes de
ejecutar sentencias de modificacion sobre
las tablas involucradas en la integridad economica.';


COMMIT;