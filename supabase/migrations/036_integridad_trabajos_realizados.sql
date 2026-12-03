BEGIN;

-- =============================================
-- MIGRACION 036
-- INTEGRIDAD DE TRABAJOS REALIZADOS
-- =============================================


-- =============================================
-- 1. VALIDAR REGISTROS HISTORICOS
-- =============================================

DO $migration$

BEGIN

    IF EXISTS (

        SELECT 1

        FROM public.trabajos_realizados

        WHERE cantidad <= 0
        OR cantidad <> trunc(cantidad)
        OR horas < 0

    ) THEN

        RAISE EXCEPTION
            'EXISTEN_TRABAJOS_CON_CANTIDADES_INVALIDAS';

    END IF;


    IF EXISTS (

        SELECT cc.id

        FROM public.componentes_curso cc

        JOIN public.trabajos_realizados tr
            ON tr.componente_id = cc.id

        GROUP BY cc.id, cc.cantidad

        HAVING SUM(tr.cantidad) > cc.cantidad

    ) THEN

        RAISE EXCEPTION
            'EXISTEN_TRABAJOS_QUE_SUPERAN_CANTIDAD_REQUERIDA';

    END IF;

END;

$migration$;


-- =============================================
-- 2. VALIDAR CANTIDADES ENTERAS
-- =============================================

ALTER TABLE public.trabajos_realizados

ADD CONSTRAINT trabajos_realizados_cantidad_entera_check

CHECK (

    cantidad > 0

    AND cantidad = trunc(cantidad)

    AND cantidad <= 99999999

);


-- =============================================
-- 3. INDICE PARA CONSULTAS POR ASIGNACION
-- =============================================

CREATE INDEX IF NOT EXISTS
    idx_trabajos_realizados_asignacion_id

ON public.trabajos_realizados (
    asignacion_id
);


-- =============================================
-- 4. PROTEGER IDENTIDAD E HISTORIAL
-- =============================================

CREATE OR REPLACE FUNCTION
    public.proteger_trabajo_realizado()

RETURNS trigger

LANGUAGE plpgsql

SECURITY INVOKER

SET search_path = ''

AS $function$

BEGIN

    -- Proteger trabajos vinculados
    -- a remuneraciones.

    IF EXISTS (

        SELECT 1

        FROM public.remuneraciones r

        WHERE r.trabajo_id = OLD.id

    ) THEN

        RAISE EXCEPTION
            'TRABAJO_CON_REMUNERACION';

    END IF;


    -- Permitir eliminar trabajos
    -- sin remuneracion vinculada.

    IF TG_OP = 'DELETE' THEN

        RETURN OLD;

    END IF;


    -- Impedir cambios en la identidad
    -- del trabajo realizado.

    IF NEW.id IS DISTINCT FROM OLD.id

        OR NEW.asignacion_id
            IS DISTINCT FROM OLD.asignacion_id

        OR NEW.componente_id
            IS DISTINCT FROM OLD.componente_id

    THEN

        RAISE EXCEPTION
            'IDENTIDAD_TRABAJO_NO_MODIFICABLE';

    END IF;


    RETURN NEW;

END;

$function$;


-- =============================================
-- 5. VALIDAR CANTIDAD ACUMULADA
-- =============================================

CREATE OR REPLACE FUNCTION
    public.validar_cantidad_trabajo_realizado()

RETURNS trigger

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = ''

AS $function$

DECLARE

    v_cantidad_requerida numeric;

    v_cantidad_acumulada numeric;

BEGIN

    -- Validar cantidad del nuevo registro.

    IF NEW.cantidad IS NULL

        OR NEW.cantidad <= 0

        OR NEW.cantidad <> trunc(NEW.cantidad)

        OR NEW.cantidad > 99999999

    THEN

        RAISE EXCEPTION
            'CANTIDAD_TRABAJO_INVALIDA';

    END IF;


    -- Validar horas informativas.

    IF NEW.horas IS NULL
        OR NEW.horas < 0

    THEN

        RAISE EXCEPTION
            'HORAS_TRABAJO_INVALIDAS';

    END IF;


    -- Obtener cantidad requerida y bloquear
    -- el componente economico.

    SELECT cc.cantidad

    INTO v_cantidad_requerida

    FROM public.componentes_curso cc

    WHERE cc.id = NEW.componente_id

    FOR UPDATE;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'COMPONENTE_NO_ENCONTRADO';

    END IF;


    -- Calcular cantidad previamente realizada.

    SELECT COALESCE(
        SUM(tr.cantidad),
        0
    )

    INTO v_cantidad_acumulada

    FROM public.trabajos_realizados tr

    WHERE tr.componente_id = NEW.componente_id

    AND tr.id IS DISTINCT FROM NEW.id;


    -- Verificar limite acumulado.

    IF v_cantidad_acumulada + NEW.cantidad
        > v_cantidad_requerida

    THEN

        RAISE EXCEPTION
            'CANTIDAD_REALIZADA_SUPERA_REQUERIDA';

    END IF;


    RETURN NEW;

END;

$function$;


-- =============================================
-- 6. CREAR TRIGGERS DE PROTECCION
-- =============================================

CREATE TRIGGER
    trg_01_proteger_trabajo_realizado

BEFORE UPDATE OR DELETE

ON public.trabajos_realizados

FOR EACH ROW

EXECUTE FUNCTION
    public.proteger_trabajo_realizado();


CREATE TRIGGER
    trg_02_validar_cantidad_trabajo_realizado

BEFORE INSERT OR UPDATE

ON public.trabajos_realizados

FOR EACH ROW

EXECUTE FUNCTION
    public.validar_cantidad_trabajo_realizado();


-- =============================================
-- 7. PROTEGER PERMISOS DE FUNCIONES
-- =============================================

REVOKE ALL

ON FUNCTION
    public.proteger_trabajo_realizado()

FROM PUBLIC, anon, authenticated;


GRANT EXECUTE

ON FUNCTION
    public.proteger_trabajo_realizado()

TO service_role;


REVOKE ALL

ON FUNCTION
    public.validar_cantidad_trabajo_realizado()

FROM PUBLIC, anon, authenticated;


GRANT EXECUTE

ON FUNCTION
    public.validar_cantidad_trabajo_realizado()

TO service_role;


-- =============================================
-- 8. PERMITIR ELIMINACION CONTROLADA
-- =============================================

GRANT DELETE

ON TABLE public.trabajos_realizados

TO service_role;


-- =============================================
-- 9. DOCUMENTACION
-- =============================================

COMMENT ON FUNCTION
    public.proteger_trabajo_realizado()

IS 'Protege la identidad de los trabajos realizados
e impide modificar o eliminar registros vinculados
a remuneraciones.';


COMMENT ON FUNCTION
    public.validar_cantidad_trabajo_realizado()

IS 'Valida que la cantidad acumulada de trabajos
realizados no supere la cantidad requerida del
componente economico correspondiente.';


COMMENT ON COLUMN
    public.trabajos_realizados.horas

IS 'Horas informativas de elaboracion.
No determinan directamente la remuneracion.';


COMMIT;