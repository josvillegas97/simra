BEGIN;

-- =============================================
-- 1. VERIFICAR ENTORNO TEST
-- =============================================

DO $$
BEGIN
    IF (
        SELECT count(*)
        FROM public.semestres
        WHERE codigo IN ('2090-1', '2090-2')
    ) <> 2 THEN
        RAISE EXCEPTION
            'ENTORNO_SIMRA_TEST_NO_IDENTIFICADO';
    END IF;
END;
$$;

-- =============================================
-- 2. VERIFICAR SEGURIDAD Y PERMISOS
-- =============================================

DO $$
DECLARE
    v_tabla text;
    v_rol text;
    v_permiso text;
    v_funcion text;
BEGIN

    FOREACH v_tabla IN ARRAY ARRAY[
        'montos_equipos_diseno',
        'montos_equipos_diseno_historial'
    ]
    LOOP

        -- Verificar RLS.

        IF NOT EXISTS (
            SELECT 1
            FROM pg_class c
            JOIN pg_namespace n
                ON n.oid = c.relnamespace
            WHERE n.nspname = 'public'
            AND c.relname = v_tabla
            AND c.relrowsecurity
        ) THEN
            RAISE EXCEPTION
                'RLS_NO_HABILITADO: %', v_tabla;
        END IF;

        -- Clientes sin acceso directo.

        FOREACH v_rol IN ARRAY ARRAY[
            'anon',
            'authenticated'
        ]
        LOOP
            FOREACH v_permiso IN ARRAY ARRAY[
                'SELECT',
                'INSERT',
                'UPDATE',
                'DELETE',
                'TRUNCATE'
            ]
            LOOP
                IF has_table_privilege(
                    v_rol,
                    'public.' || v_tabla,
                    v_permiso
                ) THEN
                    RAISE EXCEPTION
                        'PERMISO_INDEBIDO: %, %, %',
                        v_rol,
                        v_tabla,
                        v_permiso;
                END IF;
            END LOOP;
        END LOOP;

        -- El servidor solo puede consultar.

        IF NOT has_table_privilege(
            'service_role',
            'public.' || v_tabla,
            'SELECT'
        ) THEN
            RAISE EXCEPTION
                'PERMISO_SELECT_NO_DISPONIBLE';
        END IF;

        FOREACH v_permiso IN ARRAY ARRAY[
            'INSERT',
            'UPDATE',
            'DELETE',
            'TRUNCATE'
        ]
        LOOP
            IF has_table_privilege(
                'service_role',
                'public.' || v_tabla,
                v_permiso
            ) THEN
                RAISE EXCEPTION
                    'ESCRITURA_DIRECTA_PERMITIDA: %, %',
                    v_tabla,
                    v_permiso;
            END IF;
        END LOOP;

    END LOOP;

    -- Verificar permisos de RPC.

    FOREACH v_funcion IN ARRAY ARRAY[
        'public.crear_monto_equipo_diseno_transaccional(uuid,text,numeric,text)',
        'public.actualizar_monto_equipo_diseno_transaccional(uuid,timestamptz,numeric,text)'
    ]
    LOOP

        IF has_function_privilege(
            'anon',
            v_funcion,
            'EXECUTE'
        )
        OR has_function_privilege(
            'authenticated',
            v_funcion,
            'EXECUTE'
        ) THEN
            RAISE EXCEPTION
                'RPC_ACCESIBLE_POR_CLIENTES: %',
                v_funcion;
        END IF;

        IF NOT has_function_privilege(
            'service_role',
            v_funcion,
            'EXECUTE'
        ) THEN
            RAISE EXCEPTION
                'RPC_NO_DISPONIBLE_SERVIDOR: %',
                v_funcion;
        END IF;

    END LOOP;

    RAISE NOTICE 'OK: Seguridad y permisos';

END;
$$;

-- =============================================
-- 3. PRUEBAS TRANSACCIONALES
-- =============================================

SET LOCAL ROLE service_role;

DO $$
DECLARE
    v_semestre uuid;
    v_id uuid;

    v_version_original timestamptz;
    v_version_nueva timestamptz;

    v_monto_original numeric;
    v_monto_actual numeric;

    v_historial_original integer;
    v_historial_actual integer;

    v_total_original numeric;
    v_total_actual numeric;

    v_concepto text;
    v_error text;
    v_importe numeric;

