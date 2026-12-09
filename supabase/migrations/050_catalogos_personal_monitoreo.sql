BEGIN;

-- =============================================
-- 1. EMPRESAS RESPONSABLES DE RECURSOS
-- =============================================

CREATE TABLE public.empresas_recursos (
    id uuid PRIMARY KEY
        DEFAULT gen_random_uuid(),

    codigo text NOT NULL,

    nombre text NOT NULL,

    activo boolean NOT NULL
        DEFAULT true,

    created_at timestamptz NOT NULL
        DEFAULT now(),

    updated_at timestamptz NOT NULL
        DEFAULT now(),

    CONSTRAINT empresas_recursos_codigo_check
        CHECK (
            char_length(btrim(codigo))
                BETWEEN 1 AND 30
            AND codigo = upper(btrim(codigo))
        ),

    CONSTRAINT empresas_recursos_nombre_check
        CHECK (
            char_length(btrim(nombre))
                BETWEEN 2 AND 150
        ),

    CONSTRAINT empresas_recursos_codigo_key
        UNIQUE (codigo)
);

CREATE UNIQUE INDEX empresas_recursos_nombre_uidx
ON public.empresas_recursos (
    lower(btrim(nombre))
);

COMMENT ON TABLE public.empresas_recursos
IS 'Catalogo EMP del Monitoreo Academico.';


-- =============================================
-- 2. DISENADORES INSTRUCCIONALES
-- =============================================

CREATE TABLE public.disenadores_instruccionales (
    id uuid PRIMARY KEY
        DEFAULT gen_random_uuid(),

    nombres text NOT NULL,

    apellidos text NOT NULL,

    activo boolean NOT NULL
        DEFAULT true,

    created_at timestamptz NOT NULL
        DEFAULT now(),

    updated_at timestamptz NOT NULL
        DEFAULT now(),

    CONSTRAINT di_nombres_check
        CHECK (
            char_length(btrim(nombres))
                BETWEEN 1 AND 100
        ),

    CONSTRAINT di_apellidos_check
        CHECK (
            char_length(btrim(apellidos))
                BETWEEN 1 AND 100
        )
);

COMMENT ON TABLE public.disenadores_instruccionales
IS 'Personal encargado de coordinar el MDI con el docente. No representa cuentas de usuario.';


-- =============================================
-- 3. RESPONSABLES TI
-- =============================================

CREATE TABLE public.responsables_ti (
    id uuid PRIMARY KEY
        DEFAULT gen_random_uuid(),

    nombres text NOT NULL,

    apellidos text NOT NULL,

    activo boolean NOT NULL
        DEFAULT true,

    created_at timestamptz NOT NULL
        DEFAULT now(),

    updated_at timestamptz NOT NULL
        DEFAULT now(),

    CONSTRAINT responsables_ti_nombres_check
        CHECK (
            char_length(btrim(nombres))
                BETWEEN 1 AND 100
        ),

    CONSTRAINT responsables_ti_apellidos_check
        CHECK (
            char_length(btrim(apellidos))
                BETWEEN 1 AND 100
        )
);

COMMENT ON TABLE public.responsables_ti
IS 'Personal responsable del despliegue de sesiones y recursos en el LMS.';


-- =============================================
-- 4. AMPLIAR DISENADORES EXISTENTES
-- =============================================

ALTER TABLE public.disenadores

ADD COLUMN tipo_personal text,

ADD COLUMN activo boolean NOT NULL
    DEFAULT true,

ADD CONSTRAINT disenadores_tipo_personal_check
    CHECK (
        tipo_personal IN (
            'Interno',
            'Externo'
        )
    );

COMMENT ON COLUMN public.disenadores.tipo_personal
IS 'Clasificacion del disenador. NULL representa personal antiguo pendiente de clasificar.';

COMMENT ON COLUMN public.disenadores.activo
IS 'Disponibilidad para nuevas asignaciones de recursos.';


-- =============================================
-- 5. AMPLIAR TIPOS DE RECURSOS
-- =============================================

ALTER TABLE public.tipos_recurso

ADD COLUMN activo boolean NOT NULL
    DEFAULT true,

ADD COLUMN orden integer NOT NULL
    DEFAULT 100,

ADD CONSTRAINT tipos_recurso_orden_check
    CHECK (orden >= 1);

UPDATE public.tipos_recurso
SET orden = 1
WHERE nombre = 'Ebook';

UPDATE public.tipos_recurso
SET orden = 2
WHERE nombre = 'Rise';

INSERT INTO public.tipos_recurso (
    nombre,
    activo,
    orden
)
VALUES
    ('PPT', true, 3),
    ('Video', true, 4)
ON CONFLICT (nombre)
DO NOTHING;


-- =============================================
-- 6. ESTADOS MDI
-- =============================================

