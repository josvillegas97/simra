-- =====================================================
-- SIMRA - MIGRACION 051
-- ESTRUCTURA DEL MONITOREO ACADEMICO
-- ENTORNO AUTORIZADO: SIMRA-TEST
-- =====================================================

BEGIN;

SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '120s';

-- =====================================================
-- 1. VALIDACIONES PREVIAS
-- =====================================================

DO $$
DECLARE
    v_tabla text;
BEGIN
    FOREACH v_tabla IN ARRAY ARRAY[
        'cursos_semestre',
        'empresas_recursos',
        'disenadores_instruccionales',
        'disenadores',
        'responsables_ti',
        'estados_mdi',
        'estados_recurso',
        'tipos_recurso',
        'recursos_curso',
        'trabajos_diseno',
        'trabajos_extras',
        'tarifas_recursos'
    ]
    LOOP
        IF to_regclass('public.' || v_tabla) IS NULL THEN
            RAISE EXCEPTION
                'MIGRACION_050_INCOMPLETA: %', v_tabla;
        END IF;
    END LOOP;

    FOREACH v_tabla IN ARRAY ARRAY[
        'monitoreo_cursos',
        'monitoreo_unidades',
        'monitoreo_sesiones',
        'monitoreo_despliegues',
        'monitoreo_lms'
    ]
    LOOP
        IF to_regclass('public.' || v_tabla) IS NOT NULL THEN
            RAISE EXCEPTION
                'MIGRACION_051_YA_EXISTENTE_O_PARCIAL: %',
                v_tabla;
        END IF;
    END LOOP;
END;
$$;

LOCK TABLE
    public.recursos_curso,
    public.trabajos_diseno
IN ACCESS EXCLUSIVE MODE;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM public.recursos_curso
    ) OR EXISTS (
        SELECT 1 FROM public.trabajos_diseno
    ) THEN
        RAISE EXCEPTION
            'EXISTEN_RECURSOS_O_TRABAJOS_PREVIOS';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_policies
        WHERE schemaname = 'public'
        AND tablename = 'recursos_curso'
        AND policyname = 'bloquear_clientes'
        AND permissive = 'RESTRICTIVE'
    ) THEN
        RAISE EXCEPTION
            'POLITICA_RECURSOS_INCOMPATIBLE';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.estados_recurso
        WHERE codigo = 'aprobado'
        AND activo
    ) OR NOT EXISTS (
        SELECT 1
        FROM public.estados_recurso
        WHERE codigo = 'implementado'
        AND activo
    ) THEN
        RAISE EXCEPTION
            'CATALOGO_ESTADOS_RECURSO_INCOMPATIBLE';
    END IF;
END;
$$;

-- =====================================================
-- 2. MONITOREO DE CURSOS
-- =====================================================

CREATE TABLE public.monitoreo_cursos (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

    curso_semestre_id uuid NOT NULL UNIQUE
        REFERENCES public.cursos_semestre(id)
        ON DELETE RESTRICT,

    empresa_id uuid
        REFERENCES public.empresas_recursos(id)
        ON DELETE RESTRICT,

    di_id uuid
        REFERENCES public.disenadores_instruccionales(id)
        ON DELETE RESTRICT,

    estado_mdi_id uuid
        REFERENCES public.estados_mdi(id)
        ON DELETE RESTRICT,

    observacion_monitoreo text,

    created_at timestamptz NOT NULL
        DEFAULT clock_timestamp(),

    updated_at timestamptz NOT NULL
        DEFAULT clock_timestamp(),

    UNIQUE (id, curso_semestre_id)
);

-- =====================================================
-- 3. UNIDADES ACADEMICAS
-- =====================================================

CREATE TABLE public.monitoreo_unidades (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

    monitoreo_curso_id uuid NOT NULL
        REFERENCES public.monitoreo_cursos(id)
        ON DELETE RESTRICT,

    numero integer NOT NULL CHECK (numero > 0),

    nombre text CHECK (
        nombre IS NULL OR btrim(nombre) <> ''
    ),

    activo boolean NOT NULL DEFAULT true,

    created_at timestamptz NOT NULL
        DEFAULT clock_timestamp(),

    updated_at timestamptz NOT NULL
        DEFAULT clock_timestamp(),

    UNIQUE (monitoreo_curso_id, numero),
    UNIQUE (id, monitoreo_curso_id)
);

-- =====================================================
-- 4. SESIONES ACADEMICAS
-- =====================================================

