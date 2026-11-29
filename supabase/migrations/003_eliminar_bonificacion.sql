-- SIMRA - Migracion 003
-- Eliminacion del concepto de bonificacion docente
-- Fecha: 2026-11-29

BEGIN;

-- Verificar que no existan bonificaciones registradas
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM public.remuneraciones
        WHERE bonificacion <> 0
    ) THEN
        RAISE EXCEPTION
            'Existen bonificaciones registradas. Revisar antes de eliminar.';
    END IF;
END;
$$;

-- Eliminar la columna bonificacion
ALTER TABLE public.remuneraciones
DROP COLUMN bonificacion;

-- Documentar el significado del monto
COMMENT ON COLUMN public.remuneraciones.monto IS
'Importe correspondiente al trabajo realizado por el docente, sin bonificaciones adicionales.';

COMMIT;