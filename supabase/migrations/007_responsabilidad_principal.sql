BEGIN;

INSERT INTO public.responsabilidades (
    principal,
    secundaria
)
VALUES (
    'Creacion de contenido',
    'Sin responsabilidad secundaria'
)
ON CONFLICT (principal, secundaria)
DO NOTHING;

COMMIT;