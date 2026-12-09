DO $block$
DECLARE
    v_tabla text;
    v_datos jsonb;
    v_id uuid;
    v_registro jsonb;
    v_actualizado jsonb;
    v_codigo text;
    v_total integer := 0;
    v_pass integer := 0;
    v_resultados jsonb := '[]'::jsonb;
    v_prueba jsonb;
    v_correcto boolean;
BEGIN

    v_codigo := 'TEST_' || upper(
        left(
            replace(gen_random_uuid()::text, '-', ''),
            12
        )
    );

    -- Subtransaccion: todas las escrituras
    -- realizadas aqui seran revertidas.

    BEGIN

        FOR v_tabla, v_datos IN
            SELECT *
            FROM (
                VALUES
                (
                    'empresas_recursos',
                    jsonb_build_object(
                        'codigo', v_codigo,
                        'nombre', 'Empresa ' || v_codigo
                    )
                ),
                (
                    'disenadores_instruccionales',
                    jsonb_build_object(
                        'nombres', 'DI',
                        'apellidos', v_codigo
                    )
                ),
                (
                    'disenadores',
                    jsonb_build_object(
                        'nombres', 'Disenador',
                        'apellidos', v_codigo,
                        'tipo_personal', 'Interno'
                    )
                ),
                (
                    'responsables_ti',
                    jsonb_build_object(
                        'nombres', 'TI',
                        'apellidos', v_codigo
                    )
                ),
                (
                    'tipos_recurso',
                    jsonb_build_object(
                        'nombre', v_codigo,
                        'orden', 100
                    )
                ),
                (
                    'estados_mdi',
                    jsonb_build_object(
                        'codigo', lower(v_codigo),
                        'nombre', v_codigo,
                        'color', '#64748b',
                        'orden', 100
                    )
                ),
                (
                    'estados_recurso',
                    jsonb_build_object(
                        'codigo', lower(v_codigo),
                        'nombre', v_codigo,
                        'color', '#64748b',
                        'orden', 100
                    )
                )
            ) AS catalogos(tabla, datos)

        LOOP

            -- =================================
            -- 1. CREAR REGISTRO
            -- =================================

            IF v_tabla = 'empresas_recursos' THEN

                INSERT INTO public.empresas_recursos (
                    codigo, nombre
                )
                VALUES (
                    v_datos->>'codigo',
                    v_datos->>'nombre'
                )
                RETURNING id INTO v_id;

            ELSIF v_tabla = 'disenadores' THEN

                INSERT INTO public.disenadores (
                    nombres, apellidos, tipo_personal
                )
                VALUES (
                    v_datos->>'nombres',
                    v_datos->>'apellidos',
                    v_datos->>'tipo_personal'
                )
                RETURNING id INTO v_id;

            ELSIF v_tabla IN (
                'disenadores_instruccionales',
                'responsables_ti'
            ) THEN

                EXECUTE format(
                    'INSERT INTO public.%I
                     (nombres, apellidos)
                     VALUES ($1, $2)
                     RETURNING id',
                    v_tabla
                )
                INTO v_id
                USING
                    v_datos->>'nombres',
                    v_datos->>'apellidos';

            ELSIF v_tabla = 'tipos_recurso' THEN

                INSERT INTO public.tipos_recurso (
                    nombre, orden
                )
                VALUES (
                    v_datos->>'nombre',
                    (v_datos->>'orden')::integer
                )
                RETURNING id INTO v_id;

            ELSE

                EXECUTE format(
                    'INSERT INTO public.%I
                     (codigo, nombre, color, orden)
                     VALUES ($1, $2, $3, $4)
                     RETURNING id',
                    v_tabla
                )
                INTO v_id
                USING
                    v_datos->>'codigo',
                    v_datos->>'nombre',
                    v_datos->>'color',
                    (v_datos->>'orden')::integer;

            END IF;

            v_resultados := v_resultados ||
                jsonb_build_object(
                    'prueba', v_tabla || ': crear',
                    'ok', v_id IS NOT NULL
                );

            -- =================================
            -- 2. CONSULTAR REGISTRO
            -- =================================

            EXECUTE format(
                'SELECT to_jsonb(t)
                 FROM public.%I t
                 WHERE id = $1',
                v_tabla
            )
            INTO v_registro
            USING v_id;

            v_resultados := v_resultados ||
                jsonb_build_object(
                    'prueba', v_tabla || ': consultar',
                    'ok',
                    v_registro IS NOT NULL
                    AND v_registro @> v_datos
                    AND (v_registro->>'activo')::boolean
                );

            -- =================================
            -- 3. EDITAR REGISTRO
            -- =================================

            IF v_tabla IN (
                'disenadores',
                'disenadores_instruccionales',
                'responsables_ti'
            ) THEN

                EXECUTE format(
                    'UPDATE public.%I
                     SET nombres = $1
                     WHERE id = $2',
                    v_tabla
                )
                USING 'Personal actualizado', v_id;

            ELSE

                EXECUTE format(
                    'UPDATE public.%I
                     SET nombre = $1
                     WHERE id = $2',
                    v_tabla
                )
                USING v_codigo || '_EDITADO', v_id;

            END IF;

            EXECUTE format(
                'SELECT to_jsonb(t)
                 FROM public.%I t
                 WHERE id = $1',
                v_tabla
            )
            INTO v_actualizado
            USING v_id;

            IF v_tabla IN (
                'disenadores',
                'disenadores_instruccionales',
                'responsables_ti'
            ) THEN
                v_correcto :=
                    v_actualizado->>'nombres'
                    = 'Personal actualizado';
            ELSE
                v_correcto :=
                    v_actualizado->>'nombre'
                    = v_codigo || '_EDITADO';
            END IF;

            v_resultados := v_resultados ||
                jsonb_build_object(
                    'prueba', v_tabla || ': editar',
                    'ok', v_correcto
                );

            -- =================================
            -- 4. DESACTIVAR REGISTRO
            -- =================================

            EXECUTE format(
                'UPDATE public.%I
                 SET activo = false
                 WHERE id = $1
                 RETURNING NOT activo',
                v_tabla
            )
            INTO v_correcto
            USING v_id;

            v_resultados := v_resultados ||
                jsonb_build_object(
                    'prueba', v_tabla || ': desactivar',
                    'ok', v_correcto
                );

            -- =================================
            -- 5. REACTIVAR REGISTRO
            -- =================================

            EXECUTE format(
                'UPDATE public.%I
                 SET activo = true
                 WHERE id = $1
                 RETURNING activo',
                v_tabla
            )
            INTO v_correcto
            USING v_id;

            v_resultados := v_resultados ||
                jsonb_build_object(
                    'prueba', v_tabla || ': reactivar',
                    'ok', v_correcto
                );

        END LOOP;

        -- =====================================
        -- REVERTIR TODOS LOS REGISTROS DE PRUEBA
        -- =====================================

        RAISE EXCEPTION USING
            ERRCODE = 'P9051',
            MESSAGE = 'ROLLBACK_ESCRITURAS_MONITOREO';

    EXCEPTION
        WHEN SQLSTATE 'P9051' THEN

            IF SQLERRM <>
                'ROLLBACK_ESCRITURAS_MONITOREO'
            THEN
                RAISE;
            END IF;

            RAISE NOTICE
                'Escrituras de prueba revertidas';

    END;

    -- =========================================
    -- RESULTADOS
    -- =========================================

    FOR v_prueba IN
        SELECT value
        FROM jsonb_array_elements(v_resultados)
    LOOP

        v_total := v_total + 1;

        IF (v_prueba->>'ok')::boolean IS TRUE
        THEN

            v_pass := v_pass + 1;

            RAISE NOTICE 'PASS: %',
                v_prueba->>'prueba';

        ELSE

            RAISE NOTICE 'FAIL: %',
                v_prueba->>'prueba';

        END IF;

    END LOOP;

    RAISE NOTICE '========================';
    RAISE NOTICE 'TOTAL: %', v_total;
    RAISE NOTICE 'PASS: %', v_pass;
    RAISE NOTICE 'FAIL: %', v_total - v_pass;
    RAISE NOTICE '========================';

    IF v_total <> 35 OR v_pass <> 35 THEN

        RAISE EXCEPTION
            'TOTAL %, PASS %, FAIL %. Detalle: %',
            v_total,
            v_pass,
            v_total - v_pass,
            v_resultados;

    END IF;

END;
$block$;