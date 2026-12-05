BEGIN;

-- =============================================
-- MIGRACION 039
-- OPERACIONES TRANSACCIONALES DE DESEMBOLSOS
-- =============================================

-- 1. ADECUAR FUNCION EXISTENTE

CREATE OR REPLACE FUNCTION public.validar_desembolso()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN

    IF NEW.monto IS NULL
        OR NEW.monto <= 0
        OR NEW.monto > 9999999999.99
    THEN
        RAISE EXCEPTION
            'MONTO_DESEMBOLSO_INVALIDO';
    END IF;

    UPDATE public.remuneraciones

    SET monto_desembolsado =
        monto_desembolsado + NEW.monto

    WHERE id = NEW.remuneracion_id

    AND monto_desembolsado + NEW.monto <= monto;

    IF NOT FOUND THEN
        RAISE EXCEPTION
            'DESEMBOLSO_SUPERA_SALDO_PENDIENTE';
    END IF;

    RETURN NEW;

END;
$function$;


-- 2. REGISTRO TRANSACCIONAL DE DESEMBOLSOS

CREATE OR REPLACE FUNCTION
    public.registrar_desembolso_transaccional(

        p_remuneracion_id uuid,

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

    v_remuneracion public.remuneraciones%ROWTYPE;

    v_existente public.desembolsos%ROWTYPE;

    v_desembolso_id uuid;

    v_referencia text;

    v_observacion text;

    v_saldo_pendiente numeric;

BEGIN

    -- Bloqueo compartido con los demas
    -- modulos economicos.

    PERFORM public.adquirir_bloqueo_economico();


    -- Validar identificadores.

    IF p_operacion_id IS NULL
        OR p_remuneracion_id IS NULL
    THEN
        RAISE EXCEPTION
            'IDENTIFICADOR_DESEMBOLSO_INVALIDO';
    END IF;


    -- Validar importe antes del redondeo.

    IF p_monto IS NULL

        OR p_monto <= 0

        OR p_monto > 9999999999.99

        OR p_monto <> round(p_monto, 2)

    THEN
        RAISE EXCEPTION
            'MONTO_DESEMBOLSO_INVALIDO';
    END IF;


    -- Validar fecha del pago.

    IF p_fecha IS NULL

        OR NOT isfinite(p_fecha)

        OR p_fecha >
            (now() AT TIME ZONE 'America/Lima')::date

    THEN
        RAISE EXCEPTION
            'FECHA_DESEMBOLSO_INVALIDA';
    END IF;


    -- Normalizar textos.

    v_referencia :=
        NULLIF(btrim(p_referencia), '');

    v_observacion :=
        NULLIF(btrim(p_observacion), '');


    -- Comprobar si la operacion ya fue registrada.
    -- Permite reintentar sin duplicar el pago.

    SELECT d.*

    INTO v_existente

    FROM public.desembolsos d

    WHERE d.operacion_id = p_operacion_id;


    IF FOUND THEN

        IF v_existente.remuneracion_id
            IS DISTINCT FROM p_remuneracion_id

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
                'OPERACION_DESEMBOLSO_INCOMPATIBLE';

        END IF;

        RETURN v_existente.id;

    END IF;


    -- Bloquear remuneracion existente.

    SELECT r.*

    INTO v_remuneracion

    FROM public.remuneraciones r

    WHERE r.id = p_remuneracion_id

    FOR UPDATE;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'REMUNERACION_NO_ENCONTRADA';

    END IF;


    -- Verificar version del registro.

    IF v_remuneracion.updated_at

        IS DISTINCT FROM p_updated_at_esperado

    THEN

        RAISE EXCEPTION
            'VERSION_REMUNERACION_DESACTUALIZADA';

    END IF;


    -- Calcular saldo disponible.

    v_saldo_pendiente :=

        v_remuneracion.monto -

        v_remuneracion.monto_desembolsado;


    IF v_saldo_pendiente <= 0 THEN

        RAISE EXCEPTION
            'REMUNERACION_SIN_SALDO_PENDIENTE';

    END IF;


    IF p_monto > v_saldo_pendiente THEN

        RAISE EXCEPTION
            'DESEMBOLSO_SUPERA_SALDO_PENDIENTE';

    END IF;


    -- Registrar desembolso.
    -- El trigger actualiza automaticamente
    -- el importe desembolsado.

    INSERT INTO public.desembolsos (

        remuneracion_id,

        operacion_id,

        fecha,

        monto,

        referencia,

        observacion

    )

    VALUES (

        p_remuneracion_id,

        p_operacion_id,

        p_fecha,

        p_monto,

        v_referencia,

        v_observacion

    )

    RETURNING id

    INTO v_desembolso_id;


    RETURN v_desembolso_id;

END;

$function$;


-- 3. RESTRINGIR FUNCIONES

REVOKE ALL

ON FUNCTION public.validar_desembolso()

FROM PUBLIC, anon, authenticated, service_role;


REVOKE ALL

ON FUNCTION public.registrar_desembolso_transaccional(
    uuid,
    timestamptz,
    uuid,
    date,
    numeric,
    text,
    text
)

FROM PUBLIC, anon, authenticated, service_role;


GRANT EXECUTE

ON FUNCTION public.registrar_desembolso_transaccional(
    uuid,
    timestamptz,
    uuid,
    date,
    numeric,
    text,
    text
)

TO service_role;


-- 4. IMPEDIR ESCRITURAS DIRECTAS

REVOKE ALL

ON TABLE public.desembolsos

FROM PUBLIC, anon, authenticated, service_role;


REVOKE ALL

ON TABLE public.remuneraciones

FROM PUBLIC, anon, authenticated, service_role;


-- Mantener consultas desde los servicios.

GRANT SELECT

ON TABLE public.desembolsos

TO service_role;


GRANT SELECT

ON TABLE public.remuneraciones

TO service_role;


-- 5. OPTIMIZAR CONSULTAS DE HISTORIAL

CREATE INDEX IF NOT EXISTS
    idx_desembolsos_remuneracion_fecha

ON public.desembolsos (
    remuneracion_id,
    fecha DESC,
    created_at DESC
);


-- 6. DOCUMENTACION

COMMENT ON FUNCTION
    public.registrar_desembolso_transaccional(
        uuid,
        timestamptz,
        uuid,
        date,
        numeric,
        text,
        text
    )

IS 'Registra desembolsos docentes con control
de versiones, saldo disponible e idempotencia.';


COMMIT;