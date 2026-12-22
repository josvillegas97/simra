-- SIMRA: habilitar el enlace de recursos de curso en el RPC existente.
-- Requiere 058_monitoreo_automatico_y_enlaces_recursos.sql.
-- Conserva el cuerpo, propietario y permisos del RPC y su control de versiones.
BEGIN;

DO $migracion$
DECLARE
    v_funcion regprocedure := pg_catalog.to_regprocedure(
        'public.guardar_monitoreo_transaccional(text,uuid,timestamptz,jsonb)'
    );
    v_definicion text;
    v_modificada text;
    -- Coincidir únicamente con la lista de campos de monitoreo_cursos.
    -- Si la definición instalada es distinta, detener sin sustituirla.
    v_patron text := $patron$(WHEN[[:space:]]+'monitoreo_cursos'[[:space:]]+THEN[[:space:]]+ARRAY[[:space:]]*\[[[:space:]]*'curso_semestre_id'[[:space:]]*,[[:space:]]*'empresa_id'[[:space:]]*,[[:space:]]*'di_id'[[:space:]]*,[[:space:]]*'estado_mdi_id'[[:space:]]*,[[:space:]]*'observacion_monitoreo')([[:space:]]*\])$patron$;
    v_patron_instalado text := $patron$WHEN[[:space:]]+'monitoreo_cursos'[[:space:]]+THEN[[:space:]]+ARRAY[[:space:]]*\[[[:space:]]*'curso_semestre_id'[[:space:]]*,[[:space:]]*'empresa_id'[[:space:]]*,[[:space:]]*'di_id'[[:space:]]*,[[:space:]]*'estado_mdi_id'[[:space:]]*,[[:space:]]*'observacion_monitoreo'[[:space:]]*,[[:space:]]*'recursos_url'[[:space:]]*\]$patron$;
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_attribute
        WHERE attrelid = 'public.monitoreo_cursos'::regclass
          AND attname = 'recursos_url'
          AND atttypid = 'text'::regtype
          AND NOT attisdropped
    ) THEN
        RAISE EXCEPTION 'MIGRACION_058_REQUERIDA';
    END IF;

    IF v_funcion IS NULL THEN
        RAISE EXCEPTION 'RPC_MONITOREO_NO_ENCONTRADO';
    END IF;

    v_definicion := pg_catalog.pg_get_functiondef(v_funcion);

    IF v_definicion ~ v_patron_instalado THEN
        RETURN;
    END IF;

    IF (SELECT count(*) FROM pg_catalog.regexp_matches(
            v_definicion, v_patron, 'g'
        )) <> 1 THEN
        RAISE EXCEPTION 'DEFINICION_RPC_MONITOREO_NO_RECONOCIDA';
    END IF;

    v_modificada := pg_catalog.regexp_replace(
        v_definicion,
        v_patron,
        $reemplazo$\1, 'recursos_url'\2$reemplazo$
    );

    IF v_modificada !~ v_patron_instalado OR v_modificada = v_definicion THEN
        RAISE EXCEPTION 'NO_SE_PUDO_HABILITAR_ENLACE_RECURSOS';
    END IF;

    EXECUTE v_modificada;
END;
$migracion$;

COMMIT;
