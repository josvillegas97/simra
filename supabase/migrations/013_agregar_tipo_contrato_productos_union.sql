BEGIN;

INSERT INTO public.tipos_contrato (nombre)
VALUES ('Productos Unión')
ON CONFLICT (nombre) DO NOTHING;

COMMIT;