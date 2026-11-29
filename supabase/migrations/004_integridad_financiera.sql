
-- =====================================================
-- SIMRA - Migracion 004
-- Integridad financiera de remuneraciones y desembolsos
-- =====================================================

BEGIN;

-- Bloquear escrituras concurrentes durante la migracion.
LOCK TABLE public.remuneraciones,
           public.desembolsos
IN SHARE ROW EXCLUSIVE MODE;


-- 01. Verificar consistencia de pagos existentes.

DO $$
BEGIN
    IF EXISTS (
        SELECT r.id
        FROM public.remuneraciones r
        JOIN public.desembolsos d
            ON d.remuneracion_id = r.id
        GROUP BY r.id, r.monto
        HAVING SUM(d.monto) > r.monto
    ) THEN
        RAISE EXCEPTION
            'Existen remuneraciones con desembolsos excesivos';
    END IF;
END;
$$;


-- 02. Identificador unico de cada operacion de pago.
-- Permite prevenir reintentos duplicados desde Astro.

ALTER TABLE public.desembolsos
ADD COLUMN operacion_id uuid
NOT NULL DEFAULT gen_random_uuid();

ALTER TABLE public.desembolsos
ADD CONSTRAINT desembolsos_operacion_unica
UNIQUE (operacion_id);


-- 03. Saldo desembolsado acumulado.
-- Se mantiene automaticamente mediante el trigger.

ALTER TABLE public.remuneraciones
ADD COLUMN monto_desembolsado numeric(12,2)
NOT NULL DEFAULT 0;

UPDATE public.remuneraciones r
SET monto_desembolsado = (
    SELECT COALESCE(SUM(d.monto), 0)
    FROM public.desembolsos d
    WHERE d.remuneracion_id = r.id
);

ALTER TABLE public.remuneraciones
ADD CONSTRAINT remuneracion_saldo_valido
CHECK (
    monto_desembolsado >= 0
    AND monto_desembolsado <= monto
);


-- 04. Proteger el saldo acumulado frente a cambios directos.

CREATE FUNCTION public.proteger_saldo_remuneracion()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN

    IF TG_OP = 'INSERT' THEN
        IF NEW.monto_desembolsado <> 0 THEN
            RAISE EXCEPTION
                'Una remuneracion nueva debe iniciar sin desembolsos';
        END IF;

    ELSIF NEW.monto_desembolsado
          IS DISTINCT FROM OLD.monto_desembolsado THEN

        IF pg_trigger_depth() = 1 THEN
            RAISE EXCEPTION
                'El saldo desembolsado no puede modificarse directamente';
        END IF;

    END IF;

    RETURN NEW;

END;
$$;

CREATE TRIGGER proteger_saldo_remuneracion
BEFORE INSERT OR UPDATE
ON public.remuneraciones
FOR EACH ROW
EXECUTE FUNCTION public.proteger_saldo_remuneracion();


-- 05. Validar y acumular cada desembolso.
-- La actualizacion atomica serializa pagos concurrentes.

CREATE FUNCTION public.validar_desembolso()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN

    IF NEW.monto IS NULL OR NEW.monto <= 0 THEN
        RAISE EXCEPTION
            'El desembolso debe ser mayor que cero';
    END IF;

    UPDATE public.remuneraciones
    SET monto_desembolsado =
        monto_desembolsado + NEW.monto
    WHERE id = NEW.remuneracion_id
      AND monto_desembolsado + NEW.monto <= monto;

    IF NOT FOUND THEN
        RAISE EXCEPTION
            'Remuneracion inexistente o desembolso superior al saldo pendiente';
    END IF;

    RETURN NEW;

END;
$$;

CREATE TRIGGER validar_desembolso
BEFORE INSERT
ON public.desembolsos
FOR EACH ROW
EXECUTE FUNCTION public.validar_desembolso();


-- 06. Proteger el historial de desembolsos.

CREATE FUNCTION public.proteger_historial_desembolsos()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN

    RAISE EXCEPTION
        'No se permite modificar ni eliminar desembolsos registrados';

END;
$$;

CREATE TRIGGER proteger_historial_desembolsos
BEFORE UPDATE OR DELETE
ON public.desembolsos
FOR EACH ROW
EXECUTE FUNCTION public.proteger_historial_desembolsos();


-- 07. Crear vista de control financiero.
-- El estado administrativo se mantiene independiente.

CREATE VIEW public.v_control_pagos
WITH (security_invoker = true)
AS
SELECT
    r.id AS remuneracion_id,
    r.trabajo_id,
    r.monto AS pago_docente,
    r.monto_desembolsado AS pago_realizado,

    r.monto - r.monto_desembolsado
        AS pago_pendiente,

    r.estado_administrativo,

    CASE
        WHEN r.monto_desembolsado = r.monto
            THEN 'Sin saldo pendiente'
        WHEN r.monto_desembolsado = 0
            THEN 'Sin desembolsos'
        ELSE 'Pago parcial'
    END AS situacion_financiera

FROM public.remuneraciones r;


-- 08. Restringir acceso a la vista y funciones.

REVOKE ALL ON public.v_control_pagos
FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT ON public.v_control_pagos
TO service_role;

REVOKE EXECUTE ON FUNCTION
    public.proteger_saldo_remuneracion(),
    public.validar_desembolso(),
    public.proteger_historial_desembolsos()
FROM PUBLIC, anon, authenticated;

REVOKE UPDATE, DELETE, TRUNCATE
ON public.desembolsos
FROM service_role;


-- 09. Documentacion de los nuevos campos.

COMMENT ON COLUMN public.desembolsos.operacion_id IS
'Identificador de operacion para evitar reintentos duplicados.';

COMMENT ON COLUMN public.remuneraciones.monto_desembolsado IS
'Monto acumulado de desembolsos, mantenido automaticamente.';

COMMENT ON VIEW public.v_control_pagos IS
'Control de remuneraciones, desembolsos y saldos pendientes.';

COMMIT;
