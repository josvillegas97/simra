BEGIN;

-- =============================================
-- MIGRACION 035
-- ADECUACION DE TRABAJOS REALIZADOS
-- =============================================

-- 1. Permitir el bloqueo interno del componente
-- sin devolver permisos de escritura directa.

ALTER FUNCTION
    public.bloquear_componente_por_trabajo()

SECURITY DEFINER;


-- 2. Mantener una configuracion segura.

ALTER FUNCTION
    public.bloquear_componente_por_trabajo()

SET search_path = '';


-- 3. Restringir permisos de ejecucion.

REVOKE ALL

ON FUNCTION
    public.bloquear_componente_por_trabajo()

FROM PUBLIC, anon, authenticated;


GRANT EXECUTE

ON FUNCTION
    public.bloquear_componente_por_trabajo()

TO service_role;


-- 4. Documentar la funcion.

COMMENT ON FUNCTION
    public.bloquear_componente_por_trabajo()

IS 'Bloquea internamente el componente economico
antes de registrar o actualizar un trabajo realizado,
sin otorgar permisos de escritura directa sobre
componentes_curso a la aplicacion.';


COMMIT;