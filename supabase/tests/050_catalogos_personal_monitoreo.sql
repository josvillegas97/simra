DO $block$
DECLARE

    v_tabla text;
    v_rol text;
    v_id uuid;
    v_codigo text;
    v_correcto boolean;

    v_resultados jsonb := '[]'::jsonb;
    v_prueba jsonb;

    v_total integer;
    v_pass integer;
    v_fail integer;

BEGIN

    -- =========================================
    -- 1. ESTRUCTURA, RLS Y PERMISOS
    -- 35 PRUEBAS
    -- =========================================

    FOREACH v_tabla IN ARRAY ARRAY[
        'empresas_recursos',
        'disenadores_instruccionales',
        'responsables_ti',
        'estados_mdi',
        'estados_recurso',
        'disenadores',
        'tipos_recurso'
    ]
    LOOP

        v_resultados := v_resultados ||
            jsonb_build_object(
                'prueba',
                'Tabla existente: ' || v_tabla,
                'ok',
                to_regclass(
                    'public.' || v_tabla
                ) IS NOT NULL
            );

        SELECT EXISTS (
            SELECT 1
            FROM pg_class c
            JOIN pg_namespace n
                ON n.oid = c.relnamespace
            WHERE n.nspname = 'public'
              AND c.relname = v_tabla
              AND c.relrowsecurity
        )
        INTO v_correcto;

        v_resultados := v_resultados ||
            jsonb_build_object(
                'prueba',
                'RLS habilitado: ' || v_tabla,
                'ok', v_correcto
            );

        FOREACH v_rol IN ARRAY ARRAY[
            'anon',
            'authenticated'
        ]
        LOOP

            SELECT NOT EXISTS (
                SELECT 1
                FROM unnest(
                    ARRAY[
                        'SELECT',
                        'INSERT',
                        'UPDATE',
                        'DELETE',
                        'TRUNCATE',
                        'REFERENCES',
                        'TRIGGER'
                    ]
                ) AS permisos(permiso)
                WHERE has_table_privilege(
                    v_rol,
                    'public.' || v_tabla,
                    permisos.permiso
                )
            )
            INTO v_correcto;

            v_resultados := v_resultados ||
                jsonb_build_object(
                    'prueba',
                    'Acceso bloqueado: ' ||
                    v_rol || ' / ' || v_tabla,
                    'ok', v_correcto
                );

        END LOOP;

        SELECT
            has_table_privilege(
                'service_role',
                'public.' || v_tabla,
                'SELECT'
            )
            AND has_table_privilege(
                'service_role',
                'public.' || v_tabla,
                'INSERT'
            )
            AND has_table_privilege(
                'service_role',
                'public.' || v_tabla,
                'UPDATE'
            )
            AND NOT has_table_privilege(
                'service_role',
                'public.' || v_tabla,
                'DELETE'
            )
            AND NOT has_table_privilege(
                'service_role',
                'public.' || v_tabla,
                'TRUNCATE'
            )
        INTO v_correcto;

        v_resultados := v_resultados ||
            jsonb_build_object(
                'prueba',
                'Permisos service_role: ' || v_tabla,
                'ok', v_correcto
            );

    END LOOP;


    -- =========================================
    -- 2. CATALOGOS INICIALES
    -- 4 PRUEBAS
    -- =========================================

    SELECT COUNT(*) = 4
    INTO v_correcto
    FROM public.estados_mdi
    WHERE codigo IN (
        'pendiente',
        'en_proceso',
        'por_validar',
        'terminado'
    );

    v_resultados := v_resultados ||
        jsonb_build_object(
            'prueba', 'Cuatro estados MDI',
            'ok', v_correcto
        );


    SELECT COUNT(*) = 8
    INTO v_correcto
    FROM public.estados_recurso
    WHERE codigo IN (
        'sin_materiales',
        'en_cola',
        'maquetacion',
        'disenando',
        'por_revisar',
        'observado',
        'aprobado',
        'implementado'
    );

    v_resultados := v_resultados ||
        jsonb_build_object(
            'prueba', 'Ocho estados de recursos',
            'ok', v_correcto
        );


    SELECT COUNT(*) = 4
    INTO v_correcto
    FROM public.tipos_recurso
    WHERE nombre IN (
        'Ebook',
        'Rise',
        'PPT',
        'Video'
    );

    v_resultados := v_resultados ||
        jsonb_build_object(
            'prueba', 'Cuatro tipos de recursos',
            'ok', v_correcto
        );


    SELECT COUNT(*) = 0
    INTO v_correcto
    FROM public.estados_recurso
    WHERE codigo = 'evaluacion'
       OR lower(nombre) IN (
           'evaluacion',
           'evaluación'
       );

    v_resultados := v_resultados ||
        jsonb_build_object(
            'prueba',
            'Evaluacion no es estado de recurso',
            'ok', v_correcto
        );


    -- =========================================
    -- SUBTRANSACCION DE PRUEBAS CON ESCRITURA
    -- TODOS LOS CAMBIOS SERAN REVERTIDOS
    -- =========================================

    BEGIN

        -- =====================================
        -- 3. VALIDACIONES EMP
        -- 4 PRUEBAS
        -- =====================================

        v_codigo :=
            'TEST_' ||
            upper(
                left(
                    replace(
                        gen_random_uuid()::text,
                        '-',
                        ''
                    ),
                    12
                )
            );

        INSERT INTO public.empresas_recursos (
            codigo,
            nombre
        )
        VALUES (
            v_codigo,
            'Empresa ' || v_codigo
        )
        RETURNING id INTO v_id;

        v_resultados := v_resultados ||
            jsonb_build_object(
                'prueba', 'Registrar empresa',
                'ok', v_id IS NOT NULL
            );


        BEGIN

            INSERT INTO public.empresas_recursos (
                codigo,
                nombre
            )
            VALUES (
                v_codigo,
                'Empresa duplicada ' || v_codigo
            );

            v_correcto := false;

        EXCEPTION
            WHEN unique_violation THEN
                v_correcto := true;
        END;

        v_resultados := v_resultados ||
            jsonb_build_object(
                'prueba',
                'Codigo EMP duplicado bloqueado',
                'ok', v_correcto
            );


        UPDATE public.empresas_recursos
        SET activo = false
        WHERE id = v_id;

        SELECT NOT activo
        INTO v_correcto
        FROM public.empresas_recursos
        WHERE id = v_id;

        v_resultados := v_resultados ||
            jsonb_build_object(
                'prueba', 'Desactivar empresa',
                'ok', v_correcto
            );


        BEGIN

            DELETE FROM public.empresas_recursos
            WHERE id = v_id;

            v_correcto := false;

        EXCEPTION
            WHEN raise_exception THEN

                v_correcto :=
                    SQLERRM =
                    'CATALOGO_MONITOREO_NO_ELIMINABLE';

        END;

        v_resultados := v_resultados ||
            jsonb_build_object(
                'prueba',
                'Eliminar empresa bloqueado',
                'ok', v_correcto
            );


        -- =====================================
        -- 4. VALIDACIONES DE PERSONAL
        -- 7 PRUEBAS
        -- =====================================

        INSERT INTO
            public.disenadores_instruccionales (
                nombres,
                apellidos
            )
        VALUES (
            'DI',
            'Prueba temporal'
        )
        RETURNING id INTO v_id;

        v_resultados := v_resultados ||
            jsonb_build_object(
                'prueba', 'Registrar DI',
                'ok', v_id IS NOT NULL
            );


        INSERT INTO public.responsables_ti (
            nombres,
            apellidos
        )
        VALUES (
            'TI',
            'Prueba temporal'
        )
        RETURNING id INTO v_id;

        v_resultados := v_resultados ||
            jsonb_build_object(
                'prueba', 'Registrar TI',
                'ok', v_id IS NOT NULL
            );


        INSERT INTO public.disenadores (
            nombres,
            apellidos,
            tipo_personal
        )
        VALUES (
            'Disenador',
            'Interno temporal',
            'Interno'
        )
        RETURNING id INTO v_id;

        v_resultados := v_resultados ||
            jsonb_build_object(
                'prueba',
                'Registrar disenador interno',
                'ok', v_id IS NOT NULL
            );


        INSERT INTO public.disenadores (
            nombres,
            apellidos,
            tipo_personal
        )
        VALUES (
            'Disenador',
            'Externo temporal',
            'Externo'
        );

        v_resultados := v_resultados ||
            jsonb_build_object(
                'prueba',
                'Registrar disenador externo',
                'ok', FOUND
            );


        BEGIN

            INSERT INTO public.disenadores (
                nombres,
                apellidos,
                tipo_personal
            )
            VALUES (
                'Disenador',
                'Tipo incorrecto',
                'Invalido'
            );

            v_correcto := false;

        EXCEPTION
            WHEN check_violation THEN
                v_correcto := true;
        END;

        v_resultados := v_resultados ||
            jsonb_build_object(
                'prueba',
                'Tipo de personal invalido bloqueado',
                'ok', v_correcto
            );


        BEGIN

            INSERT INTO public.disenadores (
                nombres,
                apellidos
            )
            VALUES (
                'Disenador',
                'Sin clasificacion'
            );

            v_correcto := false;

        EXCEPTION
            WHEN raise_exception THEN

                v_correcto :=
                    SQLERRM =
                    'TIPO_PERSONAL_DISENADOR_REQUERIDO';

        END;

        v_resultados := v_resultados ||
            jsonb_build_object(
                'prueba',
                'Disenador sin tipo bloqueado',
                'ok', v_correcto
            );


        UPDATE public.disenadores
        SET activo = false
        WHERE id = v_id;

        SELECT NOT activo
        INTO v_correcto
        FROM public.disenadores
        WHERE id = v_id;

        v_resultados := v_resultados ||
            jsonb_build_object(
                'prueba', 'Desactivar disenador',
                'ok', v_correcto
            );


        -- =====================================
        -- 5. PROTECCION DE ESTADOS
        -- 4 PRUEBAS
        -- =====================================

        BEGIN

            UPDATE public.estados_recurso
            SET codigo = 'codigo_modificado'
            WHERE codigo = 'aprobado';

            v_correcto := false;

        EXCEPTION
            WHEN raise_exception THEN

                v_correcto :=
                    SQLERRM =
                    'CODIGO_ESTADO_MONITOREO_INMUTABLE';

        END;

        v_resultados := v_resultados ||
            jsonb_build_object(
                'prueba',
                'Codigo de estado protegido',
                'ok', v_correcto
            );


        BEGIN

            UPDATE public.estados_recurso
            SET activo = false
            WHERE codigo = 'aprobado';

            v_correcto := false;

        EXCEPTION
            WHEN check_violation THEN
                v_correcto := true;
        END;

        v_resultados := v_resultados ||
            jsonb_build_object(
                'prueba',
                'Estado Aprobado protegido',
                'ok', v_correcto
            );


        BEGIN

            UPDATE public.estados_recurso
            SET activo = false
            WHERE codigo = 'implementado';

            v_correcto := false;

        EXCEPTION
            WHEN check_violation THEN
                v_correcto := true;
        END;

        v_resultados := v_resultados ||
            jsonb_build_object(
                'prueba',
                'Estado Implementado protegido',
                'ok', v_correcto
            );


        BEGIN

            UPDATE public.estados_mdi
            SET color = 'color-invalido'
            WHERE codigo = 'pendiente';

            v_correcto := false;

        EXCEPTION
            WHEN check_violation THEN
                v_correcto := true;
        END;

        v_resultados := v_resultados ||
            jsonb_build_object(
                'prueba',
                'Color invalido bloqueado',
                'ok', v_correcto
            );


        -- =====================================
        -- REVERTIR TODAS LAS ESCRITURAS
        -- =====================================

        RAISE EXCEPTION USING
            ERRCODE = 'P9050',
            MESSAGE = 'ROLLBACK_PRUEBAS_MONITOREO';

    EXCEPTION

        WHEN SQLSTATE 'P9050' THEN

            IF SQLERRM <>
                'ROLLBACK_PRUEBAS_MONITOREO'
            THEN
                RAISE;
            END IF;

            RAISE NOTICE
                'Registros temporales revertidos correctamente';

    END;


    -- =========================================
    -- 6. CALCULAR RESULTADOS
    -- =========================================

    SELECT
        COUNT(*),

        COUNT(*) FILTER (
            WHERE (r->>'ok')::boolean IS TRUE
        ),

        COUNT(*) FILTER (
            WHERE (r->>'ok')::boolean IS NOT TRUE
        )

    INTO
        v_total,
        v_pass,
        v_fail

    FROM jsonb_array_elements(
        v_resultados
    ) AS elementos(r);


    -- =========================================
    -- 7. MOSTRAR RESULTADOS INDIVIDUALES
    -- =========================================

    FOR v_prueba IN
        SELECT value
        FROM jsonb_array_elements(v_resultados)
    LOOP

        RAISE NOTICE '%: %',
            CASE
                WHEN
                    (v_prueba->>'ok')::boolean
                    IS TRUE
                THEN 'PASS'
                ELSE 'FAIL'
            END,
            v_prueba->>'prueba';

    END LOOP;


    RAISE NOTICE '================================';
    RAISE NOTICE 'MIGRACION 050 - MONITOREO';
    RAISE NOTICE '================================';
    RAISE NOTICE 'TOTAL: %', v_total;
    RAISE NOTICE 'PASS: %', v_pass;
    RAISE NOTICE 'FAIL: %', v_fail;
    RAISE NOTICE '================================';


    -- =========================================
    -- 8. VALIDACION FINAL OBLIGATORIA
    -- =========================================

    IF v_fail <> 0 OR v_total <> 54 THEN

        RAISE EXCEPTION
            'PRUEBAS MONITOREO: TOTAL %, PASS %, FAIL %. Detalle: %',
            v_total,
            v_pass,
            v_fail,
            v_resultados;

    END IF;

END;
$block$;