CREATE TABLE public.monitoreo_sesiones (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

    monitoreo_curso_id uuid NOT NULL
        REFERENCES public.monitoreo_cursos(id)
        ON DELETE RESTRICT,

    unidad_id uuid NOT NULL,

    numero integer NOT NULL CHECK (numero > 0),

    nombre text CHECK (
        nombre IS NULL OR btrim(nombre) <> ''
    ),

    tipo_sesion text NOT NULL DEFAULT 'recursos'
        CHECK (
            tipo_sesion IN ('recursos', 'evaluacion')
        ),

    activo boolean NOT NULL DEFAULT true,

    created_at timestamptz NOT NULL
        DEFAULT clock_timestamp(),

    updated_at timestamptz NOT NULL
        DEFAULT clock_timestamp(),

    UNIQUE (monitoreo_curso_id, numero),
    UNIQUE (id, monitoreo_curso_id),

    FOREIGN KEY (unidad_id, monitoreo_curso_id)
        REFERENCES public.monitoreo_unidades(
            id, monitoreo_curso_id
        )
        ON DELETE RESTRICT
);

-- =====================================================
-- 5. DESPLIEGUE Y RESPONSABLE TI
-- =====================================================

CREATE TABLE public.monitoreo_despliegues (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

    sesion_id uuid NOT NULL UNIQUE
        REFERENCES public.monitoreo_sesiones(id)
        ON DELETE RESTRICT,

    responsable_ti_id uuid NOT NULL
        REFERENCES public.responsables_ti(id)
        ON DELETE RESTRICT,

    fecha_asignacion timestamptz NOT NULL
        DEFAULT clock_timestamp(),

    created_at timestamptz NOT NULL
        DEFAULT clock_timestamp(),

    updated_at timestamptz NOT NULL
        DEFAULT clock_timestamp()
);

-- =====================================================
-- 6. INFORMACION LMS
-- =====================================================

CREATE TABLE public.monitoreo_lms (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

    curso_semestre_id uuid NOT NULL UNIQUE
        REFERENCES public.cursos_semestre(id)
        ON DELETE RESTRICT,

    programa_curricular text,
    planificacion_base text,
    ciclo_lms text,
    observacion_despliegue text,
    observacion_lms text,

    created_at timestamptz NOT NULL
        DEFAULT clock_timestamp(),

    updated_at timestamptz NOT NULL
        DEFAULT clock_timestamp()
);

-- =====================================================
-- 7. AMPLIAR RECURSOS_CURSO
-- =====================================================

ALTER TABLE public.recursos_curso

    ADD COLUMN sesion_id uuid NOT NULL
        REFERENCES public.monitoreo_sesiones(id)
        ON DELETE RESTRICT,

    ADD COLUMN disenador_id uuid
        REFERENCES public.disenadores(id)
        ON DELETE RESTRICT,

    ADD COLUMN tipo_personal text,

    ADD COLUMN fuera_horario boolean,

    ADD COLUMN estado_recurso_id uuid NOT NULL
        REFERENCES public.estados_recurso(id)
        ON DELETE RESTRICT,

    ADD COLUMN fecha_implementacion timestamptz,

    ADD COLUMN activo boolean NOT NULL DEFAULT true,

    ADD CONSTRAINT recursos_051_nombre_valido
        CHECK (btrim(nombre) <> ''),

    ADD CONSTRAINT recursos_051_condicion_laboral
        CHECK (
            (
                disenador_id IS NULL
                AND tipo_personal IS NULL
                AND fuera_horario IS NULL
            )
            OR
            (
                disenador_id IS NOT NULL
                AND tipo_personal IS NOT NULL
                AND tipo_personal IN ('Interno', 'Externo')
                AND fuera_horario IS NOT NULL
            )
        );

-- =====================================================
-- 8. INDICES
-- =====================================================

CREATE INDEX monitoreo_cursos_empresa_idx
    ON public.monitoreo_cursos(empresa_id);

CREATE INDEX monitoreo_cursos_di_idx
    ON public.monitoreo_cursos(di_id);

CREATE INDEX monitoreo_cursos_estado_mdi_idx
    ON public.monitoreo_cursos(estado_mdi_id);

CREATE INDEX monitoreo_sesiones_unidad_idx
    ON public.monitoreo_sesiones(unidad_id);

CREATE INDEX monitoreo_despliegues_ti_idx
    ON public.monitoreo_despliegues(responsable_ti_id);

CREATE INDEX recursos_051_sesion_idx
    ON public.recursos_curso(sesion_id);

CREATE INDEX recursos_051_disenador_idx
    ON public.recursos_curso(disenador_id);

CREATE INDEX recursos_051_estado_idx
    ON public.recursos_curso(estado_recurso_id);

-- =====================================================
-- 9. BLOQUEO TRANSACCIONAL INDEPENDIENTE
-- =====================================================

CREATE FUNCTION public.monitoreo_051_bloqueo()
RETURNS void
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    PERFORM pg_catalog.pg_advisory_xact_lock(
        736421,
        51
    );