CREATE TABLE public.estados_mdi (
    id uuid PRIMARY KEY
        DEFAULT gen_random_uuid(),

    codigo text NOT NULL UNIQUE,

    nombre text NOT NULL,

    color text NOT NULL,

    orden integer NOT NULL,

    activo boolean NOT NULL
        DEFAULT true,

    created_at timestamptz NOT NULL
        DEFAULT now(),

    updated_at timestamptz NOT NULL
        DEFAULT now(),

    CONSTRAINT estados_mdi_codigo_check
        CHECK (
            codigo ~ '^[a-z][a-z0-9_]{0,49}$'
        ),

    CONSTRAINT estados_mdi_nombre_check
        CHECK (
            char_length(btrim(nombre))
                BETWEEN 1 AND 100
        ),

    CONSTRAINT estados_mdi_color_check
        CHECK (
            color ~ '^#[0-9A-Fa-f]{6}$'
        ),

    CONSTRAINT estados_mdi_orden_check
        CHECK (orden >= 1)
);

CREATE UNIQUE INDEX estados_mdi_nombre_uidx
ON public.estados_mdi (
    lower(btrim(nombre))
);

INSERT INTO public.estados_mdi (
    codigo,
    nombre,
    color,
    orden
)
VALUES
    (
        'pendiente',
        'Pendiente',
        '#64748b',
        1
    ),
    (
        'en_proceso',
        'En proceso',
        '#2563eb',
        2
    ),
    (
        'por_validar',
        'Por validar',
        '#d97706',
        3
    ),
    (
        'terminado',
        'Terminado',
        '#16a34a',
        4
    );

COMMENT ON TABLE public.estados_mdi
IS 'Estados propios del Monitoreo Academico, independientes de las asignaciones docentes y del modulo economico.';


-- =============================================
-- 7. ESTADOS DE RECURSOS
-- =============================================

CREATE TABLE public.estados_recurso (
    id uuid PRIMARY KEY
        DEFAULT gen_random_uuid(),

    codigo text NOT NULL UNIQUE,

    nombre text NOT NULL,

    color text NOT NULL,

    orden integer NOT NULL,

    activo boolean NOT NULL
        DEFAULT true,

    created_at timestamptz NOT NULL
        DEFAULT now(),

    updated_at timestamptz NOT NULL
        DEFAULT now(),

    CONSTRAINT estados_recurso_codigo_check
        CHECK (
            codigo ~ '^[a-z][a-z0-9_]{0,49}$'
        ),

    CONSTRAINT estados_recurso_nombre_check
        CHECK (
            char_length(btrim(nombre))
                BETWEEN 1 AND 100
        ),

    CONSTRAINT estados_recurso_color_check
        CHECK (
            color ~ '^#[0-9A-Fa-f]{6}$'
        ),

    CONSTRAINT estados_recurso_orden_check
        CHECK (orden >= 1),

    CONSTRAINT estados_recurso_esenciales_check
        CHECK (
            codigo NOT IN (
                'aprobado',
                'implementado'
            )
            OR activo = true
        )
);

CREATE UNIQUE INDEX estados_recurso_nombre_uidx
ON public.estados_recurso (
    lower(btrim(nombre))
);

INSERT INTO public.estados_recurso (
    codigo,
    nombre,
    color,
    orden
)
VALUES
    (
        'sin_materiales',
        'Sin Materiales',
        '#94a3b8',
        1
    ),
    (
        'en_cola',
        'En Cola',
        '#64748b',
        2
    ),
    (
        'maquetacion',
        'Maquetación',
        '#0891b2',
        3
    ),
    (
        'disenando',
        'Diseñando',
        '#2563eb',
        4
    ),
    (
        'por_revisar',
        'Por Revisar',
        '#d97706',
        5
    ),
    (
        'observado',
        'Observado',
        '#dc2626',
        6
    ),
    (
        'aprobado',
        'Aprobado',
        '#16a34a',
        7
    ),
    (
        'implementado',
        'Implementado',
        '#0d9488',
        8
    );

COMMENT ON TABLE public.estados_recurso
IS 'Estados individuales de produccion y despliegue de recursos academicos. Evaluacion es un tipo de sesion, no un estado de recurso.';


-- =============================================
-- 8. PROTEGER CODIGOS TECNICOS DE ESTADOS
-- =============================================

CREATE FUNCTION
    public.proteger_codigo_estado_monitoreo()

RETURNS trigger

LANGUAGE plpgsql

SET search_path = ''

AS $function$
BEGIN

    IF NEW.codigo IS DISTINCT FROM OLD.codigo
    THEN
        RAISE EXCEPTION
            'CODIGO_ESTADO_MONITOREO_INMUTABLE';
    END IF;

    RETURN NEW;

END;
$function$;