BEGIN

    -- Obtener registro existente.

    SELECT id
    INTO STRICT v_semestre
    FROM public.semestres
    WHERE codigo = '2090-1';

    SELECT
        id,
        updated_at,
        monto_asignado,
        concepto
    INTO STRICT
        v_id,
        v_version_original,
        v_monto_original,
        v_concepto
    FROM public.montos_equipos_diseno
    WHERE semestre_id = v_semestre
    AND concepto = 'equipo_extras';

    SELECT count(*)
    INTO v_historial_original
    FROM public.montos_equipos_diseno_historial
    WHERE monto_equipo_id = v_id;

    SELECT sum(monto_asignado)
    INTO v_total_original
    FROM public.montos_equipos_diseno;

    -- =========================================
    -- A. RECHAZAR CONCEPTO DUPLICADO
    -- =========================================

    BEGIN

        PERFORM
            public.crear_monto_equipo_diseno_transaccional(
                v_semestre,
                'equipo_extras',
                500,
                'Duplicado TEST'
            );

        RAISE EXCEPTION 'PRUEBA_NO_RECHAZADA';

    EXCEPTION WHEN OTHERS THEN

        GET STACKED DIAGNOSTICS
            v_error = MESSAGE_TEXT;

        IF v_error <>
            'MONTO_EQUIPO_DISENO_YA_REGISTRADO'
        THEN
            RAISE;
        END IF;

    END;

    RAISE NOTICE 'OK: Concepto duplicado rechazado';

    -- =========================================
    -- B. RECHAZAR CONCEPTO INVALIDO
    -- =========================================

    BEGIN

        PERFORM
            public.crear_monto_equipo_diseno_transaccional(
                v_semestre,
                'concepto_invalido',
                500,
                'Concepto invalido TEST'
            );

        RAISE EXCEPTION 'PRUEBA_NO_RECHAZADA';

    EXCEPTION WHEN OTHERS THEN

        GET STACKED DIAGNOSTICS
            v_error = MESSAGE_TEXT;

        IF v_error <>
            'CONCEPTO_EQUIPO_DISENO_INVALIDO'
        THEN
            RAISE;
        END IF;

    END;

    RAISE NOTICE 'OK: Concepto invalido rechazado';

    -- =========================================
    -- C. RECHAZAR IMPORTES INVALIDOS
    -- =========================================

    FOREACH v_importe IN ARRAY ARRAY[
        -100.00::numeric,
        100.125::numeric,
        1000000000000.00::numeric,
        NULL::numeric
    ]
    LOOP

        BEGIN

            PERFORM
                public.actualizar_monto_equipo_diseno_transaccional(
                    v_id,
                    v_version_original,
                    v_importe,
                    'Importe invalido TEST'
                );

            RAISE EXCEPTION 'PRUEBA_NO_RECHAZADA';

        EXCEPTION WHEN OTHERS THEN

            GET STACKED DIAGNOSTICS
                v_error = MESSAGE_TEXT;

            IF v_error <>
                'MONTO_EQUIPO_DISENO_INVALIDO'
            THEN
                RAISE;
            END IF;

        END;

    END LOOP;

    RAISE NOTICE 'OK: Importes invalidos rechazados';

    -- =========================================
    -- D. RECHAZAR AJUSTE SIN JUSTIFICACION
    -- =========================================

    BEGIN

        PERFORM
            public.actualizar_monto_equipo_diseno_transaccional(
                v_id,
                v_version_original,
                1200,
                '   '
            );

        RAISE EXCEPTION 'PRUEBA_NO_RECHAZADA';

    EXCEPTION WHEN OTHERS THEN

        GET STACKED DIAGNOSTICS
            v_error = MESSAGE_TEXT;

        IF v_error <>
            'JUSTIFICACION_MONTO_EQUIPO_REQUERIDA'
        THEN
            RAISE;
        END IF;

    END;

    RAISE NOTICE 'OK: Justificacion obligatoria';

    -- =========================================
    -- E. RECHAZAR AJUSTE SIN CAMBIO MONETARIO
    -- =========================================

    BEGIN

        PERFORM
            public.actualizar_monto_equipo_diseno_transaccional(
                v_id,
                v_version_original,
                v_monto_original,
                'Sin cambios TEST'
            );

        RAISE EXCEPTION 'PRUEBA_NO_RECHAZADA';

    EXCEPTION WHEN OTHERS THEN

        GET STACKED DIAGNOSTICS
            v_error = MESSAGE_TEXT;

        IF v_error <>
            'MONTO_EQUIPO_DISENO_SIN_CAMBIOS'
        THEN
            RAISE;
        END IF;

    END;

    RAISE NOTICE 'OK: Ajuste sin cambios rechazado';

    -- =========================================
    -- F. VERIFICAR QUE LOS RECHAZOS
    -- NO GENERARON CAMBIOS
    -- =========================================

    IF NOT EXISTS (
        SELECT 1
        FROM public.montos_equipos_diseno
        WHERE id = v_id
        AND monto_asignado = v_monto_original
        AND updated_at = v_version_original
    ) THEN
        RAISE EXCEPTION
            'RECHAZOS_MODIFICARON_REGISTRO';
    END IF;

    IF (
        SELECT count(*)
        FROM public.montos_equipos_diseno_historial
        WHERE monto_equipo_id = v_id
    ) <> v_historial_original THEN
        RAISE EXCEPTION
            'RECHAZOS_GENERARON_HISTORIAL';
    END IF;

    RAISE NOTICE 'OK: Rechazos sin efectos secundarios';

    -- =========================================
    -- G. REALIZAR AJUSTE VALIDO
    -- =========================================

    PERFORM
        public.actualizar_monto_equipo_diseno_transaccional(
            v_id,
            v_version_original,
            v_monto_original + 200,
            'Incremento transaccional TEST'
        );

    SELECT
        monto_asignado,
        updated_at
    INTO STRICT
        v_monto_actual,
        v_version_nueva
    FROM public.montos_equipos_diseno
    WHERE id = v_id;

    IF v_monto_actual IS DISTINCT FROM
        (v_monto_original + 200)
    THEN
        RAISE EXCEPTION
            'AJUSTE_MONETARIO_INCORRECTO';
    END IF;

    IF v_version_nueva <= v_version_original THEN
        RAISE EXCEPTION
            'VERSION_NO_INCREMENTADA';
    END IF;

    SELECT count(*)
    INTO v_historial_actual
    FROM public.montos_equipos_diseno_historial
    WHERE monto_equipo_id = v_id;

    IF v_historial_actual <>
        v_historial_original + 1
    THEN
        RAISE EXCEPTION
            'HISTORIAL_AJUSTE_INCORRECTO';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.montos_equipos_diseno_historial
        WHERE monto_equipo_id = v_id
        AND tipo_operacion = 'ajuste'
        AND monto_anterior = v_monto_original
        AND monto_nuevo = v_monto_actual
        AND observacion = 'Incremento transaccional TEST'
    ) THEN
        RAISE EXCEPTION
            'DETALLE_HISTORIAL_INCORRECTO';
    END IF;

    RAISE NOTICE 'OK: Ajuste valido e historial';

    -- =========================================
    -- H. RECHAZAR VERSION DESACTUALIZADA
    -- =========================================

    BEGIN

        PERFORM
            public.actualizar_monto_equipo_diseno_transaccional(
                v_id,
                v_version_original,
                1500,
                'Version antigua TEST'
            );

        RAISE EXCEPTION 'PRUEBA_NO_RECHAZADA';

    EXCEPTION WHEN OTHERS THEN

        GET STACKED DIAGNOSTICS
            v_error = MESSAGE_TEXT;

        IF v_error <>
            'VERSION_MONTO_EQUIPO_DESACTUALIZADA'
        THEN
            RAISE;
        END IF;

    END;

    RAISE NOTICE 'OK: Version desactualizada rechazada';

    -- =========================================
    -- I. PERMITIR MONTO CERO
    -- =========================================

    PERFORM
        public.actualizar_monto_equipo_diseno_transaccional(
            v_id,
            v_version_nueva,
            0,
            'Asignacion cero TEST'
        );

    SELECT
        monto_asignado,
        updated_at
    INTO STRICT
        v_monto_actual,
        v_version_nueva
    FROM public.montos_equipos_diseno
    WHERE id = v_id;

    IF v_monto_actual IS DISTINCT FROM 0::numeric
    THEN
        RAISE EXCEPTION
            'MONTO_CERO_NO_REGISTRADO';
    END IF;

    RAISE NOTICE 'OK: Monto cero permitido';

    -- =========================================
    -- J. RESTABLECER MONTO ORIGINAL
    -- =========================================

    PERFORM
        public.actualizar_monto_equipo_diseno_transaccional(
            v_id,
            v_version_nueva,
            v_monto_original,
            'Restablecimiento TEST'
        );

    SELECT sum(monto_asignado)
    INTO v_total_actual
    FROM public.montos_equipos_diseno;

    IF v_total_actual IS DISTINCT FROM
        v_total_original
    THEN
        RAISE EXCEPTION
            'TOTAL_ECONOMICO_MODIFICADO';
    END IF;

    RAISE NOTICE 'OK: Total economico restablecido';

