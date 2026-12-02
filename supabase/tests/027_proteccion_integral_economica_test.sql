
-- =====================================================
-- SIMRA - PRUEBAS DE PROTECCION INTEGRAL ECONOMICA
-- ETAPA 16.5.8.3.C.5.3
-- EJECUTAR EXCLUSIVAMENTE EN SIMRA-TEST
-- TODAS LAS OPERACIONES SE REVIERTEN
-- =====================================================

BEGIN;

DO $$
DECLARE

    v_semestre_1 uuid;
    v_semestre_2 uuid;

    v_tarifario_1 uuid;
    v_tarifario_2 uuid;
    v_tarifario_base uuid;
    v_tarifario_copia uuid;

    v_tarifa_protegida uuid;
    v_tarifa_editable uuid;

    v_responsabilidad_id uuid;

    v_curso_01 uuid;
    v_curso_03 uuid;
    v_curso_05 uuid;
    v_curso_07 uuid;

    v_cs_01 uuid;
    v_cs_07 uuid;

    v_componente_01 uuid;
    v_componente_03 uuid;

    v_trabajo_id uuid;
    v_asignacion_id uuid;

    v_costo numeric;

    v_estado_inicial jsonb;
    v_estado_final jsonb;

    v_prueba record;

    v_rechazado boolean;
    v_mensaje text;
    v_sqlstate text;

    v_conformes integer := 0;
    v_total integer := 0;