CREATE TRIGGER trg_proteger_codigo_estado_mdi
BEFORE UPDATE
ON public.estados_mdi
FOR EACH ROW
EXECUTE FUNCTION
    public.proteger_codigo_estado_monitoreo();

CREATE TRIGGER trg_proteger_codigo_estado_recurso
BEFORE UPDATE
ON public.estados_recurso
FOR EACH ROW
EXECUTE FUNCTION
    public.proteger_codigo_estado_monitoreo();


-- =============================================
-- 9. VALIDAR NUEVOS DISENADORES
-- =============================================

CREATE FUNCTION
    public.validar_disenador_monitoreo()

RETURNS trigger

LANGUAGE plpgsql

SET search_path = ''

AS $function$
BEGIN

    IF NEW.tipo_personal IS NULL THEN
        RAISE EXCEPTION
            'TIPO_PERSONAL_DISENADOR_REQUERIDO';
    END IF;

    IF char_length(btrim(NEW.nombres))
        NOT BETWEEN 1 AND 100
    THEN
        RAISE EXCEPTION
            'NOMBRES_DISENADOR_INVALIDOS';
    END IF;

    IF char_length(btrim(NEW.apellidos))
        NOT BETWEEN 1 AND 100
    THEN
        RAISE EXCEPTION
            'APELLIDOS_DISENADOR_INVALIDOS';
    END IF;

    RETURN NEW;

END;
$function$;

CREATE TRIGGER trg_validar_disenador_monitoreo
BEFORE INSERT OR UPDATE
ON public.disenadores
FOR EACH ROW
EXECUTE FUNCTION
    public.validar_disenador_monitoreo();


-- =============================================
-- 10. PROTEGER ELIMINACION DE CATALOGOS
-- =============================================

CREATE FUNCTION
    public.proteger_catalogo_monitoreo()

RETURNS trigger

LANGUAGE plpgsql

SET search_path = ''

AS $function$
BEGIN

    RAISE EXCEPTION
        'CATALOGO_MONITOREO_NO_ELIMINABLE';

END;
$function$;


-- =============================================
-- 11. FECHAS, RLS Y PERMISOS
-- =============================================

DO $block$
DECLARE

    v_tabla text;

BEGIN

    FOREACH v_tabla IN ARRAY ARRAY[
        'empresas_recursos',
        'disenadores_instruccionales',
        'responsables_ti',
        'estados_mdi',
        'estados_recurso'
    ]

    LOOP

        EXECUTE format(
            'CREATE TRIGGER actualizar_fecha
             BEFORE UPDATE ON public.%I
             FOR EACH ROW
             EXECUTE FUNCTION
                 public.actualizar_fecha()',
            v_tabla
        );

        EXECUTE format(
            'ALTER TABLE public.%I
             ENABLE ROW LEVEL SECURITY',
            v_tabla
        );

        EXECUTE format(
            'REVOKE ALL ON TABLE public.%I
             FROM PUBLIC, anon,
                  authenticated, service_role',
            v_tabla
        );

        EXECUTE format(
            'GRANT SELECT, INSERT, UPDATE
             ON TABLE public.%I
             TO service_role',
            v_tabla
        );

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

    END LOOP;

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

        EXECUTE format(
            'CREATE TRIGGER
                 trg_proteger_catalogo_monitoreo
             BEFORE DELETE ON public.%I
             FOR EACH ROW
             EXECUTE FUNCTION
                 public.proteger_catalogo_monitoreo()',
            v_tabla
        );

        EXECUTE format(
            'CREATE TRIGGER
                 trg_proteger_truncate_monitoreo
             BEFORE TRUNCATE ON public.%I
             FOR EACH STATEMENT
             EXECUTE FUNCTION
                 public.proteger_catalogo_monitoreo()',
            v_tabla
        );

    END LOOP;

END;
$block$;


-- =============================================
-- 12. PERMISOS DE FUNCIONES
-- =============================================

REVOKE ALL ON FUNCTION
    public.proteger_codigo_estado_monitoreo(),
    public.validar_disenador_monitoreo(),
    public.proteger_catalogo_monitoreo()
FROM PUBLIC, anon, authenticated, service_role;


-- =============================================
-- 13. INDICES DE CONSULTA
-- =============================================

CREATE INDEX idx_empresas_recursos_activo
ON public.empresas_recursos (
    activo,
    codigo
);

CREATE INDEX idx_di_activo_apellidos
ON public.disenadores_instruccionales (
    activo,
    apellidos,
    nombres
);

CREATE INDEX idx_responsables_ti_activo_apellidos
ON public.responsables_ti (
    activo,
    apellidos,
    nombres
);

CREATE INDEX idx_disenadores_activo_tipo
ON public.disenadores (
    activo,
    tipo_personal,
    apellidos,
    nombres
);

CREATE INDEX idx_tipos_recurso_activo_orden
ON public.tipos_recurso (
    activo,
    orden
);

COMMIT;