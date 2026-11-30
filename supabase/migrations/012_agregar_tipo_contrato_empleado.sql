BEGIN;

INSERT INTO public.tipos_contrato (nombre)
VALUES ('Empleado')
ON CONFLICT (nombre) DO NOTHING;

COMMIT;