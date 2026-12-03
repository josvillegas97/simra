BEGIN;

-- =============================================
-- REGULARIZACION DE CANTIDADES HISTORICAS
-- EXCLUSIVO PARA SIMRA-TEST
-- =============================================

DO $$
DECLARE
    v_total integer;
    v_actualizados integer;

BEGIN

    -- Verificar entorno de pruebas.

    IF NOT EXISTS (
        SELECT 1
        FROM public.semestres
        WHERE codigo = '2090-1'
    )
    OR EXISTS (
        SELECT 1
        FROM public.semestres
        WHERE codigo NOT IN ('2090-1', '2090-2')
    ) THEN

        RAISE EXCEPTION
            'Este script es exclusivo de SIMRA-TEST';

    END IF;


    -- Verificar asignaciones con trabajos realizados.

    SELECT COUNT(DISTINCT a.id)
    INTO v_total
    FROM public.asignaciones a
    JOIN public.trabajos_realizados tr
        ON tr.asignacion_id = a.id;

    IF v_total <> 3 THEN

        RAISE EXCEPTION
            'Se esperaban 3 asignaciones historicas';

    END IF;


    -- Verificar correspondencia historica.

    IF EXISTS (
        SELECT 1
        FROM public.trabajos_realizados tr
        JOIN public.asignaciones a
            ON a.id = tr.asignacion_id
        JOIN public.componentes_curso cc
            ON cc.id = tr.componente_id
        JOIN public.tarifas t
            ON t.id = cc.tarifa_id
        WHERE cc.curso_semestre_id
            IS DISTINCT FROM a.curso_semestre_id
        OR t.responsabilidad_id
            IS DISTINCT FROM a.responsabilidad_id
        OR cc.cantidad <= 0
        OR cc.cantidad <> trunc(cc.cantidad)
        OR cc.cantidad > 99999999
    ) THEN

        RAISE EXCEPTION
            'Existen componentes historicos inconsistentes';

    END IF;


    -- Impedir cantidades historicas ambiguas.

    IF EXISTS (
        SELECT tr.asignacion_id
        FROM public.trabajos_realizados tr
        GROUP BY tr.asignacion_id
        HAVING COUNT(DISTINCT tr.componente_id) > 1
    ) THEN

        RAISE EXCEPTION
            'Una asignacion tiene varios componentes historicos';

    END IF;


    -- Recuperar cantidades historicas.

    WITH cantidades_historicas AS (
        SELECT DISTINCT
            a.id AS asignacion_id,

            CASE
                WHEN cc.cantidad = t.cantidad_referencia
                    THEN NULL::integer
                ELSE cc.cantidad::integer
            END AS cantidad_personalizada

        FROM public.asignaciones a

        JOIN public.trabajos_realizados tr
            ON tr.asignacion_id = a.id

        JOIN public.componentes_curso cc
            ON cc.id = tr.componente_id

        JOIN public.tarifas t
            ON t.id = cc.tarifa_id
    )

    UPDATE public.asignaciones a

    SET cantidad_personalizada =
        h.cantidad_personalizada

    FROM cantidades_historicas h

    WHERE a.id = h.asignacion_id

    AND a.cantidad_personalizada
        IS DISTINCT FROM h.cantidad_personalizada;


    GET DIAGNOSTICS v_actualizados = ROW_COUNT;


    -- Verificar consistencia final.

    IF EXISTS (
        SELECT 1
        FROM public.asignaciones a
        JOIN public.trabajos_realizados tr
            ON tr.asignacion_id = a.id
        JOIN public.componentes_curso cc
            ON cc.id = tr.componente_id
        JOIN public.tarifas t
            ON t.id = cc.tarifa_id
        WHERE COALESCE(
            a.cantidad_personalizada,
            t.cantidad_referencia
        ) IS DISTINCT FROM cc.cantidad
    ) THEN

        RAISE EXCEPTION
            'La regularizacion historica es inconsistente';

    END IF;


    RAISE NOTICE
        'Asignaciones historicas verificadas: %',
        v_total;

    RAISE NOTICE
        'Asignaciones actualizadas: %',
        v_actualizados;

END;
$$;

COMMIT;