BEGIN;

-- =============================================
-- MIGRACION 041
-- INTEGRIDAD PRESUPUESTARIA
-- =============================================


-- =============================================
-- 1. VALIDAR REGISTROS EXISTENTES
-- =============================================

DO $migration$

BEGIN

    IF EXISTS (

        SELECT 1

        FROM public.presupuestos

        WHERE monto_asignado < 0

        OR monto_asignado > 999999999999.99

    ) THEN

        RAISE EXCEPTION
            'Existen presupuestos con importes invalidos';

    END IF;

END;

$migration$;


-- =============================================
-- 2. ADECUAR TABLA PRESUPUESTOS
-- =============================================

ALTER TABLE public.presupuestos

ADD COLUMN observacion text;


ALTER TABLE public.presupuestos

ADD CONSTRAINT presupuestos_monto_maximo_check

CHECK (

    monto_asignado >= 0

    AND monto_asignado <= 999999999999.99

);


-- =============================================
-- 3. HISTORIAL PRESUPUESTARIO
-- =============================================

CREATE TABLE public.presupuestos_historial (

    id uuid PRIMARY KEY
        DEFAULT gen_random_uuid(),

    presupuesto_id uuid NOT NULL

        REFERENCES public.presupuestos(id)

        ON DELETE RESTRICT,

    tipo_operacion text NOT NULL,

    monto_anterior numeric(14,2),

    monto_nuevo numeric(14,2) NOT NULL,

    observacion text,

    created_at timestamptz NOT NULL
        DEFAULT clock_timestamp(),


    CONSTRAINT presupuestos_historial_tipo_check

        CHECK (

            tipo_operacion IN (

                'creacion',

                'ajuste'

            )

        ),


    CONSTRAINT presupuestos_historial_monto_check

        CHECK (

            monto_nuevo >= 0

            AND monto_nuevo <= 999999999999.99

            AND (

                monto_anterior IS NULL

                OR (

                    monto_anterior >= 0

                    AND monto_anterior <= 999999999999.99

                )

            )

        ),


    CONSTRAINT presupuestos_historial_operacion_check

        CHECK (

            (

                tipo_operacion = 'creacion'

                AND monto_anterior IS NULL

            )

            OR

            (

                tipo_operacion = 'ajuste'

                AND monto_anterior IS NOT NULL

                AND monto_anterior <> monto_nuevo

                AND observacion IS NOT NULL

                AND btrim(observacion) <> ''

            )

        )

);


CREATE INDEX idx_presupuestos_historial_presupuesto

ON public.presupuestos_historial (

    presupuesto_id,

    created_at DESC,

    id DESC

);


-- =============================================
-- 4. PROTEGER IDENTIDAD DEL PRESUPUESTO
-- =============================================

CREATE OR REPLACE FUNCTION
    public.proteger_presupuesto()

RETURNS trigger

LANGUAGE plpgsql

SET search_path = ''

AS $function$

BEGIN

    IF TG_OP = 'DELETE' THEN

        RAISE EXCEPTION
            'PRESUPUESTO_NO_ELIMINABLE';

    END IF;


    IF NEW.id IS DISTINCT FROM OLD.id

        OR NEW.semestre_id IS DISTINCT FROM OLD.semestre_id

        OR NEW.created_at IS DISTINCT FROM OLD.created_at

    THEN

        RAISE EXCEPTION
            'IDENTIDAD_PRESUPUESTO_INMUTABLE';

    END IF;


    NEW.observacion :=

        NULLIF(btrim(NEW.observacion), '');


    IF NEW.monto_asignado IS DISTINCT FROM
        OLD.monto_asignado

        AND NEW.observacion IS NULL

    THEN

        RAISE EXCEPTION
            'JUSTIFICACION_PRESUPUESTO_REQUERIDA';

    END IF;


    RETURN NEW;

END;

$function$;


CREATE TRIGGER trg_01_proteger_presupuesto

BEFORE UPDATE OR DELETE

ON public.presupuestos

FOR EACH ROW

EXECUTE FUNCTION
    public.proteger_presupuesto();


-- =============================================
-- 5. REGISTRAR HISTORIAL AUTOMATICO
-- =============================================

CREATE OR REPLACE FUNCTION
    public.registrar_historial_presupuesto()

RETURNS trigger

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = ''

AS $function$