BEGIN

    -- =================================================
    -- 1. VALIDACIONES DE SEGURIDAD
    -- =================================================

    IF (SELECT COUNT(*) FROM public.semestres) <> 2
       OR (SELECT COUNT(*) FROM public.cursos) <> 12
       OR (SELECT COUNT(*) FROM public.cursos_semestre) <> 12
       OR (SELECT COUNT(*) FROM public.docentes) <> 3
       OR (SELECT COUNT(*) FROM public.tarifarios) <> 3
       OR (SELECT COUNT(*) FROM public.tarifas) <> 54
       OR (SELECT COUNT(*) FROM public.componentes_curso) <> 18
       OR (SELECT COUNT(*) FROM public.asignaciones) <> 3
       OR (SELECT COUNT(*) FROM public.trabajos_realizados) <> 3
       OR EXISTS (SELECT 1 FROM public.remuneraciones)
       OR EXISTS (SELECT 1 FROM public.desembolsos)
    THEN
        RAISE EXCEPTION
            'SEGURIDAD: Los registros TEST no coinciden.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.semestres
        WHERE codigo NOT IN ('2090-1', '2090-2')
    ) OR EXISTS (
        SELECT 1
        FROM public.cursos
        WHERE nombre NOT LIKE 'TEST - Curso %'
    ) OR EXISTS (
        SELECT 1
        FROM public.docentes
        WHERE nombres NOT LIKE 'Docente TEST %'
           OR apellidos <> 'Ficticio'
    ) THEN
        RAISE EXCEPTION
            'SEGURIDAD: Se detectaron registros ajenos a TEST.';
    END IF;

    SELECT COALESCE(
        SUM(cantidad * monto_unitario),
        0
    )
    INTO v_costo
    FROM public.componentes_curso;

    IF v_costo <> 14160.00 THEN
        RAISE EXCEPTION
            'El costo inicial no coincide: %',
            v_costo;
    END IF;

    -- =================================================
    -- 2. OBTENER IDENTIFICADORES REALES DE TEST
    -- =================================================

    SELECT id, tarifario_id
    INTO STRICT v_semestre_1, v_tarifario_1
    FROM public.semestres
    WHERE codigo = '2090-1';

    SELECT id, tarifario_id
    INTO STRICT v_semestre_2, v_tarifario_2
    FROM public.semestres
    WHERE codigo = '2090-2';

    SELECT id
    INTO STRICT v_tarifario_base
    FROM public.tarifarios
    WHERE nombre = 'Tarifario inicial SIMRA'
      AND bloqueado_at IS NULL;

    IF NOT EXISTS (
        SELECT 1
        FROM public.tarifarios
        WHERE id = v_tarifario_1
          AND nombre = 'Tarifario TEST 2090-1'
          AND bloqueado_at IS NOT NULL
    ) THEN
        RAISE EXCEPTION
            'El tarifario 2090-1 no esta protegido.';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.tarifarios
        WHERE id = v_tarifario_2
          AND nombre = 'Tarifario TEST 2090-2'
          AND bloqueado_at IS NULL
    ) THEN
        RAISE EXCEPTION
            'El tarifario 2090-2 no esta disponible.';
    END IF;

    SELECT id
    INTO STRICT v_responsabilidad_id
    FROM public.responsabilidades
    WHERE principal =
        'Elaboracion de materiales academicos'
      AND secundaria = 'Videos';

    SELECT id
    INTO STRICT v_tarifa_protegida
    FROM public.tarifas
    WHERE tarifario_id = v_tarifario_1
      AND responsabilidad_id = v_responsabilidad_id
      AND tramo = 'hasta_2';

    SELECT id
    INTO STRICT v_tarifa_editable
    FROM public.tarifas
    WHERE tarifario_id = v_tarifario_2
      AND responsabilidad_id = v_responsabilidad_id
      AND tramo = 'hasta_2';

    SELECT id INTO STRICT v_curso_01
    FROM public.cursos
    WHERE nombre = 'TEST - Curso 01'
      AND creditos = 1;

    SELECT id INTO STRICT v_curso_03
    FROM public.cursos
    WHERE nombre = 'TEST - Curso 03'
      AND creditos = 3;

    SELECT id INTO STRICT v_curso_05
    FROM public.cursos
    WHERE nombre = 'TEST - Curso 05'
      AND creditos = 6;

    SELECT id INTO STRICT v_curso_07
    FROM public.cursos
    WHERE nombre = 'TEST - Curso 07'
      AND creditos = 1;

    SELECT id INTO STRICT v_cs_01
    FROM public.cursos_semestre
    WHERE curso_id = v_curso_01
      AND semestre_id = v_semestre_1;

    SELECT id INTO STRICT v_cs_07
    FROM public.cursos_semestre
    WHERE curso_id = v_curso_07
      AND semestre_id = v_semestre_2;

    SELECT cc.id
    INTO STRICT v_componente_01
    FROM public.componentes_curso cc
    WHERE cc.curso_semestre_id = v_cs_01
      AND cc.tarifa_id = v_tarifa_protegida;

    SELECT tr.id, tr.asignacion_id
    INTO STRICT v_trabajo_id, v_asignacion_id
    FROM public.trabajos_realizados tr
    WHERE tr.componente_id = v_componente_01;

    SELECT cc.id
    INTO STRICT v_componente_03
    FROM public.componentes_curso cc

    INNER JOIN public.cursos_semestre cs
        ON cs.id = cc.curso_semestre_id

    INNER JOIN public.tarifas ta
        ON ta.id = cc.tarifa_id

    INNER JOIN public.responsabilidades r
        ON r.id = ta.responsabilidad_id

    WHERE cs.curso_id = v_curso_03
      AND cs.semestre_id = v_semestre_1
      AND r.principal =
          'Elaboracion de materiales academicos'
      AND r.secundaria = 'MDI';

    -- =================================================
    -- 3. CAPTURAR EL ESTADO INICIAL
    -- =================================================

    SELECT jsonb_build_object(

        'semestres',
        (SELECT jsonb_agg(to_jsonb(s) ORDER BY s.id)
         FROM public.semestres s),

        'cursos',
        (SELECT jsonb_agg(to_jsonb(c) ORDER BY c.id)
         FROM public.cursos c),

        'cursos_semestre',
        (SELECT jsonb_agg(to_jsonb(cs) ORDER BY cs.id)
         FROM public.cursos_semestre cs),

        'tarifarios',
        (SELECT jsonb_agg(to_jsonb(t) ORDER BY t.id)
         FROM public.tarifarios t),

        'tarifas',
        (SELECT jsonb_agg(to_jsonb(ta) ORDER BY ta.id)
         FROM public.tarifas ta),

        'componentes',
        (SELECT jsonb_agg(to_jsonb(cc) ORDER BY cc.id)
         FROM public.componentes_curso cc),

        'asignaciones',
        (SELECT jsonb_agg(to_jsonb(a) ORDER BY a.id)
         FROM public.asignaciones a),

        'trabajos',
        (SELECT jsonb_agg(to_jsonb(tr) ORDER BY tr.id)
         FROM public.trabajos_realizados tr),

        'remuneraciones',
        (SELECT jsonb_agg(to_jsonb(r) ORDER BY r.id)
         FROM public.remuneraciones r),

        'desembolsos',
        (SELECT jsonb_agg(to_jsonb(d) ORDER BY d.id)
         FROM public.desembolsos d)

    )
    INTO v_estado_inicial;

    -- =================================================
    -- 4. OPERACIONES PROHIBIDAS
    -- =================================================

    FOR v_prueba IN

        SELECT *
        FROM (
            VALUES

            (
                '01 - Modificar precio protegido',
                format(
                    'UPDATE public.tarifas
                     SET monto_unitario = monto_unitario + 1
                     WHERE id = %L',
                    v_tarifa_protegida
                ),
                'TARIFARIO_PROTEGIDO'
            ),

            (
                '02 - Modificar cantidad referencial protegida',
                format(
                    'UPDATE public.tarifas
                     SET cantidad_referencia =
                         cantidad_referencia + 1
                     WHERE id = %L',
                    v_tarifa_protegida
                ),
                'TARIFARIO_PROTEGIDO'
            ),

            (
                '03 - Eliminar tarifa protegida',
                format(
                    'DELETE FROM public.tarifas
                     WHERE id = %L',
                    v_tarifa_protegida
                ),
                'TARIFARIO_PROTEGIDO'
            ),

            (
                '04 - Insertar tarifa en tarifario protegido',
                format(
                    'INSERT INTO public.tarifas (
                        tarifario_id,
                        responsabilidad_id,
                        tramo,
                        monto_unitario,
                        cantidad_referencia
                     )
                     VALUES (%L, %L, %L, 150, 4)',
                    v_tarifario_1,
                    v_responsabilidad_id,
                    'hasta_2'
                ),
                'TARIFARIO_PROTEGIDO'
            ),

            (
    '05 - Quitar bloqueo historico',
    format(
        'UPDATE public.tarifarios
         SET bloqueado_at = NULL
         WHERE id = %L',
        v_tarifario_1
    ),
    'NO_SE_PUEDE_DESBLOQUEAR_TARIFARIO'
),

            (
                '06 - Eliminar tarifario protegido',
                format(
                    'DELETE FROM public.tarifarios
                     WHERE id = %L',
                    v_tarifario_1
                ),
                'TARIFARIO_PROTEGIDO'
            ),

            (
                '10 - Retirar tarifario del semestre protegido',
                format(
                    'UPDATE public.semestres
                     SET tarifario_id = NULL
                     WHERE id = %L',
                    v_semestre_1
                ),
                'TARIFARIO_SEMESTRE_PROTEGIDO'
            ),

            (
                '11 - Reemplazar tarifario del semestre protegido',
                format(
                    'UPDATE public.semestres
                     SET tarifario_id = %L
                     WHERE id = %L',
                    v_tarifario_base,
                    v_semestre_1
                ),
                'TARIFARIO_SEMESTRE_PROTEGIDO'
            ),

            (
                '12 - Asociar tarifario protegido a otro semestre',
                format(
                    'UPDATE public.semestres
                     SET tarifario_id = %L
                     WHERE id = %L',
                    v_tarifario_1,
                    v_semestre_2
                ),
                'TARIFARIO_PROTEGIDO_NO_ASOCIABLE'
            ),

            (
                '15 - Cambiar creditos de 1 a 3',
                format(
                    'UPDATE public.cursos
                     SET creditos = 3
                     WHERE id = %L',
                    v_curso_01
                ),
                'CURSO_CON_TRAMO_ECONOMICO_PROTEGIDO'
            ),

            (
                '16 - Cambiar creditos de 3 a 6',
                format(
                    'UPDATE public.cursos
                     SET creditos = 6
                     WHERE id = %L',
                    v_curso_03
                ),
                'CURSO_CON_TRAMO_ECONOMICO_PROTEGIDO'
            ),

            (
                '17 - Cambiar creditos de 6 a 5',
                format(
                    'UPDATE public.cursos
                     SET creditos = 5
                     WHERE id = %L',
                    v_curso_05
                ),
                'CURSO_CON_TRAMO_ECONOMICO_PROTEGIDO'
            ),

            (
                '20 - Trasladar curso configurado',
                format(
                    'UPDATE public.cursos_semestre
                     SET semestre_id = %L
                     WHERE id = %L',
                    v_semestre_2,
                    v_cs_01
                ),
                'CURSO_SEMESTRE_ECONOMICO_PROTEGIDO'
            ),

            (
                '21 - Reemplazar curso academico configurado',
                format(
                    'UPDATE public.cursos_semestre
                     SET curso_id = %L
                     WHERE id = %L',
                    v_curso_07,
                    v_cs_01
                ),
                'CURSO_SEMESTRE_ECONOMICO_PROTEGIDO'
            ),

            (
                '23 - Cambiar componente de trabajo realizado',
                format(
                    'UPDATE public.trabajos_realizados
                     SET componente_id = %L
                     WHERE id = %L',
                    v_componente_03,
                    v_trabajo_id
                ),
                'COMPONENTE_TRABAJO_NO_MODIFICABLE'
            ),

            (
                '24 - Eliminar asignacion con trabajos',
                format(
                    'DELETE FROM public.asignaciones
                     WHERE id = %L',
                    v_asignacion_id
                ),
                NULL::text
            )

        ) AS pruebas (
            nombre,
            sentencia,
            error_esperado
        )

    LOOP

        v_total := v_total + 1;
        v_rechazado := false;
        v_mensaje := NULL;
        v_sqlstate := NULL;

        BEGIN

            EXECUTE v_prueba.sentencia;

        EXCEPTION
            WHEN OTHERS THEN

                v_rechazado := true;

                GET STACKED DIAGNOSTICS
                    v_mensaje = MESSAGE_TEXT,
                    v_sqlstate = RETURNED_SQLSTATE;

        END;

        IF NOT v_rechazado THEN
            RAISE EXCEPTION
                'NO CONFORME: % fue permitida.',
                v_prueba.nombre;
        END IF;

        IF v_prueba.error_esperado IS NOT NULL THEN

            IF v_sqlstate <> 'P0001'
               OR v_mensaje IS DISTINCT FROM
                  v_prueba.error_esperado
            THEN

                RAISE EXCEPTION
                    'NO CONFORME: %. Esperado: %. Recibido: % [%]',
                    v_prueba.nombre,
                    v_prueba.error_esperado,
                    v_mensaje,
                    v_sqlstate;

            END IF;

        ELSE

            -- Para la asignacion no asumimos el texto
            -- exacto de la funcion de proteccion.

            IF v_sqlstate <> 'P0001'
               OR v_mensaje !~*
                  '(trabajo|remuneraci|asignaci)'
            THEN

                RAISE EXCEPTION
                    'NO CONFORME: %. Error inesperado: % [%]',
                    v_prueba.nombre,
                    v_mensaje,
                    v_sqlstate;

            END IF;

        END IF;

        v_conformes := v_conformes + 1;

        RAISE NOTICE
            'CONFORME: % | %',
            v_prueba.nombre,
            v_mensaje;

    END LOOP;

    -- =================================================
    -- 5. OPERACIONES PERMITIDAS
    -- =================================================
    -- Cada operacion se ejecuta dentro de una
    -- subtransaccion que se revierte deliberadamente.
    -- =================================================

    FOR v_prueba IN

        SELECT *
        FROM (
            VALUES

            (
                '07 - Renombrar tarifario protegido',
                format(
                    'UPDATE public.tarifarios
                     SET nombre = %L
                     WHERE id = %L',
                    'TEST - Nombre temporal',
                    v_tarifario_1
                ),
                format(
                    'SELECT EXISTS (
                        SELECT 1
                        FROM public.tarifarios
                        WHERE id = %L
                          AND nombre = %L
                          AND bloqueado_at IS NOT NULL
                     )',
                    v_tarifario_1,
                    'TEST - Nombre temporal'
                )
            ),

            (
                '09 - Modificar tarifa sin proteccion',
                format(
                    'UPDATE public.tarifas
                     SET monto_unitario = 175
                     WHERE id = %L',
                    v_tarifa_editable
                ),
                format(
                    'SELECT EXISTS (
                        SELECT 1
                        FROM public.tarifas
                        WHERE id = %L
                          AND monto_unitario = 175
                     )',
                    v_tarifa_editable
                )
            ),

            (
                '13 - Conservar tarifario asociado',
                format(
                    'UPDATE public.semestres
                     SET tarifario_id = %L
                     WHERE id = %L',
                    v_tarifario_1,
                    v_semestre_1
                ),
                format(
                    'SELECT EXISTS (
                        SELECT 1
                        FROM public.semestres
                        WHERE id = %L
                          AND tarifario_id = %L
                     )',
                    v_semestre_1,
                    v_tarifario_1
                )
            ),

            (
                '14 - Cambiar tarifario sin componentes',
                format(
                    'UPDATE public.semestres
                     SET tarifario_id = %L
                     WHERE id = %L',
                    v_tarifario_base,
                    v_semestre_2
                ),
                format(
                    'SELECT EXISTS (
                        SELECT 1
                        FROM public.semestres
                        WHERE id = %L
                          AND tarifario_id = %L
                     )',
                    v_semestre_2,
                    v_tarifario_base
                )
            ),

            (
                '18 - Cambiar creditos dentro del tramo',
                format(
                    'UPDATE public.cursos
                     SET creditos = 2
                     WHERE id = %L',
                    v_curso_01
                ),
                format(
                    'SELECT EXISTS (
                        SELECT 1
                        FROM public.cursos
                        WHERE id = %L
                          AND creditos = 2
                          AND public.obtener_tramo_creditos(
                              creditos
                          ) = %L
                     )',
                    v_curso_01,
                    'hasta_2'
                )
            ),

            (
                '19 - Cambiar tramo de curso sin componentes',
                format(
                    'UPDATE public.cursos
                     SET creditos = 6
                     WHERE id = %L',
                    v_curso_07
                ),
                format(
                    'SELECT EXISTS (
                        SELECT 1
                        FROM public.cursos
                        WHERE id = %L
                          AND creditos = 6
                     )',
                    v_curso_07
                )
            ),

            (
                '22 - Trasladar curso sin componentes',
                format(
                    'UPDATE public.cursos_semestre
                     SET semestre_id = %L
                     WHERE id = %L',
                    v_semestre_1,
                    v_cs_07
                ),
                format(
                    'SELECT EXISTS (
                        SELECT 1
                        FROM public.cursos_semestre
                        WHERE id = %L
                          AND semestre_id = %L
                     )',
                    v_cs_07,
                    v_semestre_1
                )
            )

        ) AS pruebas (
            nombre,
            sentencia,
            verificacion
        )

    LOOP

        v_total := v_total + 1;

        BEGIN

            EXECUTE v_prueba.sentencia;

            EXECUTE v_prueba.verificacion
            INTO v_rechazado;

            IF v_rechazado IS DISTINCT FROM true THEN

                RAISE EXCEPTION
                    'La operacion permitida no se aplico.';

            END IF;

            RAISE EXCEPTION
                USING
                    ERRCODE = 'ZX001',
                    MESSAGE = 'REVERTIR_PRUEBA_PERMITIDA';

        EXCEPTION

            WHEN SQLSTATE 'ZX001' THEN

                v_conformes := v_conformes + 1;

                RAISE NOTICE
                    'CONFORME: % | Permitida y revertida',
                    v_prueba.nombre;

            WHEN OTHERS THEN

                GET STACKED DIAGNOSTICS
                    v_mensaje = MESSAGE_TEXT,
                    v_sqlstate = RETURNED_SQLSTATE;

                RAISE EXCEPTION
                    'NO CONFORME: %. Error: % [%]',
                    v_prueba.nombre,
                    v_mensaje,
                    v_sqlstate;

        END;

    END LOOP;

    -- =================================================
    -- 6. DUPLICAR TARIFARIO HISTORICO
    -- =================================================

    v_total := v_total + 1;

    BEGIN

        v_tarifario_copia :=
            public.crear_tarifario_transaccional(
                'Tarifario TEST - Copia temporal',
                v_tarifario_1
            );

        IF v_tarifario_copia = v_tarifario_1 THEN
            RAISE EXCEPTION
                'La copia conserva el identificador original.';
        END IF;

        IF NOT EXISTS (
            SELECT 1
            FROM public.tarifarios
            WHERE id = v_tarifario_copia
              AND bloqueado_at IS NULL
        ) THEN
            RAISE EXCEPTION
                'La copia no esta disponible para edicion.';
        END IF;

        IF (
            SELECT COUNT(*)
            FROM public.tarifas
            WHERE tarifario_id = v_tarifario_copia
        ) <> 18 THEN
            RAISE EXCEPTION
                'La copia no contiene las 18 tarifas.';
        END IF;

        IF EXISTS (

            (
                SELECT
                    responsabilidad_id,
                    tramo,
                    monto_unitario,
                    cantidad_referencia
                FROM public.tarifas
                WHERE tarifario_id = v_tarifario_1
            )

            EXCEPT

            (
                SELECT
                    responsabilidad_id,
                    tramo,
                    monto_unitario,
                    cantidad_referencia
                FROM public.tarifas
                WHERE tarifario_id = v_tarifario_copia
            )

        ) THEN

            RAISE EXCEPTION
                'Las tarifas duplicadas no coinciden.';

        END IF;

        RAISE EXCEPTION
            USING
                ERRCODE = 'ZX001',
                MESSAGE = 'REVERTIR_DUPLICACION';

    EXCEPTION

        WHEN SQLSTATE 'ZX001' THEN

            v_conformes := v_conformes + 1;

            RAISE NOTICE
                'CONFORME: 08 - Duplicar tarifario protegido';

        WHEN OTHERS THEN

            GET STACKED DIAGNOSTICS
                v_mensaje = MESSAGE_TEXT,
                v_sqlstate = RETURNED_SQLSTATE;

            RAISE EXCEPTION
                'NO CONFORME: Duplicacion. Error: % [%]',
                v_mensaje,
                v_sqlstate;

    END;

    -- =================================================
    -- 7. VERIFICAR ESTADO FINAL COMPLETO
    -- =================================================

    SELECT jsonb_build_object(

        'semestres',
        (SELECT jsonb_agg(to_jsonb(s) ORDER BY s.id)
         FROM public.semestres s),

        'cursos',
        (SELECT jsonb_agg(to_jsonb(c) ORDER BY c.id)
         FROM public.cursos c),

        'cursos_semestre',
        (SELECT jsonb_agg(to_jsonb(cs) ORDER BY cs.id)
         FROM public.cursos_semestre cs),

        'tarifarios',
        (SELECT jsonb_agg(to_jsonb(t) ORDER BY t.id)
         FROM public.tarifarios t),

        'tarifas',
        (SELECT jsonb_agg(to_jsonb(ta) ORDER BY ta.id)
         FROM public.tarifas ta),

        'componentes',
        (SELECT jsonb_agg(to_jsonb(cc) ORDER BY cc.id)
         FROM public.componentes_curso cc),

        'asignaciones',
        (SELECT jsonb_agg(to_jsonb(a) ORDER BY a.id)
         FROM public.asignaciones a),

        'trabajos',
        (SELECT jsonb_agg(to_jsonb(tr) ORDER BY tr.id)
         FROM public.trabajos_realizados tr),

        'remuneraciones',
        (SELECT jsonb_agg(to_jsonb(r) ORDER BY r.id)
         FROM public.remuneraciones r),

        'desembolsos',
        (SELECT jsonb_agg(to_jsonb(d) ORDER BY d.id)
         FROM public.desembolsos d)

    )
    INTO v_estado_final;

    IF v_estado_inicial
        IS DISTINCT FROM v_estado_final
    THEN

        RAISE EXCEPTION
            'NO CONFORME: Se modificaron registros originales.';

    END IF;

    IF v_total <> 24
       OR v_conformes <> 24
    THEN

        RAISE EXCEPTION
            'Conteos incorrectos: % de %',
            v_conformes,
            v_total;

    END IF;

    -- =================================================
    -- 8. RESULTADOS
    -- =================================================

    RAISE NOTICE
        '=============================================';

    RAISE NOTICE
        'SIMRA-TEST - PROTECCION INTEGRAL ECONOMICA';

    RAISE NOTICE
        'Pruebas ejecutadas: %',
        v_total;

    RAISE NOTICE
        'Pruebas conformes: %',
        v_conformes;

    RAISE NOTICE
        'Pruebas no conformes: %',
        v_total - v_conformes;

    RAISE NOTICE
        'Estado economico completamente conservado.';

    RAISE NOTICE
        'Costo real: S/ %',
        v_costo;

    RAISE NOTICE
        '=============================================';

END;
$$;

ROLLBACK;
