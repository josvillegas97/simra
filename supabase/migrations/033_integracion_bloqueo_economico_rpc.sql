BEGIN;

-- =============================================
-- MIGRACION 033
-- INTEGRACION DEL BLOQUEO ECONOMICO EN LAS RPC
-- =============================================

DO $migration$

DECLARE

    v_firma text;

    v_funcion regprocedure;

    v_definicion text;

    v_nueva_definicion text;

    v_total integer := 0;

BEGIN

    FOREACH v_firma IN ARRAY ARRAY[

        'public.crear_tarifario_transaccional(text,uuid)',

        'public.guardar_tarifas_transaccional(uuid,jsonb)',

        'public.guardar_costos_curso_transaccional(uuid,uuid,jsonb)',

        'public.configurar_costos_cursos_masivo(uuid,uuid,uuid[],jsonb)',

        'public.sincronizar_costos_desde_asignaciones(uuid)'

    ]

    LOOP

        -- Verificar que exista la funcion.

        v_funcion :=
            pg_catalog.to_regprocedure(v_firma);

        IF v_funcion IS NULL THEN

            RAISE EXCEPTION
                'FUNCION_NO_ENCONTRADA: %',
                v_firma;

        END IF;


        -- Recuperar su definicion completa.

        v_definicion :=
            pg_catalog.pg_get_functiondef(
                v_funcion
            );


        -- Impedir modificaciones duplicadas.

        IF strpos(

            v_definicion,

            'PERFORM public.adquirir_bloqueo_economico();'

        ) > 0 THEN

            RAISE EXCEPTION
                'BLOQUEO_YA_INTEGRADO: %',
                v_firma;

        END IF;


        -- Incorporar el bloqueo inmediatamente
        -- despues del primer BEGIN independiente.

        v_nueva_definicion := regexp_replace(

            v_definicion,

            '(^|\n)([ \t]*BEGIN[ \t]*)(\r?\n)',

            E'\\1\\2\\3\n'
            || E'    PERFORM public.adquirir_bloqueo_economico();\n',

            'i'

        );


        -- Verificar que se haya modificado
        -- correctamente la definicion.

        IF v_nueva_definicion = v_definicion

        OR strpos(

            v_nueva_definicion,

            'PERFORM public.adquirir_bloqueo_economico();'

        ) = 0 THEN

            RAISE EXCEPTION
                'NO_SE_PUDO_INTEGRAR_BLOQUEO: %',
                v_firma;

        END IF;


        -- Actualizar la funcion conservando
        -- su firma, configuracion y permisos.

        EXECUTE v_nueva_definicion;


        v_total := v_total + 1;


        RAISE NOTICE
            'Bloqueo integrado: %',
            v_firma;

    END LOOP;


    IF v_total <> 5 THEN

        RAISE EXCEPTION
            'TOTAL_FUNCIONES_INCORRECTO: %',
            v_total;

    END IF;


    RAISE NOTICE
        'RESULTADO FINAL: % de 5 funciones actualizadas',
        v_total;

END;

$migration$;

COMMIT;