END;
$$;

CREATE FUNCTION public.monitoreo_051_bloqueo_trigger()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    PERFORM public.monitoreo_051_bloqueo();

    RETURN NULL;
END;
$$;

-- =====================================================
-- 10. PROTECCION DE REGISTROS
-- =====================================================

CREATE FUNCTION public.monitoreo_051_no_borrar()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    RAISE EXCEPTION
        'REGISTRO_MONITOREO_NO_ELIMINABLE';
END;
$$;

-- =====================================================
-- 11. CONTROL DE VERSIONES
-- =====================================================

CREATE FUNCTION public.monitoreo_051_version()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    IF NEW.id IS DISTINCT FROM OLD.id
        OR NEW.created_at IS DISTINCT FROM OLD.created_at
    THEN
        RAISE EXCEPTION
            'IDENTIDAD_MONITOREO_INMUTABLE';
    END IF;

    NEW.updated_at := GREATEST(
        clock_timestamp(),
        OLD.updated_at + interval '1 microsecond'
    );

    RETURN NEW;
END;
$$;

-- =====================================================
-- 12. VALIDAR MONITOREO DEL CURSO
-- =====================================================

CREATE FUNCTION public.monitoreo_051_validar_curso()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    IF TG_OP = 'UPDATE'
        AND NEW.curso_semestre_id
            IS DISTINCT FROM OLD.curso_semestre_id
    THEN
        RAISE EXCEPTION 'CURSO_SEMESTRE_INMUTABLE';
    END IF;

    IF NEW.empresa_id IS NOT NULL
        AND (
            TG_OP = 'INSERT'
            OR NEW.empresa_id IS DISTINCT FROM OLD.empresa_id
        )
    THEN
        PERFORM 1
        FROM public.empresas_recursos
        WHERE id = NEW.empresa_id
        AND activo
        FOR SHARE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'EMPRESA_NO_ACTIVA';
        END IF;
    END IF;

    IF NEW.di_id IS NOT NULL
        AND (
            TG_OP = 'INSERT'
            OR NEW.di_id IS DISTINCT FROM OLD.di_id
        )
    THEN
        PERFORM 1
        FROM public.disenadores_instruccionales
        WHERE id = NEW.di_id
        AND activo
        FOR SHARE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'DI_NO_ACTIVO';
        END IF;
    END IF;

    IF NEW.estado_mdi_id IS NOT NULL
        AND (
            TG_OP = 'INSERT'
            OR NEW.estado_mdi_id
                IS DISTINCT FROM OLD.estado_mdi_id
        )
    THEN
        PERFORM 1
        FROM public.estados_mdi
        WHERE id = NEW.estado_mdi_id
        AND activo
        FOR SHARE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'ESTADO_MDI_NO_ACTIVO';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

-- =====================================================
-- 13. VALIDAR UNIDADES
-- =====================================================

CREATE FUNCTION public.monitoreo_051_validar_unidad()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    IF TG_OP = 'UPDATE'
        AND NEW.monitoreo_curso_id
            IS DISTINCT FROM OLD.monitoreo_curso_id
    THEN
        RAISE EXCEPTION 'CURSO_UNIDAD_INMUTABLE';
    END IF;

    IF NOT NEW.activo AND EXISTS (
        SELECT 1
        FROM public.monitoreo_sesiones
        WHERE unidad_id = NEW.id
        AND activo
    ) THEN
        RAISE EXCEPTION 'UNIDAD_CON_SESIONES_ACTIVAS';
    END IF;

    RETURN NEW;
END;
$$;

-- =====================================================
-- 14. VALIDAR SESIONES
-- =====================================================

CREATE FUNCTION public.monitoreo_051_validar_sesion()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    IF TG_OP = 'UPDATE'
        AND NEW.monitoreo_curso_id
            IS DISTINCT FROM OLD.monitoreo_curso_id
    THEN
        RAISE EXCEPTION 'CURSO_SESION_INMUTABLE';
    END IF;

    IF NEW.activo AND NOT EXISTS (
        SELECT 1
        FROM public.monitoreo_unidades
        WHERE id = NEW.unidad_id
        AND monitoreo_curso_id = NEW.monitoreo_curso_id
        AND activo
    ) THEN
        RAISE EXCEPTION
            'UNIDAD_NO_ACTIVA_O_INCOMPATIBLE';
    END IF;

    IF NEW.tipo_sesion = 'evaluacion'
        AND (
            EXISTS (
                SELECT 1
                FROM public.recursos_curso
                WHERE sesion_id = NEW.id
            )
            OR EXISTS (
                SELECT 1
                FROM public.monitoreo_despliegues
                WHERE sesion_id = NEW.id
            )
        )
    THEN
        RAISE EXCEPTION
            'EVALUACION_NO_ADMITE_RECURSOS_NI_TI';
    END IF;

    IF NOT NEW.activo
        AND (
            EXISTS (
                SELECT 1
                FROM public.recursos_curso
                WHERE sesion_id = NEW.id
                AND activo
            )
            OR EXISTS (
                SELECT 1
                FROM public.monitoreo_despliegues
                WHERE sesion_id = NEW.id
            )
        )
    THEN
        RAISE EXCEPTION
            'SESION_CON_RECURSOS_ACTIVOS_O_TI';
    END IF;

    RETURN NEW;