BEGIN

    IF TG_OP = 'INSERT' THEN

        INSERT INTO public.presupuestos_historial (

            presupuesto_id,

            tipo_operacion,

            monto_anterior,

            monto_nuevo,

            observacion

        )

        VALUES (

            NEW.id,

            'creacion',

            NULL,

            NEW.monto_asignado,

            NEW.observacion

        );


    ELSIF NEW.monto_asignado IS DISTINCT FROM
        OLD.monto_asignado

    THEN

        INSERT INTO public.presupuestos_historial (

            presupuesto_id,

            tipo_operacion,

            monto_anterior,

            monto_nuevo,

            observacion

        )

        VALUES (

            NEW.id,

            'ajuste',

            OLD.monto_asignado,

            NEW.monto_asignado,

            NEW.observacion

        );

    END IF;

    RETURN NEW;

END;

$function$;


CREATE TRIGGER trg_99_historial_presupuesto

AFTER INSERT OR UPDATE

ON public.presupuestos

FOR EACH ROW

EXECUTE FUNCTION
    public.registrar_historial_presupuesto();


-- Incorporar el importe inicial de cualquier
-- presupuesto registrado antes de la migracion.

INSERT INTO public.presupuestos_historial (

    presupuesto_id,

    tipo_operacion,

    monto_anterior,

    monto_nuevo,

    observacion

)

SELECT

    id,

    'creacion',

    NULL,

    monto_asignado,

    'Saldo inicial al incorporar el historial presupuestario'

FROM public.presupuestos;


-- =============================================
-- 6. PROTEGER HISTORIAL
-- =============================================

CREATE OR REPLACE FUNCTION
    public.proteger_historial_presupuesto()

RETURNS trigger

LANGUAGE plpgsql

SET search_path = ''

AS $function$

BEGIN

    RAISE EXCEPTION
        'HISTORIAL_PRESUPUESTO_INMUTABLE';

END;

$function$;


CREATE TRIGGER trg_proteger_historial_presupuesto

BEFORE UPDATE OR DELETE

ON public.presupuestos_historial

FOR EACH ROW

EXECUTE FUNCTION
    public.proteger_historial_presupuesto();


-- =============================================
-- 7. CONTROL MONOTONICO DE VERSIONES
-- =============================================

DROP TRIGGER IF EXISTS actualizar_fecha

ON public.presupuestos;


CREATE TRIGGER trg_98_version_economica

BEFORE UPDATE

ON public.presupuestos

FOR EACH ROW

EXECUTE FUNCTION
    public.actualizar_version_economica();


-- =============================================
-- 8. BLOQUEO ECONOMICO COMPARTIDO
-- =============================================

CREATE TRIGGER trg_00_bloqueo_economico_sentencia

BEFORE INSERT OR UPDATE OR DELETE

ON public.presupuestos

FOR EACH STATEMENT

EXECUTE FUNCTION
    public.bloquear_operacion_economica();


-- =============================================
-- 9. REGISTRAR PRESUPUESTO MEDIANTE RPC
-- =============================================

CREATE OR REPLACE FUNCTION
    public.crear_presupuesto_transaccional(

        p_semestre_id uuid,

        p_monto_asignado numeric,

        p_observacion text

    )

RETURNS uuid

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = ''

AS $function$

DECLARE

    v_id uuid;

BEGIN

    PERFORM public.adquirir_bloqueo_economico();


    IF p_monto_asignado IS NULL

        OR p_monto_asignado < 0

        OR p_monto_asignado > 999999999999.99

        OR p_monto_asignado <> round(p_monto_asignado, 2)

    THEN

        RAISE EXCEPTION
            'MONTO_PRESUPUESTO_INVALIDO';

    END IF;


    IF NOT EXISTS (

        SELECT 1

        FROM public.semestres

        WHERE id = p_semestre_id

    ) THEN

        RAISE EXCEPTION
            'SEMESTRE_NO_ENCONTRADO';

    END IF;


    IF EXISTS (

        SELECT 1

        FROM public.presupuestos

        WHERE semestre_id = p_semestre_id

    ) THEN

        RAISE EXCEPTION
            'PRESUPUESTO_SEMESTRE_EXISTENTE';

    END IF;


    INSERT INTO public.presupuestos (

        semestre_id,

        monto_asignado,

        observacion

    )

    VALUES (

        p_semestre_id,

        p_monto_asignado,

        NULLIF(btrim(p_observacion), '')

    )

    RETURNING id INTO v_id;


    RETURN v_id;

END;

$function$;


-- =============================================
-- 10. ACTUALIZAR PRESUPUESTO MEDIANTE RPC
-- =============================================

CREATE OR REPLACE FUNCTION
    public.actualizar_presupuesto_transaccional(

        p_presupuesto_id uuid,

        p_updated_at_esperado timestamptz,

        p_monto_asignado numeric,

        p_observacion text

    )

