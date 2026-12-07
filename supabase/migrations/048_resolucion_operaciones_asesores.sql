BEGIN;

-- =============================================
-- 1. REGISTRO DE OPERACIONES CANCELADAS
-- =============================================

CREATE TABLE public.operaciones_asesores_canceladas (
    id uuid PRIMARY KEY,

    created_at timestamptz NOT NULL
        DEFAULT clock_timestamp()
);

COMMENT ON TABLE public.operaciones_asesores_canceladas
IS 'Identificadores de operaciones de asesores canceladas definitivamente antes de su registro.';

-- =============================================
-- 2. PROTEGER EL HISTORIAL DE CANCELACIONES
-- =============================================

CREATE OR REPLACE FUNCTION
    public.proteger_cancelacion_operacion_asesor()

RETURNS trigger

LANGUAGE plpgsql

SET search_path = ''

AS $function$
BEGIN
    RAISE EXCEPTION 'CANCELACION_OPERACION_ASESOR_INMUTABLE';
END;
$function$;

CREATE TRIGGER trg_proteger_cancelacion_operacion_asesor
BEFORE UPDATE OR DELETE
ON public.operaciones_asesores_canceladas
FOR EACH ROW
EXECUTE FUNCTION
    public.proteger_cancelacion_operacion_asesor();

-- =============================================
-- 3. IMPEDIR EJECUTAR OPERACIONES CANCELADAS
-- =============================================

CREATE OR REPLACE FUNCTION
    public.validar_operacion_asesor_no_cancelada()

RETURNS trigger

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = ''

AS $function$
DECLARE
    v_operacion_id uuid;
BEGIN
    PERFORM public.adquirir_bloqueo_economico();

    IF TG_TABLE_NAME = 'desembolsos_asesores' THEN
        v_operacion_id := NEW.operacion_id;
    ELSE
        v_operacion_id := NEW.id;
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.operaciones_asesores_canceladas
        WHERE id = v_operacion_id
    ) THEN
        RAISE EXCEPTION 'OPERACION_ASESOR_CANCELADA';
    END IF;

    RETURN NEW;
END;
$function$;

-- Registro individual o multiple de asesorias.

CREATE TRIGGER trg_validar_operacion_no_cancelada
BEFORE INSERT
ON public.operaciones_servicios_asesores
FOR EACH ROW
EXECUTE FUNCTION
    public.validar_operacion_asesor_no_cancelada();

-- Desembolsos individuales.

CREATE TRIGGER trg_validar_operacion_no_cancelada
BEFORE INSERT
ON public.desembolsos_asesores
FOR EACH ROW
EXECUTE FUNCTION
    public.validar_operacion_asesor_no_cancelada();

-- Desembolsos agrupados.

CREATE TRIGGER trg_validar_operacion_no_cancelada
BEFORE INSERT
ON public.desembolsos_asesores_grupos
FOR EACH ROW
EXECUTE FUNCTION
    public.validar_operacion_asesor_no_cancelada();

-- =============================================
-- 4. CANCELAR OPERACION TRANSACCIONALMENTE
-- =============================================

CREATE OR REPLACE FUNCTION
    public.cancelar_operacion_asesor_transaccional(
        p_operacion_id uuid
    )

RETURNS text

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = ''

AS $function$
BEGIN
    PERFORM public.adquirir_bloqueo_economico();

    IF p_operacion_id IS NULL THEN
        RAISE EXCEPTION
            'IDENTIFICADOR_OPERACION_ASESOR_INVALIDO';
    END IF;

    -- Una operacion registrada nunca debe cancelarse.

    IF EXISTS (
        SELECT 1
        FROM public.operaciones_servicios_asesores
        WHERE id = p_operacion_id
    )
    OR EXISTS (
        SELECT 1
        FROM public.desembolsos_asesores
        WHERE operacion_id = p_operacion_id
    )
    OR EXISTS (
        SELECT 1
        FROM public.desembolsos_asesores_grupos
        WHERE id = p_operacion_id
    ) THEN
        RETURN 'registrada';
    END IF;

    -- Cancelacion idempotente.

    INSERT INTO public.operaciones_asesores_canceladas (
        id
    )
    VALUES (
        p_operacion_id
    )
    ON CONFLICT (id) DO NOTHING;

    RETURN 'cancelada';
END;
$function$;

-- =============================================
-- 5. SEGURIDAD RLS
-- =============================================

ALTER TABLE public.operaciones_asesores_canceladas
ENABLE ROW LEVEL SECURITY;

CREATE POLICY bloquear_clientes
ON public.operaciones_asesores_canceladas
AS RESTRICTIVE
FOR ALL
TO anon, authenticated
USING (false)
WITH CHECK (false);

-- =============================================
-- 6. PERMISOS DE TABLA
-- =============================================

REVOKE ALL
ON TABLE public.operaciones_asesores_canceladas
FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT
ON TABLE public.operaciones_asesores_canceladas
TO service_role;

-- =============================================
-- 7. PERMISOS DE FUNCIONES
-- =============================================

REVOKE ALL ON FUNCTION
    public.proteger_cancelacion_operacion_asesor(),
    public.validar_operacion_asesor_no_cancelada(),
    public.cancelar_operacion_asesor_transaccional(uuid)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION
    public.cancelar_operacion_asesor_transaccional(uuid)
TO service_role;

COMMENT ON FUNCTION
    public.cancelar_operacion_asesor_transaccional(uuid)
IS 'Cancela definitivamente una operacion no registrada utilizando el bloqueo economico compartido. No revierte operaciones confirmadas.';

COMMIT;