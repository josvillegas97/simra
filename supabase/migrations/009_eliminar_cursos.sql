BEGIN;

GRANT DELETE ON TABLE public.cursos
TO service_role;

GRANT DELETE ON TABLE public.cursos_semestre
TO service_role;

COMMIT;