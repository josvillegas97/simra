-- =====================================================
-- SIMRA - MIGRACION 058
-- MONITOREO AUTOMATICO Y ENLACES DE RECURSOS
-- =====================================================

BEGIN;

SET LOCAL lock_timeout = '10s';

LOCK TABLE public.cursos_semestre
    IN ACCESS EXCLUSIVE MODE;

LOCK TABLE public.monitoreo_cursos
    IN ACCESS EXCLUSIVE MODE;


-- =====================================================
-- 1. NUEVOS CAMPOS
-- =====================================================

ALTER TABLE public.monitoreo_cursos

    ADD COLUMN recursos_url text,

    ADD COLUMN inicio_automatico boolean
        NOT NULL DEFAULT false;


-- =====================================================
-- 2. VALIDACION DEL ENLACE DE RECURSOS
-- =====================================================

ALTER TABLE public.monitoreo_cursos
    ADD CONSTRAINT monitoreo_cursos_recursos_url_check
    CHECK (
        recursos_url IS NULL
        OR (
            char_length(recursos_url) BETWEEN 1 AND 2048
            AND recursos_url ~* '^https?://[^[:space:]/?#@]+'
            AND recursos_url !~ '[[:space:][:cntrl:]]'
        )
    );


-- =====================================================
-- 3. PROTEGER LOS MONITOREOS AUTOMATICOS MODIFICADOS
-- =====================================================

ALTER TABLE public.monitoreo_cursos
    ADD CONSTRAINT monitoreo_cursos_inicio_automatico_check
    CHECK (
        NOT inicio_automatico
        OR (
            empresa_id IS NULL
            AND di_id IS NULL
            AND estado_mdi_id IS NULL
            AND observacion_monitoreo IS NULL
            AND recursos_url IS NULL
        )
    );


CREATE FUNCTION public.monitoreo_058_confirmar_actividad()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
BEGIN

    -- Una vez modificado el monitoreo, deja de ser
    -- un registro automatico sin configurar.

    NEW.inicio_automatico := false;

    RETURN NEW;

END;
$function$;


CREATE TRIGGER trg_11_monitoreo_confirmar_actividad
BEFORE UPDATE ON public.monitoreo_cursos
FOR EACH ROW
EXECUTE FUNCTION public.monitoreo_058_confirmar_actividad();


-- =====================================================
-- 4. PROTEGER LA ELIMINACION DEL MONITOREO
-- =====================================================

CREATE FUNCTION public.monitoreo_058_proteger_eliminacion()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
BEGIN

    -- Solo permitir eliminar un registro automatico
    -- sin configurar como consecuencia de eliminar
    -- su curso-semestre.

    IF OLD.inicio_automatico
        AND pg_catalog.pg_trigger_depth() > 1

        AND NOT EXISTS (
            SELECT 1
            FROM public.cursos_semestre cs
            WHERE cs.id = OLD.curso_semestre_id
        )

        AND NOT EXISTS (
            SELECT 1
            FROM public.monitoreo_unidades u
            WHERE u.monitoreo_curso_id = OLD.id
        )

        AND NOT EXISTS (
            SELECT 1
            FROM public.monitoreo_sesiones s
            WHERE s.monitoreo_curso_id = OLD.id
        )

    THEN

        RETURN OLD;

    END IF;

    RAISE EXCEPTION
        'REGISTRO_MONITOREO_NO_ELIMINABLE';

END;
$function$;


-- Sustituir exclusivamente el trigger de eliminacion
-- de monitoreo_cursos.
-- Los demas triggers de proteccion se mantienen.

DROP TRIGGER trg_monitoreo_no_borrar
ON public.monitoreo_cursos;


CREATE TRIGGER trg_monitoreo_no_borrar
BEFORE DELETE ON public.monitoreo_cursos
FOR EACH ROW
EXECUTE FUNCTION public.monitoreo_058_proteger_eliminacion();


-- La eliminacion del curso-semestre solo arrastrara
-- un monitoreo cuando el trigger anterior lo permita.

ALTER TABLE public.monitoreo_cursos
    DROP CONSTRAINT monitoreo_cursos_curso_semestre_id_fkey,

    ADD CONSTRAINT monitoreo_cursos_curso_semestre_id_fkey
    FOREIGN KEY (curso_semestre_id)
    REFERENCES public.cursos_semestre(id)
    ON DELETE CASCADE;


-- =====================================================
-- 5. INICIAR MONITOREO AUTOMATICAMENTE
-- =====================================================

CREATE FUNCTION public.monitoreo_058_inicio_automatico()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
BEGIN

    INSERT INTO public.monitoreo_cursos (
        curso_semestre_id,
        inicio_automatico
    )
    VALUES (
        NEW.id,
        true
    )
    ON CONFLICT (curso_semestre_id)
    DO NOTHING;

    RETURN NEW;

END;
$function$;


CREATE TRIGGER trg_monitoreo_058_inicio_automatico
AFTER INSERT ON public.cursos_semestre
FOR EACH ROW
EXECUTE FUNCTION public.monitoreo_058_inicio_automatico();


-- =====================================================
-- 6. RESTRINGIR FUNCIONES NUEVAS
-- =====================================================

REVOKE ALL ON FUNCTION
    public.monitoreo_058_confirmar_actividad()
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION
    public.monitoreo_058_proteger_eliminacion()
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION
    public.monitoreo_058_inicio_automatico()
FROM PUBLIC, anon, authenticated;


GRANT EXECUTE ON FUNCTION
    public.monitoreo_058_confirmar_actividad()
TO service_role;

GRANT EXECUTE ON FUNCTION
    public.monitoreo_058_proteger_eliminacion()
TO service_role;

GRANT EXECUTE ON FUNCTION
    public.monitoreo_058_inicio_automatico()
TO service_role;


-- =====================================================
-- 7. INICIAR MONITOREOS FALTANTES
-- =====================================================

INSERT INTO public.monitoreo_cursos (
    curso_semestre_id,
    inicio_automatico
)
SELECT
    cs.id,
    true
FROM public.cursos_semestre cs
WHERE NOT EXISTS (
    SELECT 1
    FROM public.monitoreo_cursos mc
    WHERE mc.curso_semestre_id = cs.id
)
ON CONFLICT (curso_semestre_id)
DO NOTHING;


-- =====================================================
-- 8. VERIFICAR INTEGRIDAD
-- =====================================================

DO $$
BEGIN

    IF EXISTS (
        SELECT 1
        FROM public.cursos_semestre cs
        WHERE NOT EXISTS (
            SELECT 1
            FROM public.monitoreo_cursos mc
            WHERE mc.curso_semestre_id = cs.id
        )
    ) THEN

        RAISE EXCEPTION
            'EXISTEN_CURSOS_SIN_MONITOREO';

    END IF;

END;
$$;

COMMIT;