END;
$$;

RESET ROLE;

-- =============================================
-- 4. PROTECCION DEL HISTORIAL
-- =============================================

DO $$
DECLARE
    v_id uuid;
    v_historial_id uuid;
    v_error text;
BEGIN

    SELECT id
    INTO STRICT v_id
    FROM public.montos_equipos_diseno
    WHERE semestre_id = (
        SELECT id
        FROM public.semestres
        WHERE codigo = '2090-1'
    )
    AND concepto = 'equipo_extras';

    SELECT id
    INTO v_historial_id
    FROM public.montos_equipos_diseno_historial
    WHERE monto_equipo_id = v_id
    LIMIT 1;

    IF v_historial_id IS NULL THEN
        RAISE EXCEPTION
            'HISTORIAL_NO_DISPONIBLE';
    END IF;

    -- Impedir eliminacion del registro.

    BEGIN

        DELETE FROM public.montos_equipos_diseno
        WHERE id = v_id;

        RAISE EXCEPTION 'PRUEBA_NO_RECHAZADA';

    EXCEPTION WHEN OTHERS THEN

        GET STACKED DIAGNOSTICS
            v_error = MESSAGE_TEXT;

        IF v_error <>
            'MONTO_EQUIPO_DISENO_NO_ELIMINABLE'
        THEN
            RAISE;
        END IF;

    END;

    RAISE NOTICE 'OK: Eliminacion de monto bloqueada';

    -- Impedir modificacion del historial.

    BEGIN

        UPDATE public.montos_equipos_diseno_historial
        SET observacion = 'Alteracion TEST'
        WHERE id = v_historial_id;

        RAISE EXCEPTION 'PRUEBA_NO_RECHAZADA';

    EXCEPTION WHEN OTHERS THEN

        GET STACKED DIAGNOSTICS
            v_error = MESSAGE_TEXT;

        IF v_error <>
            'HISTORIAL_MONTO_EQUIPO_DISENO_INMUTABLE'
        THEN
            RAISE;
        END IF;

    END;

    RAISE NOTICE 'OK: Modificacion de historial bloqueada';

    -- Impedir eliminacion del historial.

    BEGIN

        DELETE FROM public.montos_equipos_diseno_historial
        WHERE id = v_historial_id;

        RAISE EXCEPTION 'PRUEBA_NO_RECHAZADA';

    EXCEPTION WHEN OTHERS THEN

        GET STACKED DIAGNOSTICS
            v_error = MESSAGE_TEXT;

        IF v_error <>
            'HISTORIAL_MONTO_EQUIPO_DISENO_INMUTABLE'
        THEN
            RAISE;
        END IF;

    END;

    RAISE NOTICE 'OK: Eliminacion de historial bloqueada';

    -- Impedir cambios de identidad.

    BEGIN

        UPDATE public.montos_equipos_diseno
        SET concepto = 'disenadores_externos'
        WHERE id = v_id;

        RAISE EXCEPTION 'PRUEBA_NO_RECHAZADA';

    EXCEPTION WHEN OTHERS THEN

        GET STACKED DIAGNOSTICS
            v_error = MESSAGE_TEXT;

        IF v_error <>
            'IDENTIDAD_MONTO_EQUIPO_DISENO_PROTEGIDA'
        THEN
            RAISE;
        END IF;

    END;

    RAISE NOTICE 'OK: Identidad economica protegida';

END;
$$;

-- =============================================
-- 5. VERIFICAR RESTRICCIONES
-- =============================================

SET CONSTRAINTS ALL IMMEDIATE;

-- =============================================
-- 6. DESCARTAR CAMBIOS DE PRUEBA
-- =============================================

ROLLBACK;

SELECT
    'PRUEBAS FINALIZADAS - SIN CAMBIOS PERSISTENTES'
    AS resultado;