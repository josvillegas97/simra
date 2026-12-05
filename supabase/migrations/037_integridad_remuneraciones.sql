BEGIN;

-- =============================================
-- MIGRACION 037
-- INTEGRIDAD ECONOMICA DE REMUNERACIONES
-- =============================================


-- =============================================
-- 1. VERIFICAR CONDICIONES INICIALES
-- =============================================

LOCK TABLE public.remuneraciones,
           public.desembolsos
IN ACCESS EXCLUSIVE MODE;

DO $migration$

BEGIN

    IF EXISTS (
        SELECT 1
        FROM public.remuneraciones
    ) OR EXISTS (
        SELECT 1
        FROM public.desembolsos
    ) THEN

        RAISE EXCEPTION
            'EXISTEN_REGISTROS_ECONOMICOS_PREVIOS';

    END IF;

END;

$migration$;


-- =============================================
-- 2. INCORPORAR CAMPOS ECONOMICOS
-- =============================================

ALTER TABLE public.remuneraciones

ADD COLUMN monto_base numeric(20,2) NOT NULL,

ADD COLUMN modalidad_calculo text
    NOT NULL DEFAULT 'completo',

ADD COLUMN porcentaje_descuento numeric(5,2),

ADD COLUMN justificacion_ajuste text,

ADD COLUMN monto_descuento numeric(20,2)

    GENERATED ALWAYS AS (
        monto_base - monto
    ) STORED;


-- =============================================
-- 3. VALIDAR MODALIDADES DE CALCULO
-- =============================================

ALTER TABLE public.remuneraciones

ADD CONSTRAINT remuneraciones_modalidad_check

CHECK (

    modalidad_calculo IN (
        'completo',
        'porcentual',
        'personalizado'
    )

);


-- =============================================
-- 4. VALIDAR IMPORTES ECONOMICOS
-- =============================================

ALTER TABLE public.remuneraciones

ADD CONSTRAINT remuneraciones_importes_check

CHECK (

    monto_base >= 0

    AND monto_base < 1000000000000000000

    AND monto >= 0

    AND monto <= monto_base

    AND monto_descuento >= 0

);


-- =============================================
-- 5. VALIDAR PORCENTAJE DE DESCUENTO
-- =============================================

ALTER TABLE public.remuneraciones

ADD CONSTRAINT remuneraciones_porcentaje_check

CHECK (

    (
        modalidad_calculo = 'porcentual'

        AND porcentaje_descuento IS NOT NULL

        AND porcentaje_descuento > 0

        AND porcentaje_descuento <= 100
    )

    OR

    (
        modalidad_calculo IN (
            'completo',
            'personalizado'
        )

        AND porcentaje_descuento IS NULL
    )

);


-- =============================================
-- 6. VALIDAR JUSTIFICACION
-- =============================================

ALTER TABLE public.remuneraciones

ADD CONSTRAINT remuneraciones_justificacion_check

CHECK (

    monto_descuento = 0

    OR

    (
        justificacion_ajuste IS NOT NULL

        AND btrim(justificacion_ajuste) <> ''
    )

);


-- =============================================
-- 7. CREAR HISTORIAL DE AJUSTES
-- =============================================

CREATE TABLE public.remuneraciones_historial (

    id uuid PRIMARY KEY
        DEFAULT gen_random_uuid(),

    remuneracion_id uuid NOT NULL

        REFERENCES public.remuneraciones(id)

        ON DELETE RESTRICT,

    tipo_operacion text NOT NULL

        CHECK (
            tipo_operacion IN (
                'creacion',
                'ajuste'
            )
        ),

    datos_anteriores jsonb,

    datos_nuevos jsonb NOT NULL,

    created_at timestamptz NOT NULL
        DEFAULT now()

);


CREATE INDEX
    idx_remuneraciones_historial_remuneracion

ON public.remuneraciones_historial (
    remuneracion_id,
    created_at
);


-- =============================================
-- 8. SEGURIDAD DEL HISTORIAL
-- =============================================

ALTER TABLE public.remuneraciones_historial

ENABLE ROW LEVEL SECURITY;


REVOKE ALL

ON TABLE public.remuneraciones_historial

FROM PUBLIC, anon, authenticated, service_role;


GRANT SELECT

ON TABLE public.remuneraciones_historial

TO service_role;


-- =============================================
-- 9. CALCULAR Y VALIDAR REMUNERACION
-- =============================================

CREATE OR REPLACE FUNCTION
    public.validar_calculo_remuneracion()

RETURNS trigger

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = ''

AS $function$

DECLARE

    v_monto_base numeric;