END;
$$;

-- =====================================================
-- 15. VALIDAR RECURSOS Y DISENADORES
-- =====================================================

CREATE FUNCTION public.monitoreo_051_validar_recurso()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
    v_codigo text;
    v_anterior text;
    v_personal text;
    v_estado_activo boolean;
BEGIN
    IF TG_OP = 'UPDATE'
        AND (
            NEW.sesion_id IS DISTINCT FROM OLD.sesion_id
            OR NEW.curso_semestre_id
                IS DISTINCT FROM OLD.curso_semestre_id
        )
    THEN
        RAISE EXCEPTION 'RELACION_RECURSO_INMUTABLE';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.monitoreo_sesiones s
        JOIN public.monitoreo_cursos c
            ON c.id = s.monitoreo_curso_id
        WHERE s.id = NEW.sesion_id
        AND c.curso_semestre_id = NEW.curso_semestre_id
        AND s.tipo_sesion = 'recursos'
        AND s.activo
    ) THEN
        RAISE EXCEPTION 'SESION_RECURSO_INVALIDA';
    END IF;

    IF TG_OP = 'INSERT'
        OR NEW.tipo_recurso_id
            IS DISTINCT FROM OLD.tipo_recurso_id
    THEN
        PERFORM 1
        FROM public.tipos_recurso
        WHERE id = NEW.tipo_recurso_id
        AND activo
        FOR SHARE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'TIPO_RECURSO_NO_ACTIVO';
        END IF;
    END IF;

    IF NEW.disenador_id IS NOT NULL
        AND (
            TG_OP = 'INSERT'
            OR NEW.disenador_id
                IS DISTINCT FROM OLD.disenador_id
            OR NEW.tipo_personal
                IS DISTINCT FROM OLD.tipo_personal
        )
    THEN
        SELECT d.tipo_personal
        INTO v_personal
        FROM public.disenadores d
        WHERE d.id = NEW.disenador_id
        AND d.activo
        FOR SHARE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'DISENADOR_NO_ACTIVO';
        END IF;

        IF NEW.tipo_personal IS DISTINCT FROM v_personal
        THEN
            RAISE EXCEPTION
                'TIPO_PERSONAL_NO_COINCIDE_DISENADOR';
        END IF;
    END IF;

    SELECT e.codigo, e.activo
    INTO v_codigo, v_estado_activo
    FROM public.estados_recurso e
    WHERE e.id = NEW.estado_recurso_id
    FOR SHARE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'ESTADO_RECURSO_INVALIDO';
    END IF;

    IF (
        TG_OP = 'INSERT'
        OR NEW.estado_recurso_id
            IS DISTINCT FROM OLD.estado_recurso_id
    ) AND NOT v_estado_activo
    THEN
        RAISE EXCEPTION 'ESTADO_RECURSO_NO_ACTIVO';
    END IF;

    IF TG_OP = 'UPDATE' THEN
        SELECT codigo
        INTO v_anterior
        FROM public.estados_recurso
        WHERE id = OLD.estado_recurso_id;

        IF v_anterior = 'implementado'
            AND (
                v_codigo IS DISTINCT FROM v_anterior
                OR NEW.fecha_implementacion
                    IS DISTINCT FROM OLD.fecha_implementacion
                OR NOT NEW.activo
                OR NEW.disenador_id
                    IS DISTINCT FROM OLD.disenador_id
                OR NEW.tipo_personal
                    IS DISTINCT FROM OLD.tipo_personal
                OR NEW.fuera_horario
                    IS DISTINCT FROM OLD.fuera_horario
                OR NEW.tipo_recurso_id
                    IS DISTINCT FROM OLD.tipo_recurso_id
            )
        THEN
            RAISE EXCEPTION
                'RECURSO_IMPLEMENTADO_PROTEGIDO';
        END IF;
    END IF;

    IF v_codigo IN ('aprobado', 'implementado')
        AND NEW.disenador_id IS NULL
    THEN
        RAISE EXCEPTION
            'DISENADOR_REQUERIDO_PARA_APROBACION';
    END IF;

    IF v_codigo = 'implementado' THEN

        IF TG_OP = 'INSERT'
            OR v_anterior NOT IN ('aprobado', 'implementado')
        THEN
            RAISE EXCEPTION 'RECURSO_NO_APROBADO';
        END IF;

        IF NOT NEW.activo OR NOT EXISTS (
            SELECT 1
            FROM public.monitoreo_despliegues
            WHERE sesion_id = NEW.sesion_id
        ) THEN
            RAISE EXCEPTION
                'TI_REQUERIDO_PARA_IMPLEMENTAR';
        END IF;

        NEW.fecha_implementacion :=
            CASE
                WHEN v_anterior = 'implementado'
                    THEN OLD.fecha_implementacion
                ELSE clock_timestamp()
            END;

    ELSIF NEW.fecha_implementacion IS NOT NULL THEN
        RAISE EXCEPTION
            'FECHA_IMPLEMENTACION_SIN_ESTADO_IMPLEMENTADO';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.monitoreo_despliegues
        WHERE sesion_id = NEW.sesion_id
    )
    AND NOT (
        NEW.activo
        AND v_codigo IN ('aprobado', 'implementado')
    )
    AND NOT EXISTS (
        SELECT 1
        FROM public.recursos_curso r
        JOIN public.estados_recurso e
            ON e.id = r.estado_recurso_id
        WHERE r.sesion_id = NEW.sesion_id
        AND r.id <> NEW.id
        AND r.activo
        AND e.codigo IN ('aprobado', 'implementado')
    ) THEN
        RAISE EXCEPTION
            'TI_SIN_RECURSO_APROBADO_O_IMPLEMENTADO';
    END IF;

    RETURN NEW;
