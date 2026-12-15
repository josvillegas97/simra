BEGIN;

-- =====================================================
-- SIMRA - MIGRACION 054
-- NOMBRE OPCIONAL DE RECURSOS ACADEMICOS
-- =====================================================

SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '120s';

-- =====================================================
-- 1. PERMITIR RECURSOS SIN NOMBRE
-- =====================================================

ALTER TABLE public.recursos_curso
    ALTER COLUMN nombre DROP NOT NULL;

-- =====================================================
-- 2. DOCUMENTACION
-- =====================================================

COMMENT ON COLUMN public.recursos_curso.nombre
IS 'Nombre opcional del recurso. Se conserva para
compatibilidad con registros historicos. El recurso
se identifica operativamente por su tipo de recurso.';

COMMIT;