BEGIN

    -- =========================================
    -- CREACION: CALCULAR IMPORTE BASE ORIGINAL
    -- =========================================

    IF TG_OP = 'INSERT' THEN

        SELECT

            tr.cantidad * cc.monto_unitario

        INTO v_monto_base

        FROM public.trabajos_realizados tr

        JOIN public.componentes_curso cc
            ON cc.id = tr.componente_id

        WHERE tr.id = NEW.trabajo_id

        FOR UPDATE OF tr;


        IF NOT FOUND THEN

            RAISE EXCEPTION
                'TRABAJO_NO_ENCONTRADO';

        END IF;


        NEW.monto_base := v_monto_base;


    ELSE

        -- Proteger la identidad del registro.

        IF NEW.id IS DISTINCT FROM OLD.id

            OR NEW.trabajo_id
                IS DISTINCT FROM OLD.trabajo_id

        THEN

            RAISE EXCEPTION
                'IDENTIDAD_REMUNERACION_NO_MODIFICABLE';

        END IF;


        -- Proteger el importe base historico.

        IF NEW.monto_base
            IS DISTINCT FROM OLD.monto_base

        THEN

            RAISE EXCEPTION
                'MONTO_BASE_NO_MODIFICABLE';

        END IF;

    END IF;


    -- =========================================
    -- NORMALIZAR JUSTIFICACION
    -- =========================================

    NEW.justificacion_ajuste :=

        NULLIF(
            btrim(NEW.justificacion_ajuste),
            ''
        );


    -- =========================================
    -- MODALIDAD 1: PAGO COMPLETO
    -- =========================================

    IF NEW.modalidad_calculo = 'completo' THEN

        NEW.monto := NEW.monto_base;

        NEW.porcentaje_descuento := NULL;

        NEW.justificacion_ajuste := NULL;


    -- =========================================
    -- MODALIDAD 2: DESCUENTO PORCENTUAL
    -- =========================================

    ELSIF NEW.modalidad_calculo = 'porcentual' THEN

        IF NEW.porcentaje_descuento IS NULL

            OR NEW.porcentaje_descuento <= 0

            OR NEW.porcentaje_descuento > 100

        THEN

            RAISE EXCEPTION
                'PORCENTAJE_DESCUENTO_INVALIDO';

        END IF;


        NEW.monto :=

            NEW.monto_base -

            round(

                NEW.monto_base *

                NEW.porcentaje_descuento / 100,

                2

            );


    -- =========================================
    -- MODALIDAD 3: MONTO PERSONALIZADO
    -- =========================================

    ELSIF NEW.modalidad_calculo = 'personalizado' THEN

        NEW.porcentaje_descuento := NULL;


    ELSE

        RAISE EXCEPTION
            'MODALIDAD_REMUNERACION_INVALIDA';

    END IF;


    -- =========================================
    -- VALIDAR IMPORTE FINAL
    -- =========================================

    IF NEW.monto IS NULL

        OR NEW.monto < 0

        OR NEW.monto > NEW.monto_base

    THEN

        RAISE EXCEPTION
            'MONTO_REMUNERACION_INVALIDO';

    END IF;


    -- =========================================
    -- VALIDAR JUSTIFICACION DEL DESCUENTO
    -- =========================================

    IF NEW.monto < NEW.monto_base

        AND NEW.justificacion_ajuste IS NULL

    THEN

        RAISE EXCEPTION
            'JUSTIFICACION_AJUSTE_REQUERIDA';

    END IF;


    -- =========================================
    -- PROTEGER DINERO YA DESEMBOLSADO
    -- =========================================

    IF NEW.monto < NEW.monto_desembolsado THEN

        RAISE EXCEPTION
            'MONTO_INFERIOR_A_DESEMBOLSADO';

    END IF;


    RETURN NEW;

END;

$function$;


-- =============================================
-- 10. REGISTRAR HISTORIAL ECONOMICO
-- =============================================

CREATE OR REPLACE FUNCTION
    public.registrar_historial_remuneracion()

RETURNS trigger

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = ''

AS $function$

DECLARE

    v_anteriores jsonb;

    v_nuevos jsonb;

