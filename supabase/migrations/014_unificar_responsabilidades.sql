BEGIN;

-- SIMRA
-- Migracion 014
-- Unificar las responsabilidades principales.

-- 1. Retirar la opcion que ya no se utiliza.

DELETE FROM public.responsabilidades
WHERE principal = 'Creacion de contenido'
AND secundaria = 'Sin responsabilidad secundaria'
AND NOT EXISTS (
    SELECT 1
    FROM public.asignaciones a
    WHERE a.responsabilidad_id = responsabilidades.id
)
AND NOT EXISTS (
    SELECT 1
    FROM public.tarifas t
    WHERE t.responsabilidad_id = responsabilidades.id
);

-- 2. Unificar las responsabilidades principales.
-- Se conservan los identificadores originales.

UPDATE public.responsabilidades
SET principal = 'Elaboracion de materiales academicos'
WHERE principal IN (
    'Creacion de contenido',
    'Silabo'
)
AND secundaria IN (
    'Silabo',
    'MDI',
    'Guia instructiva',
    'Guionizacion',
    'Correccion de estilo',
    'Videos'
);

-- 3. Validar que exista exactamente el catalogo esperado.

DO $$
BEGIN

    IF (
        SELECT COUNT(*)
        FROM public.responsabilidades
    ) <> 6 THEN
        RAISE EXCEPTION
            'El catalogo debe contener exactamente seis responsabilidades.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.responsabilidades
        WHERE principal IS DISTINCT FROM
            'Elaboracion de materiales academicos'
    ) THEN
        RAISE EXCEPTION
            'Existen responsabilidades principales sin unificar.';
    END IF;

    IF (
        SELECT COUNT(DISTINCT secundaria)
        FROM public.responsabilidades
        WHERE secundaria IN (
            'Silabo',
            'MDI',
            'Guia instructiva',
            'Guionizacion',
            'Correccion de estilo',
            'Videos'
        )
    ) <> 6 THEN
        RAISE EXCEPTION
            'El catalogo no contiene los seis materiales esperados.';
    END IF;

END;
$$;

COMMIT;