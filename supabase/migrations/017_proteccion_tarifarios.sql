
BEGIN;

-- =============================================
-- 1. CAMPO DE PROTECCIÓN HISTÓRICA
-- =============================================

ALTER TABLE public.tarifarios
ADD COLUMN IF NOT EXISTS bloqueado_at
    timestamptz;


-- =============================================
-- 2. PROTEGER TARIFARIOS PREVIAMENTE UTILIZADOS
-- =============================================

UPDATE public.tarifarios tf
SET bloqueado_at = now()
WHERE tf.bloqueado_at IS NULL
AND EXISTS (
    SELECT 1
    FROM public.tarifas t
    INNER JOIN public.componentes_curso cc
        ON cc.tarifa_id = t.id
    WHERE t.tarifario_id = tf.id
);


-- =============================================
-- 3. IMPEDIR EL DESBLOQUEO DEL HISTORIAL
-- =============================================

CREATE OR REPLACE FUNCTION
public.proteger_historial_tarifario()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN

    IF TG_OP = 'DELETE' THEN

        IF OLD.bloqueado_at IS NOT NULL THEN

            RAISE EXCEPTION
                'TARIFARIO_PROTEGIDO'
            USING ERRCODE = 'P0001';

        END IF;

        RETURN OLD;

    END IF;

    IF NEW.id IS DISTINCT FROM OLD.id THEN

        RAISE EXCEPTION
            'IDENTIFICADOR_TARIFARIO_INMUTABLE'
        USING ERRCODE = 'P0001';

    END IF;

    IF OLD.bloqueado_at IS NOT NULL
       AND NEW.bloqueado_at
           IS DISTINCT FROM OLD.bloqueado_at THEN

        RAISE EXCEPTION
            'NO_SE_PUEDE_DESBLOQUEAR_TARIFARIO'
        USING ERRCODE = 'P0001';

    END IF;

    RETURN NEW;

END;
$$;


DROP TRIGGER IF EXISTS
    trg_proteger_historial_tarifario
ON public.tarifarios;

CREATE TRIGGER
    trg_proteger_historial_tarifario
BEFORE UPDATE OR DELETE
ON public.tarifarios
FOR EACH ROW
EXECUTE FUNCTION
    public.proteger_historial_tarifario();


-- =============================================
-- 4. PROTEGER LAS TARIFAS ECONÓMICAS
-- =============================================

CREATE OR REPLACE FUNCTION
public.proteger_tarifas_utilizadas()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE

    v_tarifario_id uuid;

    v_bloqueado_at timestamptz;

BEGIN

    IF TG_OP = 'INSERT' THEN

        v_tarifario_id := NEW.tarifario_id;

    ELSE

        v_tarifario_id := OLD.tarifario_id;

    END IF;


    -- Impedir el traslado de una tarifa existente
    -- hacia otro tarifario.

    IF TG_OP = 'UPDATE' THEN

        IF NEW.tarifario_id
           IS DISTINCT FROM OLD.tarifario_id
           OR NEW.id IS DISTINCT FROM OLD.id THEN

            RAISE EXCEPTION
                'IDENTIDAD_TARIFA_INMUTABLE'
            USING ERRCODE = 'P0001';

        END IF;

    END IF;


    -- Bloquear temporalmente la fila del tarifario
    -- durante la validación.

    SELECT tf.bloqueado_at
    INTO v_bloqueado_at
    FROM public.tarifarios tf
    WHERE tf.id = v_tarifario_id
    FOR UPDATE;

    IF NOT FOUND THEN

        RAISE EXCEPTION
            'TARIFARIO_NO_ENCONTRADO'
        USING ERRCODE = 'P0001';

    END IF;


    -- No permitir cambios económicos
    -- cuando el tarifario ya fue utilizado.

    IF v_bloqueado_at IS NOT NULL THEN

        RAISE EXCEPTION
            'TARIFARIO_PROTEGIDO'
        USING ERRCODE = 'P0001';

    END IF;


    IF TG_OP = 'DELETE' THEN

        RETURN OLD;

    END IF;

    RETURN NEW;

END;
$$;


DROP TRIGGER IF EXISTS
    trg_proteger_tarifas_utilizadas
ON public.tarifas;

CREATE TRIGGER
    trg_proteger_tarifas_utilizadas
BEFORE INSERT OR UPDATE OR DELETE
ON public.tarifas
FOR EACH ROW
EXECUTE FUNCTION
    public.proteger_tarifas_utilizadas();


-- =============================================
-- 5. BLOQUEAR EL TARIFARIO AL UTILIZARLO
-- =============================================

CREATE OR REPLACE FUNCTION
public.bloquear_tarifario_por_uso()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE

    v_tarifario_id uuid;

BEGIN

    SELECT t.tarifario_id
    INTO v_tarifario_id
    FROM public.tarifas t
    WHERE t.id = NEW.tarifa_id;

    IF NOT FOUND THEN

        RAISE EXCEPTION
            'TARIFA_NO_ENCONTRADA'
        USING ERRCODE = 'P0001';

    END IF;


    UPDATE public.tarifarios
    SET bloqueado_at = now()
    WHERE id = v_tarifario_id
    AND bloqueado_at IS NULL;

    RETURN NEW;

END;
$$;


DROP TRIGGER IF EXISTS
    trg_bloquear_tarifario_por_uso
ON public.componentes_curso;

CREATE TRIGGER
    trg_bloquear_tarifario_por_uso
BEFORE INSERT OR UPDATE OF tarifa_id
ON public.componentes_curso
FOR EACH ROW
EXECUTE FUNCTION
    public.bloquear_tarifario_por_uso();


-- =============================================
-- 6. RESTRINGIR EJECUCIÓN DIRECTA
-- =============================================

REVOKE ALL
ON FUNCTION public.proteger_historial_tarifario()
FROM PUBLIC, anon, authenticated;

REVOKE ALL
ON FUNCTION public.proteger_tarifas_utilizadas()
FROM PUBLIC, anon, authenticated;

REVOKE ALL
ON FUNCTION public.bloquear_tarifario_por_uso()
FROM PUBLIC, anon, authenticated;


COMMIT;
