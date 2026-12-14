BEGIN;

-- =====================================================
-- SIMRA - MIGRACION 052
-- CATALOGOS OFICIALES LMS
-- Fuente: monitoreo_actual(2).xlsx
-- Hoja: Dataset
-- =====================================================


-- =====================================================
-- 1. PROGRAMAS CURRICULARES
-- =====================================================

CREATE TABLE public.programas_curriculares (
    id uuid PRIMARY KEY
        DEFAULT gen_random_uuid(),

    nombre text NOT NULL UNIQUE,

    orden integer NOT NULL
        DEFAULT 100,

    activo boolean NOT NULL
        DEFAULT true,

    created_at timestamptz NOT NULL
        DEFAULT clock_timestamp(),

    updated_at timestamptz NOT NULL
        DEFAULT clock_timestamp(),

    CONSTRAINT programas_curriculares_nombre_check
        CHECK (
            char_length(btrim(nombre))
                BETWEEN 1 AND 100
            AND nombre = btrim(nombre)
        ),

    CONSTRAINT programas_curriculares_orden_check
        CHECK (orden >= 1)
);

CREATE UNIQUE INDEX programas_curriculares_nombre_uidx
ON public.programas_curriculares (
    lower(btrim(nombre))
);

COMMENT ON TABLE public.programas_curriculares
IS 'Catalogo oficial de programas curriculares LMS.';


-- =====================================================
-- 2. PLANIFICACIONES BASE
-- =====================================================

CREATE TABLE public.planificaciones_base (
    id uuid PRIMARY KEY
        DEFAULT gen_random_uuid(),

    nombre text NOT NULL UNIQUE,

    orden integer NOT NULL
        DEFAULT 100,

    activo boolean NOT NULL
        DEFAULT true,

    created_at timestamptz NOT NULL
        DEFAULT clock_timestamp(),

    updated_at timestamptz NOT NULL
        DEFAULT clock_timestamp(),

    CONSTRAINT planificaciones_base_nombre_check
        CHECK (
            char_length(btrim(nombre))
                BETWEEN 1 AND 100
            AND nombre = btrim(nombre)
        ),

    CONSTRAINT planificaciones_base_orden_check
        CHECK (orden >= 1)
);

CREATE UNIQUE INDEX planificaciones_base_nombre_uidx
ON public.planificaciones_base (
    lower(btrim(nombre))
);

COMMENT ON TABLE public.planificaciones_base
IS 'Catalogo oficial de planificaciones base LMS.';


-- =====================================================
-- 3. CICLOS LMS
-- =====================================================

CREATE TABLE public.ciclos_lms (
    id uuid PRIMARY KEY
        DEFAULT gen_random_uuid(),

    nombre text NOT NULL UNIQUE,

    orden integer NOT NULL
        DEFAULT 100,

    activo boolean NOT NULL
        DEFAULT true,

    created_at timestamptz NOT NULL
        DEFAULT clock_timestamp(),

    updated_at timestamptz NOT NULL
        DEFAULT clock_timestamp(),

    CONSTRAINT ciclos_lms_nombre_check
        CHECK (
            char_length(btrim(nombre))
                BETWEEN 1 AND 100
            AND nombre = btrim(nombre)
        ),

    CONSTRAINT ciclos_lms_orden_check
        CHECK (orden >= 1)
);

CREATE UNIQUE INDEX ciclos_lms_nombre_uidx
ON public.ciclos_lms (
    lower(btrim(nombre))
);

COMMENT ON TABLE public.ciclos_lms
IS 'Catalogo de ciclos utilizados en la plataforma LMS.';


-- =====================================================
-- 4. CARGA OFICIAL DE PROGRAMAS CURRICULARES
-- Dataset - Columna U
-- 33 registros
-- =====================================================