RETURNS uuid

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = ''

AS $function$

DECLARE

    v_presupuesto public.presupuestos%ROWTYPE;

    v_observacion text;

BEGIN

    PERFORM public.adquirir_bloqueo_economico();


    IF p_monto_asignado IS NULL

        OR p_monto_asignado < 0

        OR p_monto_asignado > 999999999999.99

        OR p_monto_asignado <> round(p_monto_asignado, 2)

    THEN

        RAISE EXCEPTION
            'MONTO_PRESUPUESTO_INVALIDO';

    END IF;


    SELECT p.*

    INTO v_presupuesto

    FROM public.presupuestos p

    WHERE p.id = p_presupuesto_id

    FOR UPDATE;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'PRESUPUESTO_NO_ENCONTRADO';

    END IF;


    IF v_presupuesto.updated_at

        IS DISTINCT FROM p_updated_at_esperado

    THEN

        RAISE EXCEPTION
            'VERSION_PRESUPUESTO_DESACTUALIZADA';

    END IF;


    v_observacion :=

        NULLIF(btrim(p_observacion), '');


    IF p_monto_asignado IS DISTINCT FROM
        v_presupuesto.monto_asignado

        AND v_observacion IS NULL

    THEN

        RAISE EXCEPTION
            'JUSTIFICACION_PRESUPUESTO_REQUERIDA';

    END IF;


    -- Evitar actualizaciones innecesarias.

    IF p_monto_asignado IS NOT DISTINCT FROM
        v_presupuesto.monto_asignado

        AND v_observacion IS NOT DISTINCT FROM
            v_presupuesto.observacion

    THEN

        RETURN v_presupuesto.id;

    END IF;


    UPDATE public.presupuestos

    SET

        monto_asignado = p_monto_asignado,

        observacion = v_observacion

    WHERE id = p_presupuesto_id;


    RETURN p_presupuesto_id;

END;

$function$;


-- =============================================
-- 11. SEGURIDAD RLS
-- =============================================

ALTER TABLE public.presupuestos

ENABLE ROW LEVEL SECURITY;


ALTER TABLE public.presupuestos_historial

ENABLE ROW LEVEL SECURITY;


CREATE POLICY bloquear_clientes

ON public.presupuestos_historial

AS RESTRICTIVE

FOR ALL

TO anon, authenticated

USING (false)

WITH CHECK (false);


-- =============================================
-- 12. RESTRINGIR ESCRITURAS DIRECTAS
-- =============================================

REVOKE ALL

ON TABLE public.presupuestos

FROM PUBLIC, anon, authenticated, service_role;


REVOKE ALL

ON TABLE public.presupuestos_historial

FROM PUBLIC, anon, authenticated, service_role;


GRANT SELECT

ON TABLE public.presupuestos

TO service_role;


GRANT SELECT

ON TABLE public.presupuestos_historial

TO service_role;


-- =============================================
-- 13. PERMISOS DE FUNCIONES
-- =============================================

REVOKE ALL

ON FUNCTION public.proteger_presupuesto()

FROM PUBLIC, anon, authenticated, service_role;


REVOKE ALL

ON FUNCTION public.registrar_historial_presupuesto()

FROM PUBLIC, anon, authenticated, service_role;


REVOKE ALL

ON FUNCTION public.proteger_historial_presupuesto()

FROM PUBLIC, anon, authenticated, service_role;


REVOKE ALL

ON FUNCTION public.crear_presupuesto_transaccional(
    uuid,
    numeric,
    text
)

FROM PUBLIC, anon, authenticated, service_role;


REVOKE ALL

ON FUNCTION public.actualizar_presupuesto_transaccional(
    uuid,
    timestamptz,
    numeric,
    text
)

FROM PUBLIC, anon, authenticated, service_role;


GRANT EXECUTE

ON FUNCTION public.crear_presupuesto_transaccional(
    uuid,
    numeric,
    text
)

TO service_role;


GRANT EXECUTE

ON FUNCTION public.actualizar_presupuesto_transaccional(
    uuid,
    timestamptz,
    numeric,
    text
)

TO service_role;


-- =============================================
-- 14. DOCUMENTACION
-- =============================================

COMMENT ON TABLE public.presupuestos

IS 'Presupuesto asignado por semestre academico.
Los gastos y saldos se calculan desde los modulos economicos.';


COMMENT ON TABLE public.presupuestos_historial

IS 'Historial inmutable de creaciones y ajustes
del importe presupuestario.';


COMMIT;