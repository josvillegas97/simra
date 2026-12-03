BEGIN;

-- =============================================
-- MIGRACION 027
-- CANTIDADES PERSONALIZADAS EN ASIGNACIONES
-- =============================================

ALTER TABLE public.asignaciones

ADD COLUMN cantidad_personalizada integer

DEFAULT NULL;


-- =============================================
-- VALIDAR RANGO DE CANTIDADES
-- =============================================

ALTER TABLE public.asignaciones

ADD CONSTRAINT asignaciones_cantidad_personalizada_check

CHECK (

    cantidad_personalizada IS NULL

    OR (

        cantidad_personalizada >= 1

        AND cantidad_personalizada <= 99999999

    )

);


-- =============================================
-- DOCUMENTACION
-- =============================================

COMMENT ON COLUMN
public.asignaciones.cantidad_personalizada

IS 'Cantidad personalizada de materiales academicos
asignados. NULL indica utilizar la cantidad
referencial del tarifario asociado al semestre.
La cantidad representa el trabajo requerido,
no la cantidad efectivamente realizada.';


COMMIT;