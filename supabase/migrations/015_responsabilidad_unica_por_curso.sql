-- =====================================================
-- SIMRA
-- Migración 015
-- Responsabilidad única por curso y semestre
-- =====================================================

BEGIN;

-- 1. Verificar que no existan asignaciones duplicadas.

DO $$
BEGIN

    IF EXISTS (
        SELECT 1
        FROM public.asignaciones
        GROUP BY
            curso_semestre_id,
            responsabilidad_id
        HAVING COUNT(*) > 1
    ) THEN

        RAISE EXCEPTION
            'Existen responsabilidades duplicadas por curso y semestre. Corrija los registros antes de continuar.';

    END IF;

END;
$$;

-- 2. Incorporar la nueva restricción de unicidad.

ALTER TABLE public.asignaciones
ADD CONSTRAINT asignaciones_curso_responsabilidad_unique
UNIQUE (
    curso_semestre_id,
    responsabilidad_id
);

-- 3. Documentar la regla de negocio.

COMMENT ON CONSTRAINT asignaciones_curso_responsabilidad_unique
ON public.asignaciones
IS 'Cada responsabilidad académica solo puede asignarse una vez por curso y semestre, independientemente del docente y tipo de contrato.';

COMMIT;