BEGIN

    -- Conservar exclusivamente informacion
    -- relacionada con el calculo economico.

    v_nuevos := jsonb_build_object(

        'monto_base',
            NEW.monto_base,

        'modalidad_calculo',
            NEW.modalidad_calculo,

        'porcentaje_descuento',
            NEW.porcentaje_descuento,

        'monto_descuento',
            NEW.monto_descuento,

        'monto',
            NEW.monto,

        'justificacion_ajuste',
            NEW.justificacion_ajuste

    );


    -- Registrar creacion inicial.

    IF TG_OP = 'INSERT' THEN

        INSERT INTO public.remuneraciones_historial (

            remuneracion_id,

            tipo_operacion,

            datos_anteriores,

            datos_nuevos

        )

        VALUES (

            NEW.id,

            'creacion',

            NULL,

            v_nuevos

        );

        RETURN NEW;

    END IF;


    -- Recuperar valores economicos anteriores.

    v_anteriores := jsonb_build_object(

        'monto_base',
            OLD.monto_base,

        'modalidad_calculo',
            OLD.modalidad_calculo,

        'porcentaje_descuento',
            OLD.porcentaje_descuento,

        'monto_descuento',
            OLD.monto_descuento,

        'monto',
            OLD.monto,

        'justificacion_ajuste',
            OLD.justificacion_ajuste

    );


    -- No generar historial de ajustes
    -- por cambios administrativos o desembolsos.

    IF v_anteriores = v_nuevos THEN

        RETURN NEW;

    END IF;


    INSERT INTO public.remuneraciones_historial (

        remuneracion_id,

        tipo_operacion,

        datos_anteriores,

        datos_nuevos

    )

    VALUES (

        NEW.id,

        'ajuste',

        v_anteriores,

        v_nuevos

    );


    RETURN NEW;

END;

$function$;


-- =============================================
-- 11. PROTEGER HISTORIAL CONTRA MODIFICACIONES
-- =============================================

CREATE OR REPLACE FUNCTION
    public.proteger_historial_remuneracion()

RETURNS trigger

LANGUAGE plpgsql

SECURITY INVOKER

SET search_path = ''

AS $function$

BEGIN

    RAISE EXCEPTION
        'HISTORIAL_REMUNERACION_NO_MODIFICABLE';

END;

$function$;


-- =============================================
-- 12. BLOQUEO TRANSACCIONAL ECONOMICO
-- =============================================

CREATE TRIGGER
    trg_00_bloqueo_economico_sentencia

BEFORE INSERT OR UPDATE OR DELETE

ON public.remuneraciones

FOR EACH STATEMENT

EXECUTE FUNCTION
    public.bloquear_operacion_economica();


CREATE TRIGGER
    trg_00_bloqueo_economico_sentencia

BEFORE INSERT OR UPDATE OR DELETE

ON public.desembolsos

FOR EACH STATEMENT

EXECUTE FUNCTION
    public.bloquear_operacion_economica();


-- =============================================
-- 13. TRIGGERS DE REMUNERACIONES
-- =============================================

CREATE TRIGGER
    trg_01_validar_calculo_remuneracion

BEFORE INSERT OR UPDATE

ON public.remuneraciones

FOR EACH ROW

EXECUTE FUNCTION
    public.validar_calculo_remuneracion();


CREATE TRIGGER
    trg_99_registrar_historial_remuneracion

AFTER INSERT OR UPDATE

ON public.remuneraciones

FOR EACH ROW

EXECUTE FUNCTION
    public.registrar_historial_remuneracion();


CREATE TRIGGER
    trg_proteger_historial_remuneracion

BEFORE UPDATE OR DELETE

ON public.remuneraciones_historial

FOR EACH ROW

EXECUTE FUNCTION
    public.proteger_historial_remuneracion();


-- =============================================
-- 14. RESTRINGIR PERMISOS DE FUNCIONES
-- =============================================

REVOKE ALL

ON FUNCTION
    public.validar_calculo_remuneracion()

FROM PUBLIC, anon, authenticated;


REVOKE ALL

ON FUNCTION
    public.registrar_historial_remuneracion()

FROM PUBLIC, anon, authenticated;


REVOKE ALL

ON FUNCTION
    public.proteger_historial_remuneracion()

FROM PUBLIC, anon, authenticated;


GRANT EXECUTE

ON FUNCTION
    public.validar_calculo_remuneracion()

TO service_role;


GRANT EXECUTE

ON FUNCTION
    public.registrar_historial_remuneracion()

TO service_role;


GRANT EXECUTE

ON FUNCTION
    public.proteger_historial_remuneracion()

TO service_role;


REVOKE DELETE

ON TABLE public.remuneraciones

FROM PUBLIC, anon, authenticated, service_role;


-- =============================================
-- 15. DOCUMENTACION
-- =============================================

COMMENT ON COLUMN
    public.remuneraciones.monto_base

IS 'Importe historico calculado a partir de
la cantidad realizada y la tarifa del componente.
No puede modificarse posteriormente.';


COMMENT ON COLUMN
    public.remuneraciones.monto

IS 'Remuneracion final reconocida al docente
despues de descuentos o ajustes economicos.';


COMMENT ON COLUMN
    public.remuneraciones.monto_descuento

IS 'Diferencia automatica entre remuneracion
base y remuneracion final.';


COMMENT ON TABLE
    public.remuneraciones_historial

IS 'Historial de creacion y ajustes economicos
de remuneraciones docentes.
No admite modificaciones ni eliminaciones.';


COMMIT;