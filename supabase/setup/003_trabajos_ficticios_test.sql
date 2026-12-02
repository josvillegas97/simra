
-- =====================================================
-- SIMRA - TRABAJOS REALIZADOS FICTICIOS
-- ETAPA 16.5.8.3.C.5.1
-- EJECUTAR EXCLUSIVAMENTE EN SIMRA-TEST
-- =====================================================

BEGIN;

DO $$
DECLARE
    v_escenario record;

    v_docente_id uuid;
    v_contrato_id uuid;
    v_curso_semestre_id uuid;
    v_responsabilidad_id uuid;
    v_componente_id uuid;
    v_asignacion_id uuid;
    v_trabajo_id uuid;

    v_cantidad_configurada numeric;
    v_costo_inicial numeric;
    v_costo_final numeric;

    v_componentes_iniciales jsonb;
    v_componentes_finales jsonb;

    v_tarifarios_iniciales jsonb;
    v_tarifarios_finales jsonb;

    v_tarifas_iniciales jsonb;
    v_tarifas_finales jsonb;

BEGIN

    -- =================================================
    -- 1. VALIDACIONES DE SEGURIDAD DEL ENTORNO
    -- =================================================

    IF (SELECT COUNT(*) FROM public.semestres) <> 2
       OR (SELECT COUNT(*) FROM public.facultades) <> 2
       OR (SELECT COUNT(*) FROM public.escuelas) <> 4
       OR (SELECT COUNT(*) FROM public.docentes) <> 3
       OR (SELECT COUNT(*) FROM public.cursos) <> 12
       OR (SELECT COUNT(*) FROM public.cursos_semestre) <> 12
       OR (SELECT COUNT(*) FROM public.tarifarios) <> 3
       OR (SELECT COUNT(*) FROM public.tarifas) <> 54
    THEN
        RAISE EXCEPTION
            'SEGURIDAD: La estructura de datos TEST no coincide.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.semestres
        WHERE codigo NOT IN ('2090-1', '2090-2')
    ) THEN
        RAISE EXCEPTION
            'SEGURIDAD: Se detectaron semestres ajenos a TEST.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.cursos
        WHERE nombre NOT LIKE 'TEST - Curso %'
    ) THEN
        RAISE EXCEPTION
            'SEGURIDAD: Se detectaron cursos ajenos a TEST.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.docentes
        WHERE nombres NOT LIKE 'Docente TEST %'
           OR apellidos <> 'Ficticio'
    ) THEN
        RAISE EXCEPTION
            'SEGURIDAD: Se detectaron docentes ajenos a TEST.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.facultades
        WHERE nombre NOT LIKE 'TEST - Facultad %'
    ) OR EXISTS (
        SELECT 1
        FROM public.escuelas
        WHERE nombre NOT LIKE 'TEST - Escuela %'
    ) THEN
        RAISE EXCEPTION
            'SEGURIDAD: Se detectaron registros institucionales.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.docentes_contratos
    ) OR EXISTS (
        SELECT 1
        FROM public.asignaciones
    ) OR EXISTS (
        SELECT 1
        FROM public.trabajos_realizados
    ) OR EXISTS (
        SELECT 1
        FROM public.remuneraciones
    ) OR EXISTS (
        SELECT 1
        FROM public.desembolsos
    ) THEN
        RAISE EXCEPTION
            'SEGURIDAD: Ya existen contratos, asignaciones o trabajos.';
    END IF;

    IF (
        SELECT COUNT(*)
        FROM public.tipos_contrato
    ) <> 7 THEN
        RAISE EXCEPTION
            'El catalogo de contratos no coincide.';
    END IF;

    IF (
        SELECT COUNT(*)
        FROM public.componentes_curso
    ) <> 18 THEN
        RAISE EXCEPTION
            'Se esperaban exactamente 18 componentes.';
    END IF;

    SELECT COALESCE(
        SUM(cantidad * monto_unitario),
        0
    )
    INTO v_costo_inicial
    FROM public.componentes_curso;

    IF v_costo_inicial <> 13220.00 THEN
        RAISE EXCEPTION
            'El costo inicial no coincide: %',
            v_costo_inicial;
    END IF;

    IF (
        SELECT COUNT(DISTINCT curso_semestre_id)
        FROM public.componentes_curso
    ) <> 6 THEN
        RAISE EXCEPTION
            'Se esperaban seis cursos configurados.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.componentes_curso cc
        INNER JOIN public.cursos_semestre cs
            ON cs.id = cc.curso_semestre_id
        INNER JOIN public.semestres s
            ON s.id = cs.semestre_id
        WHERE s.codigo <> '2090-1'
    ) THEN
        RAISE EXCEPTION
            'Se detectaron componentes en otro semestre.';
    END IF;

    IF (
        SELECT COUNT(*)
        FROM public.tarifarios
        WHERE bloqueado_at IS NOT NULL
    ) <> 1 OR NOT EXISTS (
        SELECT 1
        FROM public.tarifarios t
        INNER JOIN public.semestres s
            ON s.tarifario_id = t.id
        WHERE s.codigo = '2090-1'
          AND t.nombre = 'Tarifario TEST 2090-1'
          AND t.bloqueado_at IS NOT NULL
    ) THEN
        RAISE EXCEPTION
            'El estado de proteccion de tarifarios no coincide.';
    END IF;

    RAISE NOTICE
        'Validaciones de seguridad conformes.';

    -- =================================================
    -- 2. CAPTURAR ESTADO ECONOMICO INICIAL
    -- =================================================

    SELECT jsonb_agg(to_jsonb(cc) ORDER BY cc.id)
    INTO v_componentes_iniciales
    FROM public.componentes_curso cc;

    SELECT jsonb_agg(to_jsonb(t) ORDER BY t.id)
    INTO v_tarifarios_iniciales
    FROM public.tarifarios t;

    SELECT jsonb_agg(to_jsonb(ta) ORDER BY ta.id)
    INTO v_tarifas_iniciales
    FROM public.tarifas ta;

    -- =================================================
    -- 3. DEFINIR LOS ESCENARIOS FICTICIOS
    -- =================================================

    FOR v_escenario IN

        SELECT *
        FROM (
            VALUES
                (
                    'Docente TEST 01',
                    'Contratado',
                    'TEST - Curso 01',
                    'Videos',
                    8,
                    3
                ),
                (
                    'Docente TEST 02',
                    'Empleado',
                    'TEST - Curso 03',
                    'MDI',
                    2,
                    1
                ),
                (
                    'Docente TEST 03',
                    'Externo',
                    'TEST - Curso 05',
                    'Videos',
                    4,
                    2
                )
        ) AS escenarios (
            docente,
            contrato,
            curso,
            material,
            cantidad_configurada,
            cantidad_realizada
        )

    LOOP

        -- =============================================
        -- 4. OBTENER DOCENTE Y CONTRATO
        -- =============================================

        SELECT id
        INTO STRICT v_docente_id
        FROM public.docentes
        WHERE nombres = v_escenario.docente
          AND apellidos = 'Ficticio';

        SELECT id
        INTO STRICT v_contrato_id
        FROM public.tipos_contrato
        WHERE nombre = v_escenario.contrato;

        -- =============================================
        -- 5. OBTENER CURSO Y RESPONSABILIDAD
        -- =============================================

        SELECT cs.id
        INTO STRICT v_curso_semestre_id
        FROM public.cursos_semestre cs
        INNER JOIN public.cursos c
            ON c.id = cs.curso_id
        INNER JOIN public.semestres s
            ON s.id = cs.semestre_id
        WHERE c.nombre = v_escenario.curso
          AND s.codigo = '2090-1';

        SELECT id
        INTO STRICT v_responsabilidad_id
        FROM public.responsabilidades
        WHERE principal =
            'Elaboracion de materiales academicos'
          AND secundaria = v_escenario.material;

        -- =============================================
        -- 6. OBTENER COMPONENTE ECONOMICO EXISTENTE
        -- =============================================

        SELECT
            cc.id,
            cc.cantidad
        INTO STRICT
            v_componente_id,
            v_cantidad_configurada

        FROM public.componentes_curso cc

        INNER JOIN public.tarifas ta
            ON ta.id = cc.tarifa_id

        INNER JOIN public.cursos_semestre cs
            ON cs.id = cc.curso_semestre_id

        INNER JOIN public.semestres s
            ON s.id = cs.semestre_id

        WHERE cc.curso_semestre_id =
            v_curso_semestre_id

          AND ta.responsabilidad_id =
            v_responsabilidad_id

          AND ta.tarifario_id = s.tarifario_id;

        IF v_cantidad_configurada <>
           v_escenario.cantidad_configurada
        THEN
            RAISE EXCEPTION
                'Cantidad configurada incorrecta: % - %',
                v_escenario.curso,
                v_escenario.material;
        END IF;

        IF v_escenario.cantidad_realizada <= 0
           OR v_escenario.cantidad_realizada >=
              v_cantidad_configurada
        THEN
            RAISE EXCEPTION
                'El escenario de trabajo parcial es invalido.';
        END IF;

        -- =============================================
        -- 7. REGISTRAR CONTRATO DEL DOCENTE
        -- =============================================

        INSERT INTO public.docentes_contratos (
            docente_id,
            contrato_id
        )
        VALUES (
            v_docente_id,
            v_contrato_id
        );

        -- =============================================
        -- 8. REGISTRAR ASIGNACION
        -- =============================================

        INSERT INTO public.asignaciones (
            curso_semestre_id,
            docente_id,
            responsabilidad_id,
            contrato_id,
            estado_informacion
        )
        VALUES (
            v_curso_semestre_id,
            v_docente_id,
            v_responsabilidad_id,
            v_contrato_id,
            'Enviado'
        )
        RETURNING id INTO v_asignacion_id;

        -- =============================================
        -- 9. REGISTRAR TRABAJO REALIZADO
        -- =============================================

        INSERT INTO public.trabajos_realizados (
            asignacion_id,
            componente_id,
            horas,
            cantidad,
            observacion
        )
        VALUES (
            v_asignacion_id,
            v_componente_id,
            0,
            v_escenario.cantidad_realizada,
            'SIMRA-TEST - Trabajo parcial ficticio'
        )
        RETURNING id INTO v_trabajo_id;

        RAISE NOTICE
            'Trabajo registrado: % - % - % unidades. ID: %',
            v_escenario.curso,
            v_escenario.material,
            v_escenario.cantidad_realizada,
            v_trabajo_id;

    END LOOP;

    -- =================================================
    -- 10. VALIDAR REGISTROS GENERADOS
    -- =================================================

    IF (
        SELECT COUNT(*)
        FROM public.docentes_contratos
    ) <> 3 THEN
        RAISE EXCEPTION
            'Se esperaban tres contratos docentes.';
    END IF;

    IF (
        SELECT COUNT(*)
        FROM public.asignaciones
    ) <> 3 THEN
        RAISE EXCEPTION
            'Se esperaban tres asignaciones.';
    END IF;

    IF (
        SELECT COUNT(*)
        FROM public.trabajos_realizados
    ) <> 3 THEN
        RAISE EXCEPTION
            'Se esperaban tres trabajos realizados.';
    END IF;

    IF (
        SELECT COUNT(DISTINCT componente_id)
        FROM public.trabajos_realizados
    ) <> 3 THEN
        RAISE EXCEPTION
            'Se esperaban tres componentes con trabajos.';
    END IF;

    -- =================================================
    -- 11. VALIDAR COMPATIBILIDAD DE LOS TRABAJOS
    -- =================================================

    IF EXISTS (
        SELECT 1
        FROM public.trabajos_realizados tr

        INNER JOIN public.asignaciones a
            ON a.id = tr.asignacion_id

        INNER JOIN public.componentes_curso cc
            ON cc.id = tr.componente_id

        INNER JOIN public.tarifas ta
            ON ta.id = cc.tarifa_id

        WHERE a.curso_semestre_id <>
            cc.curso_semestre_id

           OR a.responsabilidad_id <>
            ta.responsabilidad_id

           OR tr.cantidad <= 0

           OR tr.cantidad >= cc.cantidad

    ) THEN
        RAISE EXCEPTION
            'Se detectaron trabajos incompatibles.';
    END IF;

    -- =================================================
    -- 12. VERIFICAR INTEGRIDAD ECONOMICA
    -- =================================================

    SELECT COALESCE(
        SUM(cantidad * monto_unitario),
        0
    )
    INTO v_costo_final
    FROM public.componentes_curso;

    IF v_costo_final <> v_costo_inicial THEN
        RAISE EXCEPTION
            'El costo real fue modificado inesperadamente.';
    END IF;

    SELECT jsonb_agg(to_jsonb(cc) ORDER BY cc.id)
    INTO v_componentes_finales
    FROM public.componentes_curso cc;

    SELECT jsonb_agg(to_jsonb(t) ORDER BY t.id)
    INTO v_tarifarios_finales
    FROM public.tarifarios t;

    SELECT jsonb_agg(to_jsonb(ta) ORDER BY ta.id)
    INTO v_tarifas_finales
    FROM public.tarifas ta;

    IF v_componentes_iniciales
        IS DISTINCT FROM v_componentes_finales
    THEN
        RAISE EXCEPTION
            'Los componentes economicos fueron alterados.';
    END IF;

    IF v_tarifarios_iniciales
        IS DISTINCT FROM v_tarifarios_finales
    THEN
        RAISE EXCEPTION
            'Los tarifarios fueron alterados.';
    END IF;

    IF v_tarifas_iniciales
        IS DISTINCT FROM v_tarifas_finales
    THEN
        RAISE EXCEPTION
            'Las tarifas fueron alteradas.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.remuneraciones
    ) OR EXISTS (
        SELECT 1
        FROM public.desembolsos
    ) THEN
        RAISE EXCEPTION
            'Se generaron registros financieros inesperados.';
    END IF;

    -- =================================================
    -- 13. RESULTADO FINAL
    -- =================================================

    RAISE NOTICE
        'Trabajos ficticios registrados correctamente.';

    RAISE NOTICE
        'Contratos docentes: 3';

    RAISE NOTICE
        'Asignaciones: 3';

    RAISE NOTICE
        'Trabajos realizados: 3';

    RAISE NOTICE
        'Componentes con trabajos: 3';

    RAISE NOTICE
        'Costo real conservado: S/ %',
        v_costo_final;

END;
$$;

COMMIT;