END;
$$;

-- =====================================================
-- 16. VALIDAR ASIGNACION TI
-- =====================================================

CREATE FUNCTION public.monitoreo_051_validar_despliegue()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    IF TG_OP = 'UPDATE'
        AND (
            NEW.sesion_id IS DISTINCT FROM OLD.sesion_id
            OR NEW.responsable_ti_id
                IS DISTINCT FROM OLD.responsable_ti_id
            OR NEW.fecha_asignacion
                IS DISTINCT FROM OLD.fecha_asignacion
        )
    THEN
        RAISE EXCEPTION
            'REASIGNACION_TI_PENDIENTE_DE_HISTORIAL';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.monitoreo_sesiones
        WHERE id = NEW.sesion_id
        AND activo
        AND tipo_sesion = 'recursos'
    ) THEN
        RAISE EXCEPTION 'SESION_TI_INVALIDA';
    END IF;

    IF TG_OP = 'INSERT' THEN

        PERFORM 1
        FROM public.responsables_ti
        WHERE id = NEW.responsable_ti_id
        AND activo
        FOR SHARE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'TI_NO_ACTIVO';
        END IF;

        IF NOT EXISTS (
            SELECT 1
            FROM public.recursos_curso r
            JOIN public.estados_recurso e
                ON e.id = r.estado_recurso_id
            WHERE r.sesion_id = NEW.sesion_id
            AND r.activo
            AND e.codigo = 'aprobado'
        ) THEN
            RAISE EXCEPTION
                'SESION_SIN_RECURSOS_APROBADOS';
        END IF;

        NEW.fecha_asignacion := clock_timestamp();

    END IF;

    RETURN NEW;
END;
$$;

-- =====================================================
-- 17. VALIDAR INFORMACION LMS
-- =====================================================

CREATE FUNCTION public.monitoreo_051_validar_lms()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    IF TG_OP = 'UPDATE'
        AND NEW.curso_semestre_id
            IS DISTINCT FROM OLD.curso_semestre_id
    THEN
        RAISE EXCEPTION 'CURSO_LMS_INMUTABLE';
    END IF;

    RETURN NEW;
END;
$$;

-- =====================================================
-- 18. SINCRONIZAR VERSION DE LA SESION
-- =====================================================

CREATE FUNCTION public.monitoreo_051_version_sesion()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    UPDATE public.monitoreo_sesiones
    SET updated_at = clock_timestamp()
    WHERE id = NEW.sesion_id;

    RETURN NEW;
END;
$$;

-- =====================================================
-- 19. TRIGGERS Y SEGURIDAD RLS
-- =====================================================

DO $$
DECLARE
    v_tabla text;
    v_funcion text;
