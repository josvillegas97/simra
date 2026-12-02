
BEGIN;


-- =============================================
-- MIGRACION 020
-- ASOCIACION EXCLUSIVA DE TARIFARIOS
-- POR SEMESTRE ACADEMICO
-- =============================================


-- =============================================
-- 1. AGREGAR TARIFARIO AL SEMESTRE
-- =============================================

ALTER TABLE public.semestres

ADD COLUMN tarifario_id uuid;


-- =============================================
-- 2. RELACION CON TARIFARIOS
-- =============================================

ALTER TABLE public.semestres

ADD CONSTRAINT semestres_tarifario_id_fkey

FOREIGN KEY (tarifario_id)

REFERENCES public.tarifarios(id)

ON UPDATE RESTRICT

ON DELETE RESTRICT;


-- =============================================
-- 3. TARIFARIO EXCLUSIVO POR SEMESTRE
-- =============================================

ALTER TABLE public.semestres

ADD CONSTRAINT semestres_tarifario_id_key

UNIQUE (tarifario_id);


-- =============================================
-- 4. DOCUMENTACION
-- =============================================

COMMENT ON COLUMN public.semestres.tarifario_id

IS 'Tarifario economico exclusivo del semestre
academico. Puede permanecer nulo hasta que se
configure el tarifario correspondiente.';


COMMENT ON CONSTRAINT semestres_tarifario_id_fkey

ON public.semestres

IS 'Garantiza que el tarifario asociado al
semestre exista y protege su referencia.';


COMMENT ON CONSTRAINT semestres_tarifario_id_key

ON public.semestres

IS 'Impide que un mismo tarifario sea utilizado
por diferentes semestres academicos.';


COMMIT;
