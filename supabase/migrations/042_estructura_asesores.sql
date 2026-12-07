BEGIN;

-- =============================================
-- MIGRACION 042
-- ESTRUCTURA DE ASESORES Y SERVICIOS
-- =============================================


-- =============================================
-- 1. ADECUAR CATALOGO DE ASESORES
-- =============================================

ALTER TABLE public.asesores

ADD COLUMN tipo_asesor text NOT NULL
    DEFAULT 'persona_externa',

ADD COLUMN docente_id uuid,

ADD COLUMN razon_social text,

ADD COLUMN activo boolean NOT NULL
    DEFAULT true;


-- Los docentes vinculados y las empresas
-- no necesitan nombres y apellidos duplicados.

ALTER TABLE public.asesores

ALTER COLUMN nombres DROP NOT NULL,

ALTER COLUMN apellidos DROP NOT NULL;


-- =============================================
-- 2. RELACION CON DOCENTES EXISTENTES
-- =============================================

ALTER TABLE public.asesores

ADD CONSTRAINT asesores_docente_id_fkey

FOREIGN KEY (docente_id)

REFERENCES public.docentes(id)

ON DELETE RESTRICT;


-- Un docente solo puede tener un registro
-- dentro del catalogo de asesores.

ALTER TABLE public.asesores

ADD CONSTRAINT asesores_docente_id_key

UNIQUE (docente_id);


-- =============================================
-- 3. TIPOS DE ASESORES PERMITIDOS
-- =============================================

ALTER TABLE public.asesores

ADD CONSTRAINT asesores_tipo_check

CHECK (

    tipo_asesor IN (

        'docente',

        'persona_externa',

        'empresa_externa'

    )

);


-- =============================================
-- 4. VALIDAR IDENTIDAD SEGUN TIPO
-- =============================================

ALTER TABLE public.asesores

ADD CONSTRAINT asesores_identidad_check

CHECK (

    (

        tipo_asesor = 'docente'

        AND docente_id IS NOT NULL

        AND nombres IS NULL

        AND apellidos IS NULL

        AND razon_social IS NULL

    )

    OR

    (

        tipo_asesor = 'persona_externa'

        AND docente_id IS NULL

        AND nombres IS NOT NULL

        AND btrim(nombres) <> ''

        AND apellidos IS NOT NULL

        AND btrim(apellidos) <> ''

        AND razon_social IS NULL

    )

    OR

    (

        tipo_asesor = 'empresa_externa'

        AND docente_id IS NULL

        AND nombres IS NULL

        AND apellidos IS NULL

        AND razon_social IS NOT NULL

        AND btrim(razon_social) <> ''

    )

);


-- =============================================
-- 5. ADECUAR SERVICIOS DE ASESORIA
-- =============================================

-- Generalizar cantidad y tarifa para
-- admitir cursos y sesiones.

ALTER TABLE public.pagos_asesores

RENAME COLUMN cantidad_cursos TO cantidad;


ALTER TABLE public.pagos_asesores

RENAME COLUMN costo_por_curso TO monto_unitario;


-- Retirar el valor predeterminado en BD.
-- La interfaz sugerira 800 para cursos.

ALTER TABLE public.pagos_asesores

ALTER COLUMN monto_unitario DROP DEFAULT;


-- =============================================
-- 6. PERMITIR MULTIPLES SERVICIOS
-- =============================================

ALTER TABLE public.pagos_asesores

DROP CONSTRAINT
    pagos_asesores_asesor_id_semestre_id_escuela_id_key;


-- =============================================
-- 7. NUEVOS CAMPOS ECONOMICOS
-- =============================================

ALTER TABLE public.pagos_asesores

ADD COLUMN modalidad text NOT NULL
    DEFAULT 'curso',

ADD COLUMN estado_administrativo text NOT NULL
    DEFAULT 'Pendiente',

ADD COLUMN monto_desembolsado numeric(14,2)
    NOT NULL DEFAULT 0,

ADD COLUMN descripcion text;


-- =============================================
-- 8. VALIDAR MODALIDAD
-- =============================================

ALTER TABLE public.pagos_asesores

ADD CONSTRAINT pagos_asesores_modalidad_check

CHECK (

    modalidad IN (

        'curso',

        'sesion'

    )

);


-- =============================================
-- 9. ESTADOS ADMINISTRATIVOS
-- =============================================

ALTER TABLE public.pagos_asesores

ADD CONSTRAINT pagos_asesores_estado_check