INSERT INTO public.programas_curriculares (
    nombre,
    orden
)
VALUES
    ('Cursos Generales', 1),
    ('Vinculación con el Medio', 2),
    ('Cursos Libres', 3),
    ('Acreditación', 4),
    ('Escuela de Misiones', 5),
    ('Ingeniería Industrial', 6),
    ('Escuela de Docentes', 7),
    ('Adm. Gestión Empresarial', 8),
    ('General 2024', 9),
    ('Adm. Gestion Empresarial 2024', 10),
    ('Educación 2024', 11),
    ('Administración 2024', 12),
    ('Nutrición Humana 2024', 13),
    ('Ing. Industrias Alimentarias 2024', 14),
    ('Ingeniería Civil 2024', 15),
    ('Ing. de Sistemas 2025', 16),
    ('Derecho', 17),
    ('General FIA', 18),
    ('Educación', 19),
    ('Comunicaciónes', 20),
    ('Teologia', 21),
    ('Enfermería', 22),
    ('Psicología', 23),
    ('Nutrición Humana', 24),
    ('Marketing y Negocios Internacionales', 25),
    ('Administración', 26),
    ('Contabilidad y Gestión Tributaria', 27),
    ('Ingeniería de Industrias Alimentarias', 28),
    ('Ingeniería Ambiental', 29),
    ('Ingeniería Civil', 30),
    ('Arquitectura', 31),
    ('Curricular Medicina', 32),
    ('Acompañamiento Docentes', 33);


-- =====================================================
-- 5. CARGA OFICIAL DE PLANIFICACIONES BASE
-- Dataset - Columna W
-- 61 registros unicos
-- =====================================================

INSERT INTO public.planificaciones_base (
    nombre,
    orden
)
VALUES
    ('Ing. de Sistemas 2023', 1),
    ('Ing. de Sistemas 2024', 2),
    ('Vinculación con el Medio', 3),
    ('Cursos Libres', 4),
    ('Acreditación', 5),
    ('Servicio Voluntario Adventista', 6),
    ('Ingeniería Industrial', 7),
    ('Docentes', 8),
    ('Adm. Gestión Empresarial', 9),
    ('General 2024', 10),
    ('Talleres para la Vida', 11),
    ('Formación Cristiana Antes', 12),
    ('Adm. Gestion Empresarial 2024', 13),
    ('Educación 2024', 14),
    ('Inicial 2024', 15),
    ('Primaria 2024', 16),
    ('Lingüística e Ingles 2024', 17),
    ('Música y Arte 2024', 18),
    ('Educación Física 2024', 19),
    ('Administración 2024', 20),
    ('Nutrición Humana 2024', 21),
    ('Ingeniería de Industrias Alimentarias 2024', 22),
    ('Ingeniería Civil 2024', 23),
    ('Ing. de Sistemas 2025', 24),
    ('Derecho', 25),
    ('Ciencias de la Ingeniería', 26),
    ('Solución de Problemas Ciencias de Ingeniería', 27),
    ('Proyectos de Vinculación', 28),
    ('Educación General', 29),
    ('Inicial', 30),
    ('Primaria', 31),
    ('Lingüística e Ingles', 32),
    ('Música y Arte', 33),
    ('Educación Física', 34),
    ('Egresados', 35),
    ('Comunicaciónes', 36),
    ('Teologia', 37),
    ('Enfermería', 38),
    ('Tesis Enfermería', 39),
    ('Perfil de Egreso', 40),
    ('Psicología', 41),
    ('Diplomado Psicología', 42),
    ('Nutrición Humana', 43),
    ('Perfil de Egreso Nutrición', 44),
    ('Marketing y Negocios Internacionales', 45),
    ('Administración', 46),
    ('Tesis Administración', 47),
    ('Cursos Externos', 48),
    ('Contabilidad, Gestión Tributaria y Aduanera', 49),
    ('Ingeniería de Industrias Alimentarias', 50),
    ('Ingeniería Ambiental', 51),
    ('Tesis Ingeniería Ambiental', 52),
    ('Ingeniería Civil', 53),
    ('Arquitectura', 54),
    ('Tesis Arquitectura', 55),
    ('Anual Medicina 2024', 56),
    ('T. M. en Terapia Física y Rehabilitación', 57),
    ('T.M Laboratorio Clínico y Anatomía Patológica', 58),
    ('CEPRE MEDICINA', 59),
    ('Acompañamiento Docentes', 60),
    ('General 2023', 61);


-- =====================================================
-- 6. CARGA OFICIAL DE CICLOS LMS
-- Dataset - Columna Y
-- 10 registros
-- =====================================================