BEGIN
    FOR v_tabla, v_funcion IN
        SELECT *
        FROM (
            VALUES
                (
                    'monitoreo_cursos',
                    'monitoreo_051_validar_curso'
                ),
                (
                    'monitoreo_unidades',
                    'monitoreo_051_validar_unidad'
                ),
                (
                    'monitoreo_sesiones',
                    'monitoreo_051_validar_sesion'
                ),
                (
                    'monitoreo_despliegues',
                    'monitoreo_051_validar_despliegue'
                ),
                (
                    'monitoreo_lms',
                    'monitoreo_051_validar_lms'
                ),
                (
                    'recursos_curso',
                    'monitoreo_051_validar_recurso'
                )
        ) AS x(tabla, funcion)
    LOOP

        EXECUTE format(
            'CREATE TRIGGER trg_00_monitoreo_bloqueo
             BEFORE INSERT OR UPDATE OR DELETE OR TRUNCATE
             ON public.%I
             FOR EACH STATEMENT
             EXECUTE FUNCTION
                 public.monitoreo_051_bloqueo_trigger()',
            v_tabla
        );

        EXECUTE format(
            'CREATE TRIGGER trg_10_monitoreo_validar
             BEFORE INSERT OR UPDATE
             ON public.%I
             FOR EACH ROW
             EXECUTE FUNCTION public.%I()',
            v_tabla,
            v_funcion
        );

        EXECUTE format(
            'CREATE TRIGGER trg_98_monitoreo_version
             BEFORE UPDATE ON public.%I
             FOR EACH ROW
             EXECUTE FUNCTION
                 public.monitoreo_051_version()',
            v_tabla
        );

        EXECUTE format(
            'CREATE TRIGGER trg_monitoreo_no_borrar
             BEFORE DELETE ON public.%I
             FOR EACH ROW
             EXECUTE FUNCTION
                 public.monitoreo_051_no_borrar()',
            v_tabla
        );

        EXECUTE format(
            'CREATE TRIGGER trg_monitoreo_no_truncate
             BEFORE TRUNCATE ON public.%I
             FOR EACH STATEMENT
             EXECUTE FUNCTION
                 public.monitoreo_051_no_borrar()',
            v_tabla
        );

        EXECUTE format(
            'ALTER TABLE public.%I
             ENABLE ROW LEVEL SECURITY',
            v_tabla
        );

        IF v_tabla <> 'recursos_curso' THEN

            EXECUTE format(
                'CREATE POLICY bloquear_clientes
                 ON public.%I
                 AS RESTRICTIVE
                 FOR ALL
                 TO anon, authenticated
                 USING (false)
                 WITH CHECK (false)',
                v_tabla
            );

        END IF;

        EXECUTE format(
            'REVOKE ALL ON public.%I
             FROM PUBLIC, anon, authenticated',
            v_tabla
        );

        EXECUTE format(
            'REVOKE INSERT, UPDATE, DELETE, TRUNCATE
             ON public.%I FROM service_role',
            v_tabla
        );

        EXECUTE format(
            'GRANT SELECT ON public.%I TO service_role',
            v_tabla
        );

    END LOOP;
END;
$$;

-- Reemplazar exclusivamente el trigger de fecha
-- de recursos_curso.

DROP TRIGGER actualizar_fecha
ON public.recursos_curso;

CREATE TRIGGER trg_99_monitoreo_version_sesion
AFTER INSERT OR UPDATE
ON public.recursos_curso
FOR EACH ROW
EXECUTE FUNCTION public.monitoreo_051_version_sesion();

CREATE TRIGGER trg_99_monitoreo_version_sesion
AFTER INSERT OR UPDATE
ON public.monitoreo_despliegues
FOR EACH ROW
EXECUTE FUNCTION public.monitoreo_051_version_sesion();

-- =====================================================
-- 20. GUARDADO TRANSACCIONAL
-- =====================================================

