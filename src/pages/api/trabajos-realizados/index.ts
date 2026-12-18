import { entornoSimraDisponible } from "../../../lib/entorno.server.ts";

import type { APIRoute } from "astro";

import {
  obtenerDetalleTrabajoAsignacion,
  crearTrabajoRealizado,
  actualizarTrabajoRealizado,
  eliminarTrabajoRealizado,
} from "../../../services/trabajos-realizados.server";

import {
  validarIdTrabajoRealizado,
  validarCrearTrabajoRealizado,
  validarActualizarTrabajoRealizado,
  validarEliminarTrabajoRealizado,
} from "../../../utils/trabajos-realizados";

import type { RespuestaTrabajoRealizado } from "../../../types/trabajo-realizado";

export const prerender = false;

// =============================================
// RESPUESTAS JSON
// =============================================

function responderJSON(
  datos: RespuestaTrabajoRealizado,
  status = 200,
): Response {
  return new Response(JSON.stringify(datos), {
    status,

    headers: {
      "Content-Type": "application/json; charset=utf-8",

      "Cache-Control": "no-store",
    },
  });
}

function responderError(mensaje: string, status = 400): Response {
  return responderJSON(
    {
      ok: false,
      mensaje,
    },
    status,
  );
}

// =============================================
// NORMALIZAR ERRORES
// =============================================

function obtenerDetalleError(error: unknown): {
  message: string;
  code?: string;
} {
  if (typeof error === "object" && error !== null) {
    const detalle = error as Record<string, unknown>;

    return {
      message:
        typeof detalle.message === "string"
          ? detalle.message
          : "Error desconocido",

      code: typeof detalle.code === "string" ? detalle.code : undefined,
    };
  }

  return {
    message: "Error desconocido",
  };
}

// =============================================
// ADMINISTRAR ERRORES DEL SERVICIO
// =============================================

function manejarErrorTrabajo(error: unknown): Response {
  const detalle = obtenerDetalleError(error);

  switch (detalle.message) {
    case "TRABAJO_NO_ENCONTRADO":
      return responderError("El trabajo realizado no existe.", 404);

    case "ASIGNACION_SIN_VALORIZACION":
      return responderError(
        "La asignación no dispone de una valorización económica válida.",
        409,
      );

    case "ASIGNACION_COMPONENTE_INCOMPATIBLES":

    case "Asignacion y componente incompatibles":
      return responderError(
        "La asignación y el componente económico no son compatibles.",
        409,
      );

    case "COMPONENTE_NO_ENCONTRADO":
      return responderError(
        "El componente económico ya no está disponible.",
        409,
      );

    case "TRABAJO_CON_REMUNERACION":
      return responderError(
        "El trabajo tiene una remuneración vinculada y no puede modificarse ni eliminarse.",
        409,
      );

    case "IDENTIDAD_TRABAJO_NO_MODIFICABLE":

    case "COMPONENTE_TRABAJO_NO_MODIFICABLE":
      return responderError(
        "No se permite modificar la identidad del trabajo realizado.",
        409,
      );

    case "TRABAJO_MODIFICADO_CONCURRENTEMENTE":
      return responderError(
        "El registro ha cambiado. Actualice la información antes de continuar.",
        409,
      );

    case "CANTIDAD_REALIZADA_SUPERA_REQUERIDA":
      return responderError(
        "La cantidad acumulada supera la cantidad requerida.",
        409,
      );

    case "CANTIDAD_TRABAJO_INVALIDA":
      return responderError(
        "La cantidad realizada debe ser un número entero positivo.",
        400,
      );

    case "HORAS_TRABAJO_INVALIDAS":
      return responderError("Las horas registradas no son válidas.", 400);
  }

  // Validacion anticipada del servicio.

  if (
    detalle.message.startsWith(
      "La cantidad realizada supera la cantidad disponible",
    )
  ) {
    return responderError(detalle.message, 409);
  }

  // Restricciones de integridad referencial.

  if (detalle.code === "23503") {
    return responderError(
      "La operación no puede realizarse porque existen registros relacionados o alguna relación ya no está disponible.",
      409,
    );
  }

  // Restricciones CHECK y rangos numericos.

  if (
    detalle.code === "23514" ||
    detalle.code === "22003" ||
    detalle.code === "23502"
  ) {
    return responderError(
      "Los datos ingresados no cumplen las restricciones establecidas.",
      400,
    );
  }

  // Conflictos de registros.

  if (detalle.code === "23505") {
    return responderError(
      "La operación genera un conflicto con un registro existente.",
      409,
    );
  }

  // Conflictos transaccionales.

  if (detalle.code === "40001" || detalle.code === "40P01") {
    return responderError(
      "Se produjo un conflicto entre operaciones. Actualice la información e inténtelo nuevamente.",
      409,
    );
  }

  // Registrar errores inesperados
  // exclusivamente en el servidor.

  console.error("Error en API de trabajos realizados:", {
    codigo: detalle.code,
    mensaje: detalle.message,
  });

  return responderError("No se pudo completar la operación.", 500);
}

