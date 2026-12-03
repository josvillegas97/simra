BEGIN;

-- =============================================
-- MIGRACION 034
-- DESACTIVAR CONFIGURACION ECONOMICA MANUAL
-- =============================================


-- =============================================
-- 1. RETIRAR PERMISOS DE ESCRITURA DIRECTA
-- =============================================

REVOKE INSERT, UPDATE, DELETE

ON TABLE public.componentes_curso

FROM PUBLIC, anon, authenticated, service_role;


-- Mantener permisos de consulta.

GRANT SELECT

ON TABLE public.componentes_curso

TO service_role;


-- =============================================
-- 2. DESACTIVAR RPC INDIVIDUAL MANUAL
-- =============================================

REVOKE EXECUTE

ON FUNCTION
public.guardar_costos_curso_transaccional(
    uuid,
    uuid,
    jsonb
)

FROM PUBLIC, anon, authenticated, service_role;


-- =============================================
-- 3. DESACTIVAR RPC MASIVA MANUAL
-- =============================================

REVOKE EXECUTE

ON FUNCTION
public.configurar_costos_cursos_masivo(
    uuid,
    uuid,
    uuid[],
    jsonb
)

FROM PUBLIC, anon, authenticated, service_role;


-- =============================================
-- 4. CONSERVAR SINCRONIZACION AUTOMATICA
-- =============================================

REVOKE EXECUTE

ON FUNCTION
public.sincronizar_costos_desde_asignaciones(uuid)

FROM PUBLIC, anon, authenticated;


GRANT EXECUTE

ON FUNCTION
public.sincronizar_costos_desde_asignaciones(uuid)

TO service_role;


-- =============================================
-- 5. DOCUMENTACION
-- =============================================

COMMENT ON TABLE public.componentes_curso

IS 'Componentes economicos derivados de las
asignaciones docentes. Su configuracion se
realiza mediante sincronizacion automatica.
La aplicacion dispone de acceso de solo lectura.';


COMMENT ON FUNCTION
public.guardar_costos_curso_transaccional(
    uuid,
    uuid,
    jsonb
)

IS 'Funcion interna de guardado economico
transaccional. Utilizada por la sincronizacion
automatica desde asignaciones. No disponible
para configuracion manual desde la aplicacion.';


COMMENT ON FUNCTION
public.configurar_costos_cursos_masivo(
    uuid,
    uuid,
    uuid[],
    jsonb
)

IS 'Funcion historica de configuracion
economica masiva. Deshabilitada para la
aplicacion desde la migracion 034.';


COMMIT;