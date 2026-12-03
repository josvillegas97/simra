BEGIN;

DO $$
DECLARE
    v_asignacion_id uuid;
    v_cantidad integer;
    v_valor integer;
    v_pruebas integer := 0;

BEGIN

    -- Seleccionar una asignacion ficticia.

    SELECT a.id
    INTO v_asignacion_id
    FROM public.asignaciones a
    JOIN public.cursos_semestre cs
        ON cs.id = a.curso_semestre_id
    JOIN public.semestres s
        ON s.id = cs.semestre_id
    WHERE s.codigo = '2090-1'
    ORDER BY a.id
    LIMIT 1;

    IF NOT FOUND THEN
        RAISE EXCEPTION
            'No se encontraron asignaciones TEST';
    END IF;


    -- =============================================
    -- PRUEBAS 1 A 5: VALORES PERMITIDOS
    -- =============================================

    FOREACH v_valor IN ARRAY
        ARRAY[NULL, 1, 4, 8, 99999999]::integer[]
    LOOP

        UPDATE public.asignaciones
        SET cantidad_personalizada = v_valor
        WHERE id = v_asignacion_id;

        SELECT cantidad_personalizada
        INTO v_cantidad
        FROM public.asignaciones
        WHERE id = v_asignacion_id;

        IF v_cantidad IS DISTINCT FROM v_valor THEN

            RAISE EXCEPTION
                'Error guardando cantidad %',
                v_valor;

        END IF;

        v_pruebas := v_pruebas + 1;

        RAISE NOTICE
            'Prueba % correcta: cantidad permitida %',
            v_pruebas,
            v_valor;

    END LOOP;


    -- =============================================
    -- PRUEBAS 6 A 9: VALORES NO PERMITIDOS
    -- =============================================

    FOREACH v_valor IN ARRAY
        ARRAY[0, -1, -100, 100000000]
    LOOP

        BEGIN

            UPDATE public.asignaciones
            SET cantidad_personalizada = v_valor
            WHERE id = v_asignacion_id;

            RAISE EXCEPTION
                'La cantidad invalida % fue aceptada',
                v_valor;

        EXCEPTION

            WHEN check_violation THEN

                v_pruebas := v_pruebas + 1;

                RAISE NOTICE
                    'Prueba % correcta: cantidad rechazada %',
                    v_pruebas,
                    v_valor;

        END;

    END LOOP;


    -- =============================================
    -- PRUEBA 10: RESTABLECER CANTIDAD REFERENCIAL
    -- =============================================

    UPDATE public.asignaciones
    SET cantidad_personalizada = NULL
    WHERE id = v_asignacion_id;

    SELECT cantidad_personalizada
    INTO v_cantidad
    FROM public.asignaciones
    WHERE id = v_asignacion_id;

    IF v_cantidad IS NOT NULL THEN

        RAISE EXCEPTION
            'No se pudo restablecer la cantidad referencial';

    END IF;

    v_pruebas := v_pruebas + 1;

    RAISE NOTICE
        'Prueba % correcta: cantidad referencial restablecida',
        v_pruebas;


    -- =============================================
    -- RESULTADO FINAL
    -- =============================================

    RAISE NOTICE
        'RESULTADO FINAL: % de 10 pruebas correctas',
        v_pruebas;

END;
$$;

ROLLBACK;