// =============================================
// GET: CONSULTAR DETALLE DE UNA ASIGNACION
// =============================================

export const GET: APIRoute = async ({ url }) => {
  // Restringir acceso al entorno de desarrollo.

  if (!entornoSimraDisponible) {
    return responderError("Acceso no disponible.", 403);
  }

  let asignacionId: string;

  try {
    asignacionId = validarIdTrabajoRealizado(
      url.searchParams.get("asignacion_id"),
      "Asignación",
    );
  } catch (error) {
    return responderError(obtenerDetalleError(error).message, 400);
  }

  try {
    const detalle = await obtenerDetalleTrabajoAsignacion(asignacionId);

    if (!detalle) {
      return responderError("No se encontró una asignación valorizada.", 404);
    }

    return responderJSON({
      ok: true,

      mensaje: "Detalle obtenido correctamente.",

      detalle,
    });
  } catch (error) {
    return manejarErrorTrabajo(error);
  }
};

// =============================================
// POST: OPERACIONES DE ESCRITURA
// =============================================

export const POST: APIRoute = async ({ request, url }) => {
  // 1. Restringir acceso al entorno de desarrollo.

  if (!entornoSimraDisponible) {
    return responderError("Acceso no disponible.", 403);
  }

  // 2. Validar origen de la solicitud.

  const origen = request.headers.get("origin");

  if (!origen || origen !== url.origin) {
    return responderError("Origen de solicitud no autorizado.", 403);
  }

  // 3. Validar formato de contenido.

  const tipoContenido = request.headers
    .get("content-type")
    ?.split(";")[0]
    .trim()
    .toLowerCase();

  if (tipoContenido !== "application/json") {
    return responderError("El contenido debe enviarse en formato JSON.", 415);
  }

  // 4. Interpretar datos recibidos.

  let entrada: Record<string, unknown>;

  try {
    const datos: unknown = await request.json();

    if (datos === null || typeof datos !== "object" || Array.isArray(datos)) {
      return responderError("Los datos recibidos no son válidos.", 400);
    }

    entrada = datos as Record<string, unknown>;
  } catch {
    return responderError("No se pudo interpretar la solicitud.", 400);
  }

  // 5. Identificar operacion solicitada.

  const accion = entrada.accion;

  if (accion !== "crear" && accion !== "actualizar" && accion !== "eliminar") {
    return responderError("La operación solicitada no es válida.", 400);
  }

  // =========================================
  // CREAR TRABAJO REALIZADO
  // =========================================

  if (accion === "crear") {
    let datos;

    try {
      datos = validarCrearTrabajoRealizado(entrada);
    } catch (error) {
      return responderError(obtenerDetalleError(error).message, 400);
    }

    try {
      const trabajo = await crearTrabajoRealizado(datos);

      return responderJSON(
        {
          ok: true,

          mensaje: "Trabajo registrado correctamente.",

          trabajo,
        },
        201,
      );
    } catch (error) {
      return manejarErrorTrabajo(error);
    }
  }

  // =========================================
  // ACTUALIZAR TRABAJO REALIZADO
  // =========================================

  if (accion === "actualizar") {
    let datos;

    try {
      datos = validarActualizarTrabajoRealizado(entrada);
    } catch (error) {
      return responderError(obtenerDetalleError(error).message, 400);
    }

    try {
      const trabajo = await actualizarTrabajoRealizado(datos);

      return responderJSON({
        ok: true,

        mensaje: "Trabajo actualizado correctamente.",

        trabajo,
      });
    } catch (error) {
      return manejarErrorTrabajo(error);
    }
  }

  // =========================================
  // ELIMINAR TRABAJO REALIZADO
  // =========================================

  let datos;

  try {
    datos = validarEliminarTrabajoRealizado(entrada);
  } catch (error) {
    return responderError(obtenerDetalleError(error).message, 400);
  }

  try {
    await eliminarTrabajoRealizado(datos);

    return responderJSON({
      ok: true,

      mensaje: "Trabajo eliminado correctamente.",
    });
  } catch (error) {
    return manejarErrorTrabajo(error);
  }
};
