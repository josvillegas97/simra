-- SIMRA - Migracion 005
-- Correccion preventiva del trigger de desembolsos

BEGIN;

DROP TRIGGER validar_desembolso
ON public.desembolsos;

CREATE TRIGGER validar_desembolso
AFTER INSERT
ON public.desembolsos
FOR EACH ROW
EXECUTE FUNCTION public.validar_desembolso();

COMMIT;