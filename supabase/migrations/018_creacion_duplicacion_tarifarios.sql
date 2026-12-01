
BEGIN;

-- =============================================
-- 1. CREAR O DUPLICAR TARIFARIOS
-- =============================================

CREATE OR REPLACE FUNCTION
public.crear_tarifario_transaccional(
    p_nombre text,
    p_tarifario_origen_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE

    v_nombre text;

    v_tarifario_id uuid;

BEGIN

    -- Normalizar el nombre.

    v_nombre := btrim(
        coalesce(p_nombre, '')
    );


    -- Validar el nombre.

    IF char_length(v_nombre) < 3
       OR char_length(v_nombre) > 120 THEN

        RAISE EXCEPTION
            'NOMBRE_TARIFARIO_INVALIDO'
        USING ERRCODE = 'P0001';

    END IF;


    -- Validar el tarifario de origen
    -- cuando se solicita una duplicación.

    IF p_tarifario_origen_id IS NOT NULL THEN

        PERFORM 1
        FROM public.tarifarios
        WHERE id = p_tarifario_origen_id
        FOR UPDATE;

        IF NOT FOUND THEN

            RAISE EXCEPTION
                'TARIFARIO_ORIGEN_NO_ENCONTRADO'
            USING ERRCODE = 'P0001';

        END IF;

    END IF;


    -- Crear el nuevo tarifario.

    INSERT INTO public.tarifarios (
        nombre
    )
    VALUES (
        v_nombre
    )
    RETURNING id
    INTO v_tarifario_id;


    -- Copiar las tarifas del origen,
    -- cuando corresponda.

    IF p_tarifario_origen_id IS NOT NULL THEN

        INSERT INTO public.tarifas (
            tarifario_id,
            responsabilidad_id,
            tramo,
            monto_unitario,
            cantidad_referencia
        )
        SELECT
            v_tarifario_id,
            t.responsabilidad_id,
            t.tramo,
            t.monto_unitario,
            t.cantidad_referencia

        FROM public.tarifas t

        WHERE t.tarifario_id =
            p_tarifario_origen_id;

    END IF;


    -- Devolver el identificador creado.

    RETURN v_tarifario_id;

END;
$$;


-- =============================================
-- 2. RESTRINGIR LOS PERMISOS DE EJECUCIÓN
-- =============================================

REVOKE ALL
ON FUNCTION public.crear_tarifario_transaccional(
    text,
    uuid
)
FROM PUBLIC, anon, authenticated;


GRANT EXECUTE
ON FUNCTION public.crear_tarifario_transaccional(
    text,
    uuid
)
TO service_role;


COMMIT;
