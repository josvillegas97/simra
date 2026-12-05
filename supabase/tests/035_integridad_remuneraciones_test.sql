BEGIN;

SET LOCAL ROLE service_role;

DO $test$

DECLARE

    v_trabajo_id uuid;
    v_remuneracion_id uuid;

    v_monto_base numeric;
    v_registro record;

    v_total_historial integer;
    v_total_pruebas integer := 0;

BEGIN

    -- =========================================
    -- PREPARAR DATOS FICTICIOS
    -- =========================================

SELECT
    tr.id,
    tr.cantidad * cc.monto_unitario
INTO STRICT
    v_trabajo_id,
    v_monto_base
FROM public.trabajos_realizados tr
JOIN public.componentes_curso cc
    ON cc.id = tr.componente_id
JOIN public.cursos_semestre cs
    ON cs.id = cc.curso_semestre_id
JOIN public.semestres s
    ON s.id = cs.semestre_id
WHERE s.codigo IN ('2090-1', '2090-2')
AND tr.cantidad * cc.monto_unitario >= 100
AND tr.cantidad * cc.monto_unitario <= 9999999999.99
AND NOT EXISTS (
    SELECT 1
    FROM public.remuneraciones r
    WHERE r.trabajo_id = tr.id
)
ORDER BY tr.created_at, tr.id
LIMIT 1;


    -- =========================================
    -- PRUEBA 01
    -- REGISTRAR REMUNERACION COMPLETA
    -- =========================================

    INSERT INTO public.remuneraciones (
        trabajo_id,
        monto,
        modalidad_calculo
    )

    VALUES (
        v_trabajo_id,
        0,
        'completo'
    )

    RETURNING id
    INTO v_remuneracion_id;


    SELECT *

    INTO STRICT v_registro

    FROM public.remuneraciones

    WHERE id = v_remuneracion_id;


    IF v_registro.monto_base <> v_monto_base

        OR v_registro.monto <> v_monto_base

        OR v_registro.monto_descuento <> 0

        OR v_registro.monto_desembolsado <> 0

        OR v_registro.estado_administrativo <> 'Pendiente'

    THEN

        RAISE EXCEPTION 'PRUEBA_FALLIDA_01';

    END IF;


    v_monto_base := v_registro.monto_base;

    v_total_pruebas := v_total_pruebas + 1;

    RAISE NOTICE
        '01 CONFORME: Remuneracion completa automatica';


    -- =========================================
    -- PRUEBA 02
    -- DESCUENTO PORCENTUAL
    -- =========================================

    UPDATE public.remuneraciones

    SET modalidad_calculo = 'porcentual',

        porcentaje_descuento = 20,

        justificacion_ajuste =
            'Cumplimiento parcial del material'

    WHERE id = v_remuneracion_id;


    SELECT *

    INTO STRICT v_registro

    FROM public.remuneraciones

    WHERE id = v_remuneracion_id;


    IF v_registro.monto <> (v_monto_base - round(v_monto_base * 0.20, 2))

        OR v_registro.monto_descuento <> round(v_monto_base * 0.20, 2)

        OR v_registro.monto_base <> v_monto_base

    THEN

        RAISE EXCEPTION 'PRUEBA_FALLIDA_02';

    END IF;


    v_total_pruebas := v_total_pruebas + 1;

    RAISE NOTICE
        '02 CONFORME: Descuento porcentual del 20 por ciento';


    -- =========================================
    -- PRUEBA 03
    -- MONTO PERSONALIZADO
    -- =========================================

    UPDATE public.remuneraciones

    SET modalidad_calculo = 'personalizado',

        monto = v_monto_base - 50,

        justificacion_ajuste =
            'Monto reconocido por revision'

    WHERE id = v_remuneracion_id;


    SELECT *

    INTO STRICT v_registro

    FROM public.remuneraciones

    WHERE id = v_remuneracion_id;


    IF v_registro.monto <> (v_monto_base - 50)

        OR v_registro.monto_descuento <> 50

        OR v_registro.porcentaje_descuento IS NOT NULL

        OR v_registro.monto_base <> v_monto_base

    THEN

        RAISE EXCEPTION 'PRUEBA_FALLIDA_03';

    END IF;


    v_total_pruebas := v_total_pruebas + 1;

    RAISE NOTICE
        '03 CONFORME: Monto personalizado';


    -- =========================================
    -- PRUEBA 04
    -- RECHAZAR MONTO SUPERIOR AL BASE
    -- =========================================

    BEGIN

        UPDATE public.remuneraciones

        SET monto = v_monto_base + 50

        WHERE id = v_remuneracion_id;

        RAISE EXCEPTION 'PRUEBA_FALLIDA_04';

    EXCEPTION WHEN OTHERS THEN

        IF SQLERRM <> 'MONTO_REMUNERACION_INVALIDO'
        THEN
            RAISE;
        END IF;

    END;


    v_total_pruebas := v_total_pruebas + 1;

    RAISE NOTICE
        '04 CONFORME: Monto superior al base rechazado';


    -- =========================================
    -- PRUEBA 05
    -- RECHAZAR MONTO NEGATIVO
    -- =========================================

    BEGIN

        UPDATE public.remuneraciones

        SET monto = -10

        WHERE id = v_remuneracion_id;

        RAISE EXCEPTION 'PRUEBA_FALLIDA_05';

    EXCEPTION WHEN OTHERS THEN

        IF SQLERRM <> 'MONTO_REMUNERACION_INVALIDO'
        THEN
            RAISE;
        END IF;

    END;


    v_total_pruebas := v_total_pruebas + 1;

    RAISE NOTICE
        '05 CONFORME: Monto negativo rechazado';


    -- =========================================
    -- PRUEBA 06
    -- RECHAZAR PORCENTAJE INVALIDO
    -- =========================================

    BEGIN

        UPDATE public.remuneraciones

        SET modalidad_calculo = 'porcentual',

            porcentaje_descuento = 101

        WHERE id = v_remuneracion_id;

        RAISE EXCEPTION 'PRUEBA_FALLIDA_06';

    EXCEPTION WHEN OTHERS THEN

        IF SQLERRM <> 'PORCENTAJE_DESCUENTO_INVALIDO'
        THEN
            RAISE;
        END IF;

    END;


    v_total_pruebas := v_total_pruebas + 1;

    RAISE NOTICE
        '06 CONFORME: Porcentaje invalido rechazado';


    -- =========================================
    -- PRUEBA 07
    -- EXIGIR JUSTIFICACION DEL DESCUENTO
    -- =========================================

    BEGIN

        UPDATE public.remuneraciones

        SET monto = v_monto_base - 100,

            justificacion_ajuste = '   '

        WHERE id = v_remuneracion_id;

        RAISE EXCEPTION 'PRUEBA_FALLIDA_07';

    EXCEPTION WHEN OTHERS THEN

        IF SQLERRM <> 'JUSTIFICACION_AJUSTE_REQUERIDA'
        THEN
            RAISE;
        END IF;

    END;


    v_total_pruebas := v_total_pruebas + 1;

    RAISE NOTICE
        '07 CONFORME: Justificacion obligatoria';


    -- =========================================
    -- PRUEBA 08
    -- PERMITIR DESCUENTO DEL 100 por ciento
    -- =========================================

    UPDATE public.remuneraciones

    SET modalidad_calculo = 'porcentual',

        porcentaje_descuento = 100,

        justificacion_ajuste =
            'Material no aprobado'

    WHERE id = v_remuneracion_id;


    SELECT *

    INTO STRICT v_registro

    FROM public.remuneraciones

    WHERE id = v_remuneracion_id;


    IF v_registro.monto <> 0

        OR v_registro.monto_descuento <> v_monto_base

    THEN

        RAISE EXCEPTION 'PRUEBA_FALLIDA_08';

    END IF;


    v_total_pruebas := v_total_pruebas + 1;

    RAISE NOTICE
        '08 CONFORME: Descuento del 100 por ciento permitido';


    -- =========================================
    -- PRUEBA 09
    -- RESTABLECER REMUNERACION COMPLETA
    -- =========================================

    UPDATE public.remuneraciones

    SET modalidad_calculo = 'completo'

    WHERE id = v_remuneracion_id;


    SELECT *

    INTO STRICT v_registro

    FROM public.remuneraciones

    WHERE id = v_remuneracion_id;


    IF v_registro.monto <> v_monto_base

        OR v_registro.monto_descuento <> 0

        OR v_registro.porcentaje_descuento IS NOT NULL

        OR v_registro.justificacion_ajuste IS NOT NULL

    THEN

        RAISE EXCEPTION 'PRUEBA_FALLIDA_09';

    END IF;


    v_total_pruebas := v_total_pruebas + 1;

    RAISE NOTICE
        '09 CONFORME: Remuneracion completa restablecida';


    -- =========================================
    -- PRUEBA 10
    -- PROTEGER IMPORTE BASE ORIGINAL
    -- =========================================

    BEGIN

        UPDATE public.remuneraciones

        SET monto_base = v_monto_base + 150

        WHERE id = v_remuneracion_id;

        RAISE EXCEPTION 'PRUEBA_FALLIDA_10';

    EXCEPTION WHEN OTHERS THEN

        IF SQLERRM <> 'MONTO_BASE_NO_MODIFICABLE'
        THEN
            RAISE;
        END IF;

    END;


    v_total_pruebas := v_total_pruebas + 1;

    RAISE NOTICE
        '10 CONFORME: Importe base protegido';


    -- =========================================
    -- PRUEBA 11
    -- IMPEDIR REMUNERACION DUPLICADA
    -- =========================================

    BEGIN

        INSERT INTO public.remuneraciones (
            trabajo_id,
            monto
        )

        VALUES (
            v_trabajo_id,
            v_monto_base
        );

        RAISE EXCEPTION 'PRUEBA_FALLIDA_11';

    EXCEPTION

        WHEN unique_violation THEN
            NULL;

    END;


    v_total_pruebas := v_total_pruebas + 1;

    RAISE NOTICE
        '11 CONFORME: Remuneracion duplicada rechazada';


    -- =========================================
    -- PRUEBA 12
    -- VERIFICAR HISTORIAL ECONOMICO
    -- =========================================

    SELECT COUNT(*)

    INTO v_total_historial

    FROM public.remuneraciones_historial

    WHERE remuneracion_id = v_remuneracion_id;


    IF v_total_historial <> 5 THEN

        RAISE EXCEPTION
            'PRUEBA_FALLIDA_12: Historial %',
            v_total_historial;

    END IF;


    IF NOT EXISTS (

        SELECT 1

        FROM public.remuneraciones_historial

        WHERE remuneracion_id = v_remuneracion_id

        AND tipo_operacion = 'creacion'

        AND datos_anteriores IS NULL

        AND (datos_nuevos->>'monto')::numeric = v_monto_base

    ) THEN

        RAISE EXCEPTION 'PRUEBA_FALLIDA_12_CREACION';

    END IF;


    IF NOT EXISTS (

        SELECT 1

        FROM public.remuneraciones_historial

        WHERE remuneracion_id = v_remuneracion_id

        AND tipo_operacion = 'ajuste'

        AND (datos_anteriores->>'monto')::numeric = v_monto_base

        AND (datos_nuevos->>'monto')::numeric = (v_monto_base - round(v_monto_base * 0.20, 2))

    ) THEN

        RAISE EXCEPTION 'PRUEBA_FALLIDA_12_AJUSTE';

    END IF;


    v_total_pruebas := v_total_pruebas + 1;

    RAISE NOTICE
        '12 CONFORME: Historial economico correcto';


    -- =========================================
    -- PRUEBA 13
    -- PROTEGER HISTORIAL
    -- =========================================

    BEGIN

        UPDATE public.remuneraciones_historial

        SET datos_nuevos = '{}'::jsonb

        WHERE remuneracion_id = v_remuneracion_id;

        RAISE EXCEPTION 'PRUEBA_FALLIDA_13';

    EXCEPTION

        WHEN insufficient_privilege THEN
            NULL;

    END;


    v_total_pruebas := v_total_pruebas + 1;

    RAISE NOTICE
        '13 CONFORME: Historial de solo lectura';


    -- =========================================
    -- PRUEBA 14
    -- CAMBIAR ESTADO ADMINISTRATIVO
    -- =========================================

    UPDATE public.remuneraciones

    SET estado_administrativo = 'Aprobado'

    WHERE id = v_remuneracion_id;


    SELECT *

    INTO STRICT v_registro

    FROM public.remuneraciones

    WHERE id = v_remuneracion_id;


    IF v_registro.estado_administrativo <> 'Aprobado'

        OR v_registro.monto <> v_monto_base

        OR v_registro.monto_desembolsado <> 0

    THEN

        RAISE EXCEPTION 'PRUEBA_FALLIDA_14';

    END IF;


    v_total_pruebas := v_total_pruebas + 1;

    RAISE NOTICE
        '14 CONFORME: Estado administrativo independiente';


    -- =========================================
    -- PRUEBA 15
    -- REGISTRAR DESEMBOLSO PARCIAL
    -- =========================================

    INSERT INTO public.desembolsos (
        remuneracion_id,
        fecha,
        monto,
        observacion
    )

    VALUES (
        v_remuneracion_id,
        CURRENT_DATE,
        round(v_monto_base * 0.50, 2),
        'Desembolso temporal de prueba'
    );


    SELECT *

    INTO STRICT v_registro

    FROM public.remuneraciones

    WHERE id = v_remuneracion_id;


    IF v_registro.monto_desembolsado <> round(v_monto_base * 0.50, 2)

        OR v_registro.monto <> v_monto_base

        OR v_registro.estado_administrativo <> 'Aprobado'

    THEN

        RAISE EXCEPTION 'PRUEBA_FALLIDA_15';

    END IF;


    v_total_pruebas := v_total_pruebas + 1;

    RAISE NOTICE
        '15 CONFORME: Desembolso parcial compatible';


    -- =========================================
    -- PRUEBA 16
    -- IMPEDIR REDUCCION INFERIOR A LO PAGADO
    -- =========================================

    BEGIN

        UPDATE public.remuneraciones

        SET modalidad_calculo = 'personalizado',

            monto = round(v_monto_base * 0.25, 2),

            justificacion_ajuste =
                'Prueba de reduccion invalida'

        WHERE id = v_remuneracion_id;

        RAISE EXCEPTION 'PRUEBA_FALLIDA_16';

    EXCEPTION WHEN OTHERS THEN

        IF SQLERRM <> 'MONTO_INFERIOR_A_DESEMBOLSADO'
        THEN
            RAISE;
        END IF;

    END;


    v_total_pruebas := v_total_pruebas + 1;

    RAISE NOTICE
        '16 CONFORME: Dinero desembolsado protegido';


    -- =========================================
    -- PRUEBA 17
    -- CONSERVAR HISTORIAL DE AJUSTES
    -- =========================================

    SELECT COUNT(*)

    INTO v_total_historial

    FROM public.remuneraciones_historial

    WHERE remuneracion_id = v_remuneracion_id;


    IF v_total_historial <> 5 THEN

        RAISE EXCEPTION 'PRUEBA_FALLIDA_17';

    END IF;


    v_total_pruebas := v_total_pruebas + 1;

    RAISE NOTICE
        '17 CONFORME: Estados y pagos no duplican ajustes';


    -- =========================================
    -- PRUEBA 18
    -- PROTEGER TRABAJO REMUNERADO
    -- =========================================

    BEGIN

        UPDATE public.trabajos_realizados

        SET horas = horas + 1

        WHERE id = v_trabajo_id;

        RAISE EXCEPTION 'PRUEBA_FALLIDA_18';

    EXCEPTION WHEN OTHERS THEN

        IF SQLERRM <> 'TRABAJO_CON_REMUNERACION'
        THEN
            RAISE;
        END IF;

    END;


    v_total_pruebas := v_total_pruebas + 1;

    RAISE NOTICE
        '18 CONFORME: Trabajo remunerado protegido';


    -- =========================================
    -- PRUEBA 19
    -- IMPEDIR ELIMINAR REMUNERACION
    -- =========================================

    BEGIN

        DELETE FROM public.remuneraciones

        WHERE id = v_remuneracion_id;

        RAISE EXCEPTION 'PRUEBA_FALLIDA_19';

    EXCEPTION

        WHEN insufficient_privilege THEN
            NULL;

    END;


    v_total_pruebas := v_total_pruebas + 1;

    RAISE NOTICE
        '19 CONFORME: Remuneracion no eliminable';


    -- =========================================
    -- RESULTADO FINAL
    -- =========================================

    IF v_total_pruebas <> 19 THEN

        RAISE EXCEPTION 'TOTAL_PRUEBAS_INCORRECTO';

    END IF;


    RAISE NOTICE
        'RESULTADO FINAL: % DE 19 PRUEBAS CONFORMES',
        v_total_pruebas;

END;

$test$;

ROLLBACK;