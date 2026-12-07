BEGIN;

-- =============================================
-- 1. HISTORIAL DE SERVICIOS DE ASESORIA
-- =============================================

CREATE TABLE public.pagos_asesores_historial (

    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

    pago_asesor_id uuid NOT NULL

        REFERENCES public.pagos_asesores(id)
        ON DELETE RESTRICT,

    tipo_operacion text NOT NULL

        CHECK (tipo_operacion IN ('creacion', 'ajuste')),

    datos_anteriores jsonb,

    datos_nuevos jsonb NOT NULL,

    created_at timestamptz NOT NULL
        DEFAULT clock_timestamp(),

    CONSTRAINT pagos_asesores_historial_operacion_check

        CHECK (

            (
                tipo_operacion = 'creacion'
                AND datos_anteriores IS NULL
            )

            OR

            (
                tipo_operacion = 'ajuste'
                AND datos_anteriores IS NOT NULL
            )

        )

);


CREATE INDEX idx_pagos_asesores_historial_pago

ON public.pagos_asesores_historial (

    pago_asesor_id,
    created_at DESC,
    id DESC

);


-- =============================================
-- 2. VALIDAR DATOS DEL ASESOR
-- =============================================

CREATE OR REPLACE FUNCTION
    public.validar_datos_asesor(

        p_tipo_asesor text,
        p_docente_id uuid,
        p_nombres text,
        p_apellidos text,
        p_razon_social text

    )

RETURNS void

LANGUAGE plpgsql

SET search_path = ''

AS $function$

BEGIN

    IF p_tipo_asesor IS NULL

        OR p_tipo_asesor NOT IN (

            'docente',
            'persona_externa',
            'empresa_externa'

        )

    THEN

        RAISE EXCEPTION 'TIPO_ASESOR_INVALIDO';

    END IF;


    IF p_tipo_asesor = 'docente' THEN

        IF p_docente_id IS NULL THEN

            RAISE EXCEPTION 'DOCENTE_ASESOR_REQUERIDO';

        END IF;

        IF NOT EXISTS (

            SELECT 1

            FROM public.docentes

            WHERE id = p_docente_id

        ) THEN

            RAISE EXCEPTION 'DOCENTE_NO_ENCONTRADO';

        END IF;


    ELSIF p_tipo_asesor = 'persona_externa' THEN

        IF NULLIF(btrim(p_nombres), '') IS NULL

            OR NULLIF(btrim(p_apellidos), '') IS NULL

        THEN

            RAISE EXCEPTION 'NOMBRE_ASESOR_REQUERIDO';

        END IF;


    ELSIF p_tipo_asesor = 'empresa_externa' THEN

        IF NULLIF(btrim(p_razon_social), '') IS NULL THEN

            RAISE EXCEPTION 'RAZON_SOCIAL_REQUERIDA';

        END IF;

    END IF;

END;

$function$;


-- =============================================
-- 3. CREAR ASESOR
-- =============================================