CREATE FUNCTION public.guardar_monitoreo_transaccional(
    p_tabla text,
    p_id uuid,
    p_updated_at_esperado timestamptz,
    p_datos jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_permitidos text[];
    v_cols text;
    v_vals text;
    v_set text;
    v_version timestamptz;
    v_resultado jsonb;
BEGIN
    PERFORM public.monitoreo_051_bloqueo();

    v_permitidos :=
        CASE p_tabla
            WHEN 'monitoreo_cursos' THEN ARRAY[
                'curso_semestre_id',
                'empresa_id',
                'di_id',
                'estado_mdi_id',
                'observacion_monitoreo'
            ]
            WHEN 'monitoreo_unidades' THEN ARRAY[
                'monitoreo_curso_id',
                'numero',
                'nombre',
                'activo'
            ]
            WHEN 'monitoreo_sesiones' THEN ARRAY[
                'monitoreo_curso_id',
                'unidad_id',
                'numero',
                'nombre',
                'tipo_sesion',
                'activo'
            ]
            WHEN 'monitoreo_despliegues' THEN ARRAY[
                'sesion_id',
                'responsable_ti_id'
            ]
            WHEN 'monitoreo_lms' THEN ARRAY[
                'curso_semestre_id',
                'programa_curricular',
                'planificacion_base',
                'ciclo_lms',
                'observacion_despliegue',
                'observacion_lms'
            ]
            WHEN 'recursos_curso' THEN ARRAY[
                'curso_semestre_id',
                'sesion_id',
                'tipo_recurso_id',
                'nombre',
                'enlace',
                'disenador_id',
                'tipo_personal',
                'fuera_horario',
                'estado_recurso_id',
                'activo'
            ]
            ELSE NULL
        END;

    IF v_permitidos IS NULL
        OR jsonb_typeof(p_datos) IS DISTINCT FROM 'object'
        OR p_datos = '{}'::jsonb
    THEN
        RAISE EXCEPTION 'DATOS_MONITOREO_INVALIDOS';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM jsonb_object_keys(p_datos) k
        WHERE NOT (k = ANY(v_permitidos))
    ) THEN
        RAISE EXCEPTION 'CAMPO_MONITOREO_NO_PERMITIDO';
    END IF;

    SELECT
        string_agg(format('%I', k), ',' ORDER BY k),
        string_agg(format('x.%I', k), ',' ORDER BY k),
        string_agg(format('%I=x.%I', k, k), ',' ORDER BY k)
    INTO v_cols, v_vals, v_set
    FROM jsonb_object_keys(p_datos) k;

    IF p_id IS NULL THEN

        IF p_updated_at_esperado IS NOT NULL THEN
            RAISE EXCEPTION 'VERSION_INICIAL_INVALIDA';
        END IF;

        EXECUTE format(
            'INSERT INTO public.%I AS t (%s)
             SELECT %s
             FROM jsonb_populate_record(
                 NULL::public.%I, $1
             ) x
             RETURNING to_jsonb(t)',
            p_tabla,
            v_cols,
            v_vals,
            p_tabla
        )
        INTO v_resultado
        USING p_datos;

    ELSE

        EXECUTE format(
            'SELECT updated_at
             FROM public.%I
             WHERE id = $1
             FOR UPDATE',
            p_tabla
        )
        INTO v_version
        USING p_id;

        IF v_version IS NULL THEN
            RAISE EXCEPTION
                'REGISTRO_MONITOREO_NO_ENCONTRADO';
        END IF;

        IF v_version IS DISTINCT FROM p_updated_at_esperado
        THEN
            RAISE EXCEPTION
                'VERSION_MONITOREO_DESACTUALIZADA';
        END IF;

        EXECUTE format(
            'UPDATE public.%I t
             SET %s
             FROM jsonb_populate_record(
                 NULL::public.%I, $1
             ) x
             WHERE t.id = $2
             RETURNING to_jsonb(t)',
            p_tabla,
            v_set,
            p_tabla
        )
        INTO v_resultado
        USING p_datos, p_id;

    END IF;

    RETURN v_resultado;
END;
$$;

-- =====================================================
-- 21. IMPLEMENTACION TRANSACCIONAL
-- =====================================================

CREATE FUNCTION public.implementar_monitoreo_transaccional(
    p_sesion_id uuid,
    p_updated_at_esperado timestamptz,
    p_recurso_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_sesion public.monitoreo_sesiones%ROWTYPE;
    v_estado uuid;
    v_total integer;
    v_cambios integer;
    v_finalizados integer;
BEGIN
    PERFORM public.monitoreo_051_bloqueo();

    SELECT *
    INTO v_sesion
    FROM public.monitoreo_sesiones
    WHERE id = p_sesion_id
    FOR UPDATE;

    IF NOT FOUND
        OR NOT v_sesion.activo
        OR v_sesion.tipo_sesion <> 'recursos'
    THEN
        RAISE EXCEPTION
            'SESION_IMPLEMENTACION_INVALIDA';
    END IF;

    IF v_sesion.updated_at
        IS DISTINCT FROM p_updated_at_esperado
    THEN
        RAISE EXCEPTION
            'VERSION_SESION_DESACTUALIZADA';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.monitoreo_despliegues
        WHERE sesion_id = p_sesion_id
    ) THEN
        RAISE EXCEPTION
            'TI_REQUERIDO_PARA_IMPLEMENTAR';
    END IF;

    SELECT id
    INTO STRICT v_estado
    FROM public.estados_recurso
    WHERE codigo = 'implementado'
    AND activo
    FOR SHARE;

    IF p_recurso_id IS NOT NULL
        AND NOT EXISTS (
            SELECT 1
            FROM public.recursos_curso
            WHERE id = p_recurso_id
            AND sesion_id = p_sesion_id
            AND activo
        )
    THEN
        RAISE EXCEPTION
            'RECURSO_NO_PERTENECE_SESION';
    END IF;

    SELECT COUNT(*)
    INTO v_total
    FROM public.recursos_curso
    WHERE sesion_id = p_sesion_id
    AND activo;

    IF v_total = 0 THEN
        RAISE EXCEPTION 'SESION_SIN_RECURSOS';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.recursos_curso r
        JOIN public.estados_recurso e
            ON e.id = r.estado_recurso_id
        WHERE r.sesion_id = p_sesion_id
        AND r.activo
        AND (
            p_recurso_id IS NULL
            OR r.id = p_recurso_id
        )
        AND e.codigo NOT IN (
            'aprobado',
            'implementado'
        )
    ) THEN
        RAISE EXCEPTION
            'RECURSOS_PENDIENTES_DE_APROBACION';
    END IF;

    UPDATE public.recursos_curso r
    SET estado_recurso_id = v_estado
    FROM public.estados_recurso e
    WHERE r.estado_recurso_id = e.id
    AND e.codigo = 'aprobado'
    AND r.sesion_id = p_sesion_id
    AND r.activo
    AND (
        p_recurso_id IS NULL
        OR r.id = p_recurso_id
    );

    GET DIAGNOSTICS v_cambios = ROW_COUNT;

    SELECT COUNT(*)
    INTO v_finalizados
    FROM public.recursos_curso
    WHERE sesion_id = p_sesion_id
    AND activo
    AND estado_recurso_id = v_estado;

    SELECT *
    INTO v_sesion
    FROM public.monitoreo_sesiones
    WHERE id = p_sesion_id;

    RETURN jsonb_build_object(
        'sesion_id', p_sesion_id,
        'recursos_activos', v_total,
        'implementados', v_finalizados,
        'actualizados', v_cambios,
        'estado',
            CASE
                WHEN v_finalizados = v_total
                    THEN 'finalizado'
                ELSE 'en_despliegue'
            END,
        'updated_at', v_sesion.updated_at
    );
