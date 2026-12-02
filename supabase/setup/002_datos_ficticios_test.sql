
-- =====================================================
-- SIMRA - DATOS FICTICIOS PARA PRUEBAS DE INTEGRACION
-- EJECUTAR EXCLUSIVAMENTE EN SIMRA-TEST
-- =====================================================

BEGIN;

DO $$
DECLARE
    v_tarifario_base uuid;
    v_tarifario_1 uuid;
    v_tarifario_2 uuid;

    v_semestre_1 uuid;
    v_semestre_2 uuid;

    v_facultad_1 uuid;
    v_facultad_2 uuid;

    v_escuela_1 uuid;
    v_escuela_2 uuid;
    v_escuela_3 uuid;
    v_escuela_4 uuid;

    v_curso_id uuid;
    v_curso record;

BEGIN

    -- =================================================
    -- 1. VALIDACIONES DE SEGURIDAD
    -- =================================================

    IF EXISTS (SELECT 1 FROM public.semestres)
       OR EXISTS (SELECT 1 FROM public.facultades)
       OR EXISTS (SELECT 1 FROM public.escuelas)
       OR EXISTS (SELECT 1 FROM public.docentes)
       OR EXISTS (SELECT 1 FROM public.cursos)
       OR EXISTS (SELECT 1 FROM public.cursos_semestre)
       OR EXISTS (SELECT 1 FROM public.asignaciones)
       OR EXISTS (SELECT 1 FROM public.componentes_curso)
       OR EXISTS (SELECT 1 FROM public.trabajos_realizados)
       OR EXISTS (SELECT 1 FROM public.remuneraciones)
       OR EXISTS (SELECT 1 FROM public.desembolsos)
    THEN
        RAISE EXCEPTION
            'SEGURIDAD: La base de datos no esta vacia. Operacion cancelada.';
    END IF;

    IF (SELECT COUNT(*) FROM public.tarifarios) <> 1 THEN
        RAISE EXCEPTION
            'SEGURIDAD: Se esperaba un solo tarifario inicial.';
    END IF;

    SELECT id
    INTO STRICT v_tarifario_base
    FROM public.tarifarios
    WHERE nombre = 'Tarifario inicial SIMRA'
      AND bloqueado_at IS NULL;

    IF (
        SELECT COUNT(*)
        FROM public.tarifas
        WHERE tarifario_id = v_tarifario_base
    ) <> 18 THEN
        RAISE EXCEPTION
            'El tarifario inicial no contiene 18 tarifas.';
    END IF;

    IF (
        SELECT COUNT(*)
        FROM public.responsabilidades
        WHERE principal =
            'Elaboracion de materiales academicos'
    ) <> 6 THEN
        RAISE EXCEPTION
            'No se encontraron los seis materiales academicos.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.responsabilidades r
        CROSS JOIN (
            VALUES
                ('hasta_2'),
                ('3_a_5'),
                ('6_o_mas')
        ) AS tramos(tramo)
        WHERE r.principal =
            'Elaboracion de materiales academicos'
        AND NOT EXISTS (
            SELECT 1
            FROM public.tarifas ta
            WHERE ta.tarifario_id = v_tarifario_base
              AND ta.responsabilidad_id = r.id
              AND ta.tramo = tramos.tramo
        )
    ) THEN
        RAISE EXCEPTION
            'El tarifario inicial esta incompleto.';
    END IF;

    RAISE NOTICE 'Validaciones de seguridad conformes.';

    -- =================================================
    -- 2. CREAR TARIFARIOS INDEPENDIENTES
    -- =================================================

    v_tarifario_1 :=
        public.crear_tarifario_transaccional(
            'Tarifario TEST 2090-1',
            v_tarifario_base
        );

    v_tarifario_2 :=
        public.crear_tarifario_transaccional(
            'Tarifario TEST 2090-2',
            v_tarifario_base
        );

    -- =================================================
    -- 3. CREAR SEMESTRES FICTICIOS
    -- =================================================

    INSERT INTO public.semestres (
        codigo,
        inicio,
        fin,
        tarifario_id
    )
    VALUES (
        '2090-1',
        DATE '2090-01-01',
        DATE '2090-07-31',
        v_tarifario_1
    )
    RETURNING id INTO v_semestre_1;

    INSERT INTO public.semestres (
        codigo,
        inicio,
        fin,
        tarifario_id
    )
    VALUES (
        '2090-2',
        DATE '2090-08-01',
        DATE '2090-12-31',
        v_tarifario_2
    )
    RETURNING id INTO v_semestre_2;

    -- =================================================
    -- 4. CREAR FACULTADES FICTICIAS
    -- =================================================

    INSERT INTO public.facultades (nombre)
    VALUES ('TEST - Facultad A')
    RETURNING id INTO v_facultad_1;

    INSERT INTO public.facultades (nombre)
    VALUES ('TEST - Facultad B')
    RETURNING id INTO v_facultad_2;

    -- =================================================
    -- 5. CREAR ESCUELAS FICTICIAS
    -- =================================================

    INSERT INTO public.escuelas (
        facultad_id,
        nombre
    )
    VALUES (
        v_facultad_1,
        'TEST - Escuela A1'
    )
    RETURNING id INTO v_escuela_1;

    INSERT INTO public.escuelas (
        facultad_id,
        nombre
    )
    VALUES (
        v_facultad_1,
        'TEST - Escuela A2'
    )
    RETURNING id INTO v_escuela_2;

    INSERT INTO public.escuelas (
        facultad_id,
        nombre
    )
    VALUES (
        v_facultad_2,
        'TEST - Escuela B1'
    )
    RETURNING id INTO v_escuela_3;

    INSERT INTO public.escuelas (
        facultad_id,
        nombre
    )
    VALUES (
        v_facultad_2,
        'TEST - Escuela B2'
    )
    RETURNING id INTO v_escuela_4;

    -- =================================================
    -- 6. CREAR DOCENTES FICTICIOS
    -- =================================================

    INSERT INTO public.docentes (
        nombres,
        apellidos,
        correo
    )
    VALUES
        (
            'Docente TEST 01',
            'Ficticio',
            'docente01@example.invalid'
        ),
        (
            'Docente TEST 02',
            'Ficticio',
            'docente02@example.invalid'
        ),
        (
            'Docente TEST 03',
            'Ficticio',
            'docente03@example.invalid'
        );

    -- =================================================
    -- 7. CREAR CURSOS Y VINCULARLOS A SUS SEMESTRES
    -- =================================================

    FOR v_curso IN

        SELECT *
        FROM (
            VALUES

            -- SEMESTRE 2090-1

            (
                'TEST - Curso 01',
                v_escuela_1,
                v_semestre_1,
                1, 1, 1, 0
            ),
            (
                'TEST - Curso 02',
                v_escuela_2,
                v_semestre_1,
                2, 2, 2, 0
            ),
            (
                'TEST - Curso 03',
                v_escuela_3,
                v_semestre_1,
                3, 3, 2, 2
            ),
            (
                'TEST - Curso 04',
                v_escuela_4,
                v_semestre_1,
                4, 5, 3, 4
            ),
            (
                'TEST - Curso 05',
                v_escuela_1,
                v_semestre_1,
                5, 6, 4, 4
            ),
            (
                'TEST - Curso 06',
                v_escuela_3,
                v_semestre_1,
                6, 8, 4, 8
            ),

            -- SEMESTRE 2090-2

            (
                'TEST - Curso 07',
                v_escuela_2,
                v_semestre_2,
                1, 1, 1, 0
            ),
            (
                'TEST - Curso 08',
                v_escuela_4,
                v_semestre_2,
                2, 2, 2, 0
            ),
            (
                'TEST - Curso 09',
                v_escuela_1,
                v_semestre_2,
                3, 3, 2, 2
            ),
            (
                'TEST - Curso 10',
                v_escuela_3,
                v_semestre_2,
                4, 4, 2, 4
            ),
            (
                'TEST - Curso 11',
                v_escuela_2,
                v_semestre_2,
                5, 6, 4, 4
            ),
            (
                'TEST - Curso 12',
                v_escuela_4,
                v_semestre_2,
                6, 10, 6, 8
            )

        ) AS datos (
            nombre,
            escuela_id,
            semestre_id,
            ciclo,
            creditos,
            ht,
            hp
        )

    LOOP

        INSERT INTO public.cursos (
            escuela_id,
            nombre,
            ciclo,
            creditos,
            ht,
            hp
        )
        VALUES (
            v_curso.escuela_id,
            v_curso.nombre,
            v_curso.ciclo,
            v_curso.creditos,
            v_curso.ht,
            v_curso.hp
        )
        RETURNING id INTO v_curso_id;

        INSERT INTO public.cursos_semestre (
            curso_id,
            semestre_id,
            observacion
        )
        VALUES (
            v_curso_id,
            v_curso.semestre_id,
            'Registro ficticio para pruebas SIMRA-TEST'
        );

    END LOOP;

    -- =================================================
    -- 8. VALIDACIONES FINALES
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
            'Los conteos finales no coinciden con lo esperado.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.tarifarios
        WHERE bloqueado_at IS NOT NULL
    ) THEN
        RAISE EXCEPTION
            'Se detectaron tarifarios bloqueados inesperadamente.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.componentes_curso
    ) THEN
        RAISE EXCEPTION
            'Se detectaron componentes economicos inesperados.';
    END IF;

    RAISE NOTICE
        'Datos ficticios creados correctamente en SIMRA-TEST.';

END;
$$;

COMMIT;