CHECK (

    estado_administrativo IN (

        'Pendiente',

        'En proceso',

        'Aprobado'

    )

);


-- =============================================
-- 10. LIMITES MONETARIOS
-- =============================================

ALTER TABLE public.pagos_asesores

ADD CONSTRAINT pagos_asesores_monto_unitario_check

CHECK (

    monto_unitario >= 0

    AND monto_unitario <= 9999999999.99

);


ALTER TABLE public.pagos_asesores

ADD CONSTRAINT pagos_asesores_total_maximo_check

CHECK (

    cantidad * monto_unitario <= 999999999999.99

);


-- =============================================
-- 11. IMPORTE TOTAL AUTOMATICO
-- =============================================

ALTER TABLE public.pagos_asesores

ADD COLUMN monto_total numeric(14,2)

GENERATED ALWAYS AS (

    cantidad * monto_unitario

) STORED;


-- =============================================
-- 12. PROTEGER SALDO FINANCIERO
-- =============================================

ALTER TABLE public.pagos_asesores

ADD CONSTRAINT pagos_asesores_desembolsado_check

CHECK (

    monto_desembolsado >= 0

    AND monto_desembolsado <= monto_total

);


-- =============================================
-- 13. INDICES DE CONSULTA
-- =============================================

CREATE INDEX idx_asesores_tipo_activo

ON public.asesores (

    tipo_asesor,

    activo

);


CREATE INDEX idx_pagos_asesores_periodo_asesor

ON public.pagos_asesores (

    semestre_id,

    asesor_id,

    escuela_id,

    modalidad

);


-- =============================================
-- 14. CONTROL MONOTONICO DE VERSIONES
-- =============================================

DROP TRIGGER IF EXISTS actualizar_fecha

ON public.asesores;


DROP TRIGGER IF EXISTS actualizar_fecha

ON public.pagos_asesores;


CREATE TRIGGER trg_98_version_economica

BEFORE UPDATE

ON public.asesores

FOR EACH ROW

EXECUTE FUNCTION
    public.actualizar_version_economica();


CREATE TRIGGER trg_98_version_economica

BEFORE UPDATE

ON public.pagos_asesores

FOR EACH ROW

EXECUTE FUNCTION
    public.actualizar_version_economica();


-- =============================================
-- 15. BLOQUEO ECONOMICO COMPARTIDO
-- =============================================

CREATE TRIGGER trg_00_bloqueo_economico_sentencia

BEFORE INSERT OR UPDATE OR DELETE

ON public.asesores

FOR EACH STATEMENT

EXECUTE FUNCTION
    public.bloquear_operacion_economica();


CREATE TRIGGER trg_00_bloqueo_economico_sentencia

BEFORE INSERT OR UPDATE OR DELETE

ON public.pagos_asesores

FOR EACH STATEMENT

EXECUTE FUNCTION
    public.bloquear_operacion_economica();


-- =============================================
-- 16. SEGURIDAD RLS
-- =============================================

ALTER TABLE public.asesores

ENABLE ROW LEVEL SECURITY;


ALTER TABLE public.pagos_asesores

ENABLE ROW LEVEL SECURITY;


-- =============================================
-- 17. RESTRINGIR ESCRITURAS DIRECTAS
-- =============================================

REVOKE ALL

ON TABLE public.asesores

FROM PUBLIC, anon, authenticated, service_role;


REVOKE ALL

ON TABLE public.pagos_asesores

FROM PUBLIC, anon, authenticated, service_role;


GRANT SELECT

ON TABLE public.asesores

TO service_role;


GRANT SELECT

ON TABLE public.pagos_asesores

TO service_role;


-- =============================================
-- 18. DOCUMENTACION
-- =============================================

COMMENT ON TABLE public.asesores

IS 'Catalogo de asesores academicos vinculados
a docentes registrados, personas externas
o empresas externas.';


COMMENT ON COLUMN public.asesores.docente_id

IS 'Relacion opcional con un docente existente.
Sus datos personales se consultan desde docentes.';


COMMENT ON TABLE public.pagos_asesores

IS 'Servicios de asesoria academica valorizados
por semestre, escuela, modalidad, cantidad
y tarifa unitaria.';


COMMENT ON COLUMN public.pagos_asesores.monto_total

IS 'Importe calculado automaticamente mediante
cantidad multiplicada por monto unitario.';


COMMENT ON COLUMN public.pagos_asesores.monto_desembolsado

IS 'Importe efectivamente desembolsado.
Su actualizacion se realizara mediante
operaciones transaccionales autorizadas.';


COMMIT;