END;
$$;

-- =====================================================
-- 22. VISTA DE AVANCE POR SESION
-- =====================================================

CREATE VIEW public.v_monitoreo_avance_sesiones
WITH (security_invoker = true)
AS
SELECT
    s.id AS sesion_id,
    s.monitoreo_curso_id,
    s.tipo_sesion,
    s.activo,
    s.updated_at,

    d.responsable_ti_id,

    COUNT(r.id) FILTER (
        WHERE r.activo
    ) AS recursos_activos,

    COUNT(r.id) FILTER (
        WHERE r.activo
        AND e.codigo = 'aprobado'
    ) AS recursos_aprobados,

    COUNT(r.id) FILTER (
        WHERE r.activo
        AND e.codigo = 'implementado'
    ) AS recursos_implementados,

    CASE
        WHEN s.tipo_sesion = 'evaluacion'
            THEN 'evaluacion'

        WHEN COUNT(r.id) FILTER (
            WHERE r.activo
        ) > 0

        AND COUNT(r.id) FILTER (
            WHERE r.activo
        ) = COUNT(r.id) FILTER (
            WHERE r.activo
            AND e.codigo = 'implementado'
        )
            THEN 'finalizado'

        WHEN d.id IS NOT NULL
            THEN 'en_despliegue'

        ELSE 'pendiente'

    END AS estado_despliegue

FROM public.monitoreo_sesiones s

LEFT JOIN public.monitoreo_despliegues d
    ON d.sesion_id = s.id

LEFT JOIN public.recursos_curso r
    ON r.sesion_id = s.id

LEFT JOIN public.estados_recurso e
    ON e.id = r.estado_recurso_id

GROUP BY
    s.id,
    d.id,
    d.responsable_ti_id;

REVOKE ALL
ON public.v_monitoreo_avance_sesiones
FROM PUBLIC, anon, authenticated;

GRANT SELECT
ON public.v_monitoreo_avance_sesiones
TO service_role;

-- =====================================================
-- 23. SEGURIDAD DE FUNCIONES
-- =====================================================

DO $$
DECLARE
    v_funcion record;
BEGIN
    FOR v_funcion IN
        SELECT p.oid::regprocedure AS firma
        FROM pg_proc p
        JOIN pg_namespace n
            ON n.oid = p.pronamespace
        WHERE n.nspname = 'public'
        AND (
            p.proname LIKE 'monitoreo_051_%'
            OR p.proname IN (
                'guardar_monitoreo_transaccional',
                'implementar_monitoreo_transaccional'
            )
        )
    LOOP

        EXECUTE format(
            'REVOKE ALL ON FUNCTION %s
             FROM PUBLIC, anon, authenticated',
            v_funcion.firma
        );

        EXECUTE format(
            'GRANT EXECUTE ON FUNCTION %s
             TO service_role',
            v_funcion.firma
        );

    END LOOP;
END;
$$;

-- =====================================================
-- FIN DE LA MIGRACION 051
-- =====================================================

COMMIT;