CREATE OR REPLACE FUNCTION
    public.crear_asesor_transaccional(

        p_tipo_asesor text,
        p_docente_id uuid,
        p_nombres text,
        p_apellidos text,
        p_razon_social text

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

    PERFORM public.validar_datos_asesor(

        p_tipo_asesor,
        p_docente_id,
        p_nombres,
        p_apellidos,
        p_razon_social

    );


    -- Evitar registrar dos veces al mismo
    -- docente dentro del catalogo de asesores.

    IF p_tipo_asesor = 'docente'

        AND EXISTS (

            SELECT 1

            FROM public.asesores

            WHERE docente_id = p_docente_id

        )

    THEN

        RAISE EXCEPTION 'DOCENTE_YA_REGISTRADO_COMO_ASESOR';

    END IF;


    INSERT INTO public.asesores (

        tipo_asesor,
        docente_id,
        nombres,
        apellidos,
        razon_social,
        activo

    )

    VALUES (

        p_tipo_asesor,

        CASE

            WHEN p_tipo_asesor = 'docente'
                THEN p_docente_id

            ELSE NULL

        END,

        CASE

            WHEN p_tipo_asesor = 'persona_externa'
                THEN btrim(p_nombres)

            ELSE NULL

        END,

        CASE

            WHEN p_tipo_asesor = 'persona_externa'
                THEN btrim(p_apellidos)

            ELSE NULL

        END,

        CASE

            WHEN p_tipo_asesor = 'empresa_externa'
                THEN btrim(p_razon_social)

            ELSE NULL

        END,

        true

    )

    RETURNING id INTO v_id;


    RETURN v_id;

END;

$function$;


-- =============================================
-- 4. ACTUALIZAR ASESOR
-- =============================================

CREATE OR REPLACE FUNCTION
    public.actualizar_asesor_transaccional(

        p_asesor_id uuid,
        p_updated_at_esperado timestamptz,
        p_nombres text,
        p_apellidos text,
        p_razon_social text,
        p_activo boolean

    )

RETURNS uuid

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = ''

AS $function$

DECLARE

    v_asesor public.asesores%ROWTYPE;

BEGIN

    PERFORM public.adquirir_bloqueo_economico();


    SELECT *

    INTO v_asesor

    FROM public.asesores

    WHERE id = p_asesor_id

    FOR UPDATE;


    IF NOT FOUND THEN

        RAISE EXCEPTION 'ASESOR_NO_ENCONTRADO';

    END IF;


    IF v_asesor.updated_at

        IS DISTINCT FROM p_updated_at_esperado

    THEN

        RAISE EXCEPTION 'VERSION_ASESOR_DESACTUALIZADA';

    END IF;


    IF p_activo IS NULL THEN

        RAISE EXCEPTION 'ESTADO_ASESOR_INVALIDO';

    END IF;


    PERFORM public.validar_datos_asesor(

        v_asesor.tipo_asesor,
        v_asesor.docente_id,
        p_nombres,
        p_apellidos,
        p_razon_social

    );


    UPDATE public.asesores

    SET

        nombres = CASE

            WHEN tipo_asesor = 'persona_externa'
                THEN btrim(p_nombres)

            ELSE NULL

        END,

        apellidos = CASE

            WHEN tipo_asesor = 'persona_externa'
                THEN btrim(p_apellidos)

            ELSE NULL

        END,

        razon_social = CASE

            WHEN tipo_asesor = 'empresa_externa'
                THEN btrim(p_razon_social)

            ELSE NULL

        END,

        activo = p_activo

    WHERE id = p_asesor_id;


    RETURN p_asesor_id;

END;

$function$;


-- =============================================
-- 5. VALIDAR SERVICIO DE ASESORIA
-- =============================================

CREATE OR REPLACE FUNCTION
    public.validar_datos_servicio_asesor(

        p_modalidad text,
        p_cantidad numeric,
        p_monto_unitario numeric,
        p_estado_administrativo text

    )

RETURNS void

LANGUAGE plpgsql

SET search_path = ''

AS $function$

BEGIN

    IF p_modalidad IS NULL

        OR p_modalidad NOT IN ('curso', 'sesion')

    THEN

        RAISE EXCEPTION 'MODALIDAD_ASESORIA_INVALIDA';

    END IF;


    IF p_cantidad IS NULL

        OR p_cantidad <= 0

        OR p_cantidad > 2147483647

        OR p_cantidad <> trunc(p_cantidad)

    THEN

        RAISE EXCEPTION 'CANTIDAD_ASESORIA_INVALIDA';

    END IF;


    IF p_monto_unitario IS NULL

        OR p_monto_unitario < 0

        OR p_monto_unitario > 9999999999.99

        OR p_monto_unitario <> round(p_monto_unitario, 2)

    THEN

        RAISE EXCEPTION 'TARIFA_ASESORIA_INVALIDA';

    END IF;


    IF p_cantidad * p_monto_unitario > 999999999999.99 THEN

        RAISE EXCEPTION 'TOTAL_ASESORIA_INVALIDO';

    END IF;


    IF p_estado_administrativo IS NULL

        OR p_estado_administrativo NOT IN (

            'Pendiente',
            'En proceso',
            'Aprobado'

        )

    THEN

        RAISE EXCEPTION 'ESTADO_ADMINISTRATIVO_INVALIDO';

    END IF;

END;

$function$;


-- =============================================
-- 6. PROTEGER IDENTIDAD Y SALDO DEL SERVICIO
-- =============================================

CREATE OR REPLACE FUNCTION
    public.proteger_servicio_asesor()

RETURNS trigger

LANGUAGE plpgsql

SET search_path = ''

AS $function$

BEGIN

    IF TG_OP = 'DELETE' THEN

        RAISE EXCEPTION 'SERVICIO_ASESOR_NO_ELIMINABLE';

    END IF;


    IF TG_OP = 'INSERT' THEN

        IF NEW.monto_desembolsado <> 0 THEN

            RAISE EXCEPTION 'SALDO_INICIAL_ASESORIA_INVALIDO';

        END IF;

        RETURN NEW;

    END IF;


    IF NEW.id IS DISTINCT FROM OLD.id

        OR NEW.asesor_id IS DISTINCT FROM OLD.asesor_id

        OR NEW.semestre_id IS DISTINCT FROM OLD.semestre_id

        OR NEW.escuela_id IS DISTINCT FROM OLD.escuela_id

        OR NEW.created_at IS DISTINCT FROM OLD.created_at

    THEN

        RAISE EXCEPTION 'IDENTIDAD_SERVICIO_ASESOR_INMUTABLE';

    END IF;


    -- Los desembolsos solo podran cambiar
    -- mediante el trigger de la migracion 044.

    IF NEW.monto_desembolsado

        IS DISTINCT FROM OLD.monto_desembolsado

        AND pg_trigger_depth() = 1

    THEN

        RAISE EXCEPTION 'SALDO_ASESORIA_PROTEGIDO';

    END IF;


    IF NEW.cantidad * NEW.monto_unitario
        < OLD.monto_desembolsado

    THEN

        RAISE EXCEPTION 'TOTAL_ASESORIA_INFERIOR_A_DESEMBOLSADO';

    END IF;


    -- No cambiar la modalidad de un servicio
    -- que ya tenga desembolsos.

    IF OLD.monto_desembolsado > 0

        AND NEW.modalidad IS DISTINCT FROM OLD.modalidad

    THEN

        RAISE EXCEPTION 'MODALIDAD_ASESORIA_PROTEGIDA';

    END IF;


    IF NEW.modalidad IS DISTINCT FROM OLD.modalidad

        OR NEW.cantidad IS DISTINCT FROM OLD.cantidad

        OR NEW.monto_unitario IS DISTINCT FROM OLD.monto_unitario

    THEN

        IF NULLIF(btrim(NEW.observacion), '') IS NULL THEN

            RAISE EXCEPTION 'JUSTIFICACION_ASESORIA_REQUERIDA';

        END IF;

    END IF;


    RETURN NEW;

END;

$function$;


CREATE TRIGGER trg_01_proteger_servicio_asesor

BEFORE INSERT OR UPDATE OR DELETE

ON public.pagos_asesores

FOR EACH ROW

EXECUTE FUNCTION
    public.proteger_servicio_asesor();


-- =============================================
-- 7. REGISTRAR HISTORIAL ECONOMICO
-- =============================================

CREATE OR REPLACE FUNCTION
    public.registrar_historial_servicio_asesor()

RETURNS trigger

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = ''

AS $function$

DECLARE

    v_anteriores jsonb;

    v_nuevos jsonb;

BEGIN

    v_nuevos := jsonb_build_object(

        'modalidad', NEW.modalidad,

        'cantidad', NEW.cantidad,

        'monto_unitario', NEW.monto_unitario,

        'monto_total', NEW.monto_total,

        'observacion', NEW.observacion

    );


    IF TG_OP = 'INSERT' THEN

        INSERT INTO public.pagos_asesores_historial (

            pago_asesor_id,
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


    ELSIF NEW.cantidad IS DISTINCT FROM OLD.cantidad

        OR NEW.monto_unitario IS DISTINCT FROM OLD.monto_unitario

        OR NEW.modalidad IS DISTINCT FROM OLD.modalidad

    THEN

        v_anteriores := jsonb_build_object(

            'modalidad', OLD.modalidad,

            'cantidad', OLD.cantidad,

            'monto_unitario', OLD.monto_unitario,

            'monto_total', OLD.monto_total,

            'observacion', OLD.observacion

        );


        INSERT INTO public.pagos_asesores_historial (

            pago_asesor_id,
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

    END IF;


    RETURN NEW;

END;

$function$;


CREATE TRIGGER trg_99_historial_servicio_asesor

AFTER INSERT OR UPDATE

ON public.pagos_asesores

FOR EACH ROW

EXECUTE FUNCTION
    public.registrar_historial_servicio_asesor();


-- Incorporar servicios anteriores, si existen.

INSERT INTO public.pagos_asesores_historial (

    pago_asesor_id,
    tipo_operacion,
    datos_anteriores,
    datos_nuevos

)

SELECT

    id,

    'creacion',

    NULL,

    jsonb_build_object(

        'modalidad', modalidad,

        'cantidad', cantidad,

        'monto_unitario', monto_unitario,

        'monto_total', monto_total,

        'observacion', observacion

    )

FROM public.pagos_asesores;


-- =============================================
-- 8. PROTEGER HISTORIAL
-- =============================================

CREATE OR REPLACE FUNCTION
    public.proteger_historial_servicio_asesor()

RETURNS trigger

LANGUAGE plpgsql

SET search_path = ''

AS $function$

BEGIN

    RAISE EXCEPTION 'HISTORIAL_ASESORIA_INMUTABLE';

END;

$function$;


CREATE TRIGGER trg_proteger_historial_servicio_asesor

BEFORE UPDATE OR DELETE

ON public.pagos_asesores_historial

FOR EACH ROW

EXECUTE FUNCTION
    public.proteger_historial_servicio_asesor();


-- =============================================
-- 9. CREAR SERVICIO DE ASESORIA
-- =============================================

CREATE OR REPLACE FUNCTION
    public.crear_servicio_asesor_transaccional(

        p_asesor_id uuid,
        p_semestre_id uuid,
        p_escuela_id uuid,
        p_modalidad text,
        p_cantidad numeric,
        p_monto_unitario numeric,
        p_descripcion text,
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


    PERFORM public.validar_datos_servicio_asesor(

        p_modalidad,
        p_cantidad,
        p_monto_unitario,
        'Pendiente'

    );


    IF NOT EXISTS (

        SELECT 1

        FROM public.asesores

        WHERE id = p_asesor_id

        AND activo = true

    ) THEN

        RAISE EXCEPTION 'ASESOR_NO_DISPONIBLE';

    END IF;


    IF NOT EXISTS (

        SELECT 1

        FROM public.semestres

        WHERE id = p_semestre_id

    ) THEN

        RAISE EXCEPTION 'SEMESTRE_NO_ENCONTRADO';

    END IF;


    IF NOT EXISTS (

        SELECT 1

        FROM public.escuelas

        WHERE id = p_escuela_id

    ) THEN

        RAISE EXCEPTION 'ESCUELA_NO_ENCONTRADA';

    END IF;


    INSERT INTO public.pagos_asesores (

        asesor_id,
        semestre_id,
        escuela_id,
        modalidad,
        cantidad,
        monto_unitario,
        descripcion,
        observacion,
        estado_administrativo

    )

    VALUES (

        p_asesor_id,

        p_semestre_id,

        p_escuela_id,

        p_modalidad,

        p_cantidad::integer,

        p_monto_unitario,

        NULLIF(btrim(p_descripcion), ''),

        NULLIF(btrim(p_observacion), ''),

        'Pendiente'

    )

    RETURNING id INTO v_id;


    RETURN v_id;

END;

$function$;


-- =============================================
-- 10. ACTUALIZAR SERVICIO DE ASESORIA
-- =============================================

CREATE OR REPLACE FUNCTION
    public.actualizar_servicio_asesor_transaccional(

        p_pago_asesor_id uuid,
        p_updated_at_esperado timestamptz,
        p_modalidad text,
        p_cantidad numeric,
        p_monto_unitario numeric,
        p_descripcion text,
        p_observacion text,
        p_estado_administrativo text

    )

RETURNS uuid

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = ''

AS $function$

DECLARE

    v_servicio public.pagos_asesores%ROWTYPE;

    v_observacion text;

BEGIN

    PERFORM public.adquirir_bloqueo_economico();


    PERFORM public.validar_datos_servicio_asesor(

        p_modalidad,
        p_cantidad,
        p_monto_unitario,
        p_estado_administrativo

    );


    SELECT *

    INTO v_servicio

    FROM public.pagos_asesores

    WHERE id = p_pago_asesor_id

    FOR UPDATE;


    IF NOT FOUND THEN

        RAISE EXCEPTION 'SERVICIO_ASESOR_NO_ENCONTRADO';

    END IF;


    IF v_servicio.updated_at

        IS DISTINCT FROM p_updated_at_esperado

    THEN

        RAISE EXCEPTION 'VERSION_ASESORIA_DESACTUALIZADA';

    END IF;


    v_observacion := NULLIF(btrim(p_observacion), '');


    IF p_modalidad IS DISTINCT FROM v_servicio.modalidad

        OR p_cantidad IS DISTINCT FROM v_servicio.cantidad

        OR p_monto_unitario IS DISTINCT FROM v_servicio.monto_unitario

    THEN

        IF v_observacion IS NULL THEN

            RAISE EXCEPTION 'JUSTIFICACION_ASESORIA_REQUERIDA';

        END IF;

    END IF;


    IF p_cantidad * p_monto_unitario
        < v_servicio.monto_desembolsado

    THEN

        RAISE EXCEPTION 'TOTAL_ASESORIA_INFERIOR_A_DESEMBOLSADO';

    END IF;


    UPDATE public.pagos_asesores

    SET

        modalidad = p_modalidad,

        cantidad = p_cantidad::integer,

        monto_unitario = p_monto_unitario,

        descripcion = NULLIF(btrim(p_descripcion), ''),

        observacion = v_observacion,

        estado_administrativo = p_estado_administrativo

    WHERE id = p_pago_asesor_id;


    RETURN p_pago_asesor_id;

END;

$function$;


-- =============================================
-- 11. REGISTRAR VARIOS SERVICIOS AGRUPADOS
-- =============================================

CREATE OR REPLACE FUNCTION
    public.crear_servicios_asesor_masivo(

        p_asesor_id uuid,
        p_semestre_id uuid,
        p_servicios jsonb

    )

RETURNS uuid[]

LANGUAGE plpgsql

SECURITY DEFINER

SET search_path = ''

AS $function$

DECLARE

    v_servicio jsonb;

    v_id uuid;

    v_ids uuid[] := ARRAY[]::uuid[];

BEGIN

    PERFORM public.adquirir_bloqueo_economico();


    IF p_servicios IS NULL

        OR jsonb_typeof(p_servicios) <> 'array'

    THEN

        RAISE EXCEPTION 'SERVICIOS_ASESOR_INVALIDOS';

    END IF;


    IF jsonb_array_length(p_servicios) = 0

        OR jsonb_array_length(p_servicios) > 100

    THEN

        RAISE EXCEPTION 'CANTIDAD_SERVICIOS_ASESOR_INVALIDA';

    END IF;


    FOR v_servicio IN

        SELECT value

        FROM jsonb_array_elements(p_servicios)

    LOOP

        IF jsonb_typeof(v_servicio) <> 'object' THEN

            RAISE EXCEPTION 'SERVICIO_ASESOR_INVALIDO';

        END IF;


        v_id := public.crear_servicio_asesor_transaccional(

            p_asesor_id,

            p_semestre_id,

            (v_servicio ->> 'escuela_id')::uuid,

            v_servicio ->> 'modalidad',

            (v_servicio ->> 'cantidad')::numeric,

            (v_servicio ->> 'monto_unitario')::numeric,

            v_servicio ->> 'descripcion',

            v_servicio ->> 'observacion'

        );


        v_ids := array_append(v_ids, v_id);

    END LOOP;


    RETURN v_ids;

END;

$function$;


-- =============================================
-- 12. SEGURIDAD DEL HISTORIAL
-- =============================================

ALTER TABLE public.pagos_asesores_historial

ENABLE ROW LEVEL SECURITY;


CREATE POLICY bloquear_clientes

ON public.pagos_asesores_historial

AS RESTRICTIVE

FOR ALL

TO anon, authenticated

USING (false)

WITH CHECK (false);


REVOKE ALL

ON TABLE public.pagos_asesores_historial

FROM PUBLIC, anon, authenticated, service_role;


GRANT SELECT

ON TABLE public.pagos_asesores_historial

TO service_role;


-- =============================================
-- 13. PERMISOS DE FUNCIONES
-- =============================================

REVOKE ALL ON FUNCTION

    public.validar_datos_asesor(
        text, uuid, text, text, text
    ),

    public.validar_datos_servicio_asesor(
        text, numeric, numeric, text
    ),

    public.proteger_servicio_asesor(),

    public.registrar_historial_servicio_asesor(),

    public.proteger_historial_servicio_asesor(),

    public.crear_asesor_transaccional(
        text, uuid, text, text, text
    ),

    public.actualizar_asesor_transaccional(
        uuid, timestamptz, text, text, text, boolean
    ),

    public.crear_servicio_asesor_transaccional(
        uuid, uuid, uuid, text, numeric, numeric, text, text
    ),

    public.actualizar_servicio_asesor_transaccional(
        uuid, timestamptz, text, numeric, numeric, text, text, text
    ),

    public.crear_servicios_asesor_masivo(
        uuid, uuid, jsonb
    )

FROM PUBLIC, anon, authenticated, service_role;


GRANT EXECUTE ON FUNCTION

    public.crear_asesor_transaccional(
        text, uuid, text, text, text
    ),

    public.actualizar_asesor_transaccional(
        uuid, timestamptz, text, text, text, boolean
    ),

    public.crear_servicio_asesor_transaccional(
        uuid, uuid, uuid, text, numeric, numeric, text, text
    ),

    public.actualizar_servicio_asesor_transaccional(
        uuid, timestamptz, text, numeric, numeric, text, text, text
    ),

    public.crear_servicios_asesor_masivo(
        uuid, uuid, jsonb
    )

TO service_role;


COMMIT;