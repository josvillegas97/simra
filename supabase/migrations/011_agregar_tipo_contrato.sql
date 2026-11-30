BEGIN;

INSERT INTO public.tipos_contrato (nombre)
VALUES ('Contratado')
ON CONFLICT (nombre) DO NOTHING;

COMMIT;