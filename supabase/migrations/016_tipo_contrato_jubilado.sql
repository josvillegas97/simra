-- =====================================================
-- SIMRA
-- Migración 016
-- Incorporación del tipo de contrato Jubilado
-- =====================================================

BEGIN;

INSERT INTO public.tipos_contrato (nombre)
SELECT 'Jubilado'
WHERE NOT EXISTS (
    SELECT 1
    FROM public.tipos_contrato
    WHERE LOWER(TRIM(nombre)) = 'jubilado'
);

COMMIT;