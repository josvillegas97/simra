BEGIN;

-- 1. Restringir las antiguas funciones de creacion.

REVOKE ALL ON FUNCTION
    public.crear_servicio_asesor_transaccional(
        uuid, uuid, uuid, text, numeric, numeric, text, text
    ),
    public.crear_servicios_asesor_masivo(
        uuid, uuid, jsonb
    )
FROM PUBLIC, anon, authenticated, service_role;

-- 2. Mantener disponible exclusivamente la creacion idempotente.

REVOKE ALL ON FUNCTION
    public.crear_servicios_asesor_idempotente(
        uuid, uuid, uuid, jsonb
    )
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION
    public.crear_servicios_asesor_idempotente(
        uuid, uuid, uuid, jsonb
    )
TO service_role;

-- 3. Documentar las restricciones.

COMMENT ON FUNCTION
    public.crear_servicio_asesor_transaccional(
        uuid, uuid, uuid, text, numeric, numeric, text, text
    )
IS 'Funcion interna para crear servicios. No debe ejecutarse directamente desde la API.';

COMMENT ON FUNCTION
    public.crear_servicios_asesor_masivo(
        uuid, uuid, jsonb
    )
IS 'Funcion anterior deshabilitada para clientes. Utilizar la funcion idempotente.';

COMMENT ON FUNCTION
    public.crear_servicios_asesor_idempotente(
        uuid, uuid, uuid, jsonb
    )
IS 'Punto autorizado de creacion individual y multiple de servicios de asesoria con idempotencia.';

-- 4. Verificar los permisos resultantes.

DO $$
BEGIN
    IF has_function_privilege(
        'service_role',
        'public.crear_servicio_asesor_transaccional(uuid,uuid,uuid,text,numeric,numeric,text,text)',
        'EXECUTE'
    ) THEN
        RAISE EXCEPTION 'RPC_INDIVIDUAL_NO_RESTRINGIDA';
    END IF;

    IF has_function_privilege(
        'service_role',
        'public.crear_servicios_asesor_masivo(uuid,uuid,jsonb)',
        'EXECUTE'
    ) THEN
        RAISE EXCEPTION 'RPC_MASIVA_ANTIGUA_NO_RESTRINGIDA';
    END IF;

    IF NOT has_function_privilege(
        'service_role',
        'public.crear_servicios_asesor_idempotente(uuid,uuid,uuid,jsonb)',
        'EXECUTE'
    ) THEN
        RAISE EXCEPTION 'RPC_IDEMPOTENTE_NO_DISPONIBLE';
    END IF;
END;
$$;

COMMIT;