INSERT INTO public.ciclos_lms (
    nombre,
    orden
)
VALUES
    ('I', 1),
    ('II', 2),
    ('III', 3),
    ('IV', 4),
    ('V', 5),
    ('VI', 6),
    ('VII', 7),
    ('VIII', 8),
    ('IX', 9),
    ('X', 10);


-- =====================================================
-- 7. PROTEGER DENOMINACIONES Y VERSIONES
-- =====================================================

CREATE FUNCTION public.catalogos_lms_052_validar()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN

    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.created_at IS DISTINCT FROM OLD.created_at
    THEN
        RAISE EXCEPTION
            'IDENTIDAD_CATALOGO_LMS_INMUTABLE';
    END IF;

    IF NEW.nombre IS DISTINCT FROM OLD.nombre
    THEN
        RAISE EXCEPTION
            'NOMBRE_CATALOGO_LMS_INMUTABLE';
    END IF;

    NEW.updated_at := greatest(
        clock_timestamp(),
        OLD.updated_at + interval '1 microsecond'
    );

    RETURN NEW;

END;
$function$;


-- =====================================================
-- 8. SEGURIDAD, PERMISOS Y PROTECCIONES
-- =====================================================

DO $block$
DECLARE

    v_tabla text;

BEGIN

    FOREACH v_tabla IN ARRAY ARRAY[
        'programas_curriculares',
        'planificaciones_base',
        'ciclos_lms'
    ]

    LOOP

        -- Control de versiones e identidad.

        EXECUTE format(
            'CREATE TRIGGER trg_10_catalogos_lms_validar
             BEFORE UPDATE ON public.%I
             FOR EACH ROW
             EXECUTE FUNCTION
                 public.catalogos_lms_052_validar()',
            v_tabla
        );

        -- Impedir eliminacion fisica.

        EXECUTE format(
            'CREATE TRIGGER trg_proteger_catalogo_monitoreo
             BEFORE DELETE ON public.%I
             FOR EACH ROW
             EXECUTE FUNCTION
                 public.proteger_catalogo_monitoreo()',
            v_tabla
        );

        -- Impedir vaciado de tablas.

        EXECUTE format(
            'CREATE TRIGGER trg_proteger_truncate_monitoreo
             BEFORE TRUNCATE ON public.%I
             FOR EACH STATEMENT
             EXECUTE FUNCTION
                 public.proteger_catalogo_monitoreo()',
            v_tabla
        );

        -- Seguridad RLS.

        EXECUTE format(
            'ALTER TABLE public.%I
             ENABLE ROW LEVEL SECURITY',
            v_tabla
        );

        -- Retirar permisos generales.

        EXECUTE format(
            'REVOKE ALL ON TABLE public.%I
             FROM PUBLIC, anon,
                  authenticated, service_role',
            v_tabla
        );

        -- Permitir operaciones desde el servidor.

        EXECUTE format(
            'GRANT SELECT, INSERT, UPDATE
             ON TABLE public.%I
             TO service_role',
            v_tabla
        );

        -- Bloquear acceso directo desde clientes.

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

        -- Optimizar consultas de selectores.

        EXECUTE format(
            'CREATE INDEX %I
             ON public.%I (activo, orden, nombre)',
            'idx_' || v_tabla || '_activo_orden',
            v_tabla
        );

    END LOOP;

END;
$block$;


-- =====================================================
-- 9. PROTEGER FUNCIONES INTERNAS
-- =====================================================

REVOKE ALL ON FUNCTION
    public.catalogos_lms_052_validar()
FROM PUBLIC, anon, authenticated, service_role;


-- =====================================================
-- 10. VALIDAR CARGA INICIAL
-- =====================================================

DO $block$
BEGIN

    IF (
        SELECT count(*)
        FROM public.programas_curriculares
    ) <> 33
    THEN
        RAISE EXCEPTION
            'CARGA_PROGRAMAS_CURRICULARES_INCORRECTA';
    END IF;

    IF (
        SELECT count(*)
        FROM public.planificaciones_base
    ) <> 61
    THEN
        RAISE EXCEPTION
            'CARGA_PLANIFICACIONES_BASE_INCORRECTA';
    END IF;

    IF (
        SELECT count(*)
        FROM public.ciclos_lms
    ) <> 10
    THEN
        RAISE EXCEPTION
            'CARGA_CICLOS_LMS_INCORRECTA';
    END IF;

END;
$block$;

COMMIT;