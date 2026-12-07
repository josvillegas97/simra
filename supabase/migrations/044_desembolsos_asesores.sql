BEGIN;

-- =============================================
-- 1. TABLA DE DESEMBOLSOS DE ASESORES
-- =============================================

CREATE TABLE public.desembolsos_asesores (

    id uuid PRIMARY KEY
        DEFAULT gen_random_uuid(),

    pago_asesor_id uuid NOT NULL

        REFERENCES public.pagos_asesores(id)
        ON DELETE RESTRICT,

    operacion_id uuid NOT NULL UNIQUE,

    fecha date NOT NULL,

    monto numeric(14,2) NOT NULL,

    referencia text,

    observacion text,

    created_at timestamptz NOT NULL
        DEFAULT clock_timestamp(),

    updated_at timestamptz NOT NULL
        DEFAULT clock_timestamp(),

    CONSTRAINT desembolsos_asesores_monto_check

        CHECK (

            monto > 0

            AND monto <= 999999999999.99

        )

);


CREATE INDEX idx_desembolsos_asesores_pago

ON public.desembolsos_asesores (

    pago_asesor_id,

    fecha DESC,

    created_at DESC,

    id DESC

);


-- =============================================
-- 2. ACTUALIZAR SALDO DEL SERVICIO
-- =============================================

CREATE OR REPLACE FUNCTION
    public.validar_desembolso_asesor()

RETURNS trigger

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = ''

AS $function$

BEGIN

    IF NEW.monto IS NULL

        OR NEW.monto <= 0

        OR NEW.monto > 999999999999.99

    THEN

        RAISE EXCEPTION
            'MONTO_DESEMBOLSO_ASESOR_INVALIDO';

    END IF;


    IF NEW.fecha IS NULL

        OR NOT isfinite(NEW.fecha)

        OR NEW.fecha >
            (clock_timestamp() AT TIME ZONE 'America/Lima')::date

    THEN

        RAISE EXCEPTION
            'FECHA_DESEMBOLSO_ASESOR_INVALIDA';

    END IF;


    UPDATE public.pagos_asesores

    SET monto_desembolsado =
        monto_desembolsado + NEW.monto

    WHERE id = NEW.pago_asesor_id

    AND monto_desembolsado + NEW.monto <= monto_total;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'DESEMBOLSO_ASESOR_SUPERA_SALDO';

    END IF;


    RETURN NEW;

END;

$function$;


CREATE TRIGGER trg_validar_desembolso_asesor

AFTER INSERT

ON public.desembolsos_asesores

FOR EACH ROW

EXECUTE FUNCTION
    public.validar_desembolso_asesor();


-- =============================================
-- 3. PROTEGER HISTORIAL DE DESEMBOLSOS
-- =============================================

CREATE OR REPLACE FUNCTION
    public.proteger_desembolso_asesor()

RETURNS trigger

LANGUAGE plpgsql

SET search_path = ''

AS $function$

BEGIN

    RAISE EXCEPTION
        'DESEMBOLSO_ASESOR_INMUTABLE';

END;

$function$;


CREATE TRIGGER trg_proteger_desembolso_asesor

BEFORE UPDATE OR DELETE

ON public.desembolsos_asesores

FOR EACH ROW

EXECUTE FUNCTION
    public.proteger_desembolso_asesor();


-- =============================================
-- 4. BLOQUEO ECONOMICO COMPARTIDO
-- =============================================

CREATE TRIGGER trg_00_bloqueo_economico_sentencia

BEFORE INSERT OR UPDATE OR DELETE

ON public.desembolsos_asesores

FOR EACH STATEMENT

EXECUTE FUNCTION
    public.bloquear_operacion_economica();


-- =============================================
-- 5. REGISTRAR DESEMBOLSO TRANSACCIONAL
-- =============================================

CREATE OR REPLACE FUNCTION
    public.registrar_desembolso_asesor_transaccional(

        p_pago_asesor_id uuid,

        p_updated_at_esperado timestamptz,

        p_operacion_id uuid,

        p_fecha date,

        p_monto numeric,

        p_referencia text,

        p_observacion text

    )

RETURNS uuid

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = ''

AS $function$

DECLARE

    v_servicio public.pagos_asesores%ROWTYPE;

    v_existente public.desembolsos_asesores%ROWTYPE;

    v_id uuid;

    v_saldo numeric;

    v_referencia text;

    v_observacion text;

BEGIN

    -- Serializar las operaciones economicas.

    PERFORM public.adquirir_bloqueo_economico();


    -- Validar identificadores.

    IF p_pago_asesor_id IS NULL

        OR p_operacion_id IS NULL

    THEN

        RAISE EXCEPTION
            'IDENTIFICADOR_DESEMBOLSO_ASESOR_INVALIDO';

    END IF;


    -- Validar importe antes de convertirlo
    -- al tipo numeric de la tabla.

    IF p_monto IS NULL

        OR p_monto <= 0

        OR p_monto > 999999999999.99

        OR p_monto <> round(p_monto, 2)

    THEN

        RAISE EXCEPTION
            'MONTO_DESEMBOLSO_ASESOR_INVALIDO';

    END IF;


    -- Validar fecha segun horario peruano.

    IF p_fecha IS NULL

        OR NOT isfinite(p_fecha)

        OR p_fecha >
            (clock_timestamp() AT TIME ZONE 'America/Lima')::date

    THEN

        RAISE EXCEPTION
            'FECHA_DESEMBOLSO_ASESOR_INVALIDA';

    END IF;


    -- Normalizar textos.

    v_referencia :=
        NULLIF(btrim(p_referencia), '');

    v_observacion :=
        NULLIF(btrim(p_observacion), '');


    -- =========================================
    -- VERIFICAR IDEMPOTENCIA
    -- =========================================

    SELECT *

    INTO v_existente

    FROM public.desembolsos_asesores

    WHERE operacion_id = p_operacion_id;


    IF FOUND THEN

        IF v_existente.pago_asesor_id
            IS DISTINCT FROM p_pago_asesor_id

            OR v_existente.fecha
                IS DISTINCT FROM p_fecha

            OR v_existente.monto
                IS DISTINCT FROM p_monto

            OR v_existente.referencia
                IS DISTINCT FROM v_referencia

            OR v_existente.observacion
                IS DISTINCT FROM v_observacion

        THEN

            RAISE EXCEPTION
                'OPERACION_DESEMBOLSO_ASESOR_INCOMPATIBLE';

        END IF;


        RETURN v_existente.id;

    END IF;


    -- =========================================
    -- BLOQUEAR SERVICIO DE ASESORIA
    -- =========================================

    SELECT *

    INTO v_servicio

    FROM public.pagos_asesores

    WHERE id = p_pago_asesor_id

    FOR UPDATE;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'SERVICIO_ASESOR_NO_ENCONTRADO';

    END IF;


    -- Control de versiones.

    IF v_servicio.updated_at

        IS DISTINCT FROM p_updated_at_esperado

    THEN

        RAISE EXCEPTION
            'VERSION_ASESORIA_DESACTUALIZADA';

    END IF;


    -- =========================================
    -- VALIDAR SALDO DISPONIBLE
    -- =========================================

    v_saldo :=

        v_servicio.monto_total -

        v_servicio.monto_desembolsado;


    IF v_saldo <= 0 THEN

        RAISE EXCEPTION
            'ASESORIA_SIN_SALDO_PENDIENTE';

    END IF;


    IF p_monto > v_saldo THEN

        RAISE EXCEPTION
            'DESEMBOLSO_ASESOR_SUPERA_SALDO';

    END IF;


    -- =========================================
    -- REGISTRAR DESEMBOLSO
    -- =========================================

    INSERT INTO public.desembolsos_asesores (

        pago_asesor_id,

        operacion_id,

        fecha,

        monto,

        referencia,

        observacion

    )

    VALUES (

        p_pago_asesor_id,

        p_operacion_id,

        p_fecha,

        p_monto,

        v_referencia,

        v_observacion

    )

    RETURNING id INTO v_id;


    RETURN v_id;

END;

$function$;


-- =============================================
-- 6. SEGURIDAD RLS
-- =============================================

ALTER TABLE public.desembolsos_asesores

ENABLE ROW LEVEL SECURITY;


CREATE POLICY bloquear_clientes

ON public.desembolsos_asesores

AS RESTRICTIVE

FOR ALL

TO anon, authenticated

USING (false)

WITH CHECK (false);


-- =============================================
-- 7. RESTRINGIR ESCRITURAS DIRECTAS
-- =============================================

REVOKE ALL

ON TABLE public.desembolsos_asesores

FROM PUBLIC, anon, authenticated, service_role;


GRANT SELECT

ON TABLE public.desembolsos_asesores

TO service_role;


-- =============================================
-- 8. RESTRINGIR FUNCIONES
-- =============================================

REVOKE ALL ON FUNCTION

    public.validar_desembolso_asesor(),

    public.proteger_desembolso_asesor(),

    public.registrar_desembolso_asesor_transaccional(

        uuid,

        timestamptz,

        uuid,

        date,

        numeric,

        text,

        text

    )

FROM PUBLIC, anon, authenticated, service_role;


GRANT EXECUTE ON FUNCTION

    public.registrar_desembolso_asesor_transaccional(

        uuid,

        timestamptz,

        uuid,

        date,

        numeric,

        text,

        text

    )

TO service_role;


-- =============================================
-- 9. DOCUMENTACION
-- =============================================

COMMENT ON TABLE public.desembolsos_asesores

IS 'Historial inmutable de desembolsos
efectivamente realizados por servicios
de asesoria academica.';


COMMENT ON FUNCTION
    public.registrar_desembolso_asesor_transaccional(

        uuid,

        timestamptz,

        uuid,

        date,

        numeric,

        text,

        text

    )

IS 'Registra desembolsos de asesores con control
de saldo, versiones e idempotencia.';


COMMIT;