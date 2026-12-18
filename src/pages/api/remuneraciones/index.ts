import { entornoSimraDisponible } from "../../../lib/entorno.server.ts";

import type { APIRoute } from "astro";

import {
  obtenerDetalleRemuneracion,
  crearRemuneracion,
  actualizarRemuneracion,
  actualizarEstadoRemuneracion,
} from "../../../services/remuneraciones.server";

import {
  validarCrearRemuneracionInput,
  validarActualizarRemuneracionInput,
  validarActualizarEstadoRemuneracionInput,
} from "../../../utils/remuneraciones";

import { validarIdTrabajoRealizado } from "../../../utils/trabajos-realizados";

import type { RespuestaRemuneracion } from "../../../types/remuneracion";

export const prerender = false;

// =============================================
// RESPUESTA JSON
// =============================================

function responder(contenido: RespuestaRemuneracion, status = 200): Response {
  return new Response(JSON.stringify(contenido), {
    status,

    headers: {
      "Content-Type": "application/json; charset=utf-8",

      "Cache-Control": "no-store",
    },
  });
}

// =============================================
// MANEJO DE ERRORES
// =============================================

const ERRORES: Record<
  string,
  {
    status: number;
    mensaje: string;
  }
> = {
  MODALIDAD_REMUNERACION_INVALIDA: {
    status: 400,
    mensaje: "Seleccione una modalidad de cálculo válida.",
  },

  ESTADO_ADMINISTRATIVO_INVALIDO: {
    status: 400,
    mensaje: "El estado administrativo no es válido.",
  },

  PORCENTAJE_DESCUENTO_INVALIDO: {
    status: 400,
    mensaje:
      "El descuento debe ser mayor que cero y no superar el 100 %, con un máximo de dos decimales.",
  },

  MONTO_REMUNERACION_INVALIDO: {
    status: 400,
    mensaje:
      "El importe reconocido no es válido o supera el monto base permitido.",
  },

  MONTO_BASE_INVALIDO: {
    status: 400,
    mensaje: "El importe base de la remuneración no es válido.",
  },

  JUSTIFICACION_AJUSTE_REQUERIDA: {
    status: 400,
    mensaje: "Debe ingresar una justificación para el descuento aplicado.",
  },

  DATOS_REMUNERACION_INVALIDOS: {
    status: 400,
    mensaje: "Los datos de la remuneración no son válidos.",
  },

  TEXTO_REMUNERACION_INVALIDO: {
    status: 400,
    mensaje: "La observación o justificación no es válida.",
  },

  MONTO_INFERIOR_A_DESEMBOLSADO: {
    status: 409,
    mensaje:
      "La remuneración final no puede ser inferior al importe ya desembolsado.",
  },

  REMUNERACION_YA_REGISTRADA: {
    status: 409,
    mensaje: "Este trabajo ya tiene una remuneración registrada.",
  },

  VERSION_TRABAJO_DESACTUALIZADA: {
    status: 409,
    mensaje:
      "El trabajo realizado fue modificado. Actualice la información antes de continuar.",
  },

  VERSION_REMUNERACION_DESACTUALIZADA: {
    status: 409,
    mensaje:
      "La remuneración fue modificada. Actualice la información antes de continuar.",
  },

  TRABAJO_NO_ENCONTRADO: {
    status: 404,
    mensaje: "No se encontró el trabajo realizado.",
  },

  REMUNERACION_NO_ENCONTRADA: {
    status: 404,
    mensaje: "No se encontró la remuneración.",
  },

  ASIGNACION_TRABAJO_NO_ENCONTRADA: {
    status: 404,
    mensaje: "No se encontró la asignación del trabajo.",
  },
};

function responderError(error: unknown): Response {
  const mensajeOriginal =
    error instanceof Error ? error.message : String(error);

  const errorConocido = ERRORES[mensajeOriginal];

  if (errorConocido) {
    return responder(
      {
        ok: false,
        mensaje: errorConocido.mensaje,
      },
      errorConocido.status,
    );
  }

  console.error("[API Remuneraciones]", error);

  return responder(
    {
      ok: false,
      mensaje:
        "No se pudo completar la operación. Actualice la información y vuelva a intentarlo.",
    },
    500,
  );
}

// =============================================
// GET: CONSULTAR DETALLE DE REMUNERACION
// =============================================

export const GET: APIRoute = async ({ url }) => {
  if (!entornoSimraDisponible) {
    return responder(
      {
        ok: false,
        mensaje: "Acceso no disponible.",
      },
      403,
    );
  }

  const trabajoId = url.searchParams.get("trabajo_id");

  let id: string;

  try {
    id = validarIdTrabajoRealizado(trabajoId);
  } catch {
    return responder(
      {
        ok: false,
        mensaje: "El identificador del trabajo no es válido.",
      },
      400,
    );
  }

  try {
    const detalle = await obtenerDetalleRemuneracion(id);

    if (!detalle) {
      return responder(
        {
          ok: false,
          mensaje: "No se encontró el trabajo realizado.",
        },
        404,
      );
    }

    return responder({
      ok: true,
      mensaje: "Información obtenida correctamente.",
      detalle,
    });
  } catch (error) {
    return responderError(error);
  }
};

// =============================================
// POST: OPERACIONES DE REMUNERACIONES
// =============================================

export const POST: APIRoute = async ({ request, url }) => {
  // PROTEGER ACCESO

  if (!entornoSimraDisponible) {
    return responder(
      {
        ok: false,
        mensaje: "Acceso no disponible.",
      },
      403,
    );
  }

  // VALIDAR ORIGEN

  const origen = request.headers.get("origin");

  if (origen !== url.origin) {
    return responder(
      {
        ok: false,
        mensaje: "Origen de solicitud no autorizado.",
      },
      403,
    );
  }

  // VALIDAR CONTENT TYPE

  const contentType = request.headers
    .get("content-type")
    ?.split(";")[0]
    .trim()
    .toLowerCase();

  if (contentType !== "application/json") {
    return responder(
      {
        ok: false,
        mensaje: "Formato de solicitud no compatible.",
      },
      415,
    );
  }

  // OBTENER DATOS

  let contenido: unknown;

  try {
    contenido = await request.json();
  } catch {
    return responder(
      {
        ok: false,
        mensaje: "La solicitud JSON no es válida.",
      },
      400,
    );
  }

  if (
    typeof contenido !== "object" ||
    contenido === null ||
    Array.isArray(contenido)
  ) {
    return responder(
      {
        ok: false,
        mensaje: "Los datos enviados no son válidos.",
      },
      400,
    );
  }

  const datos = contenido as Record<string, unknown>;

  // VALIDAR Y EJECUTAR OPERACIONES

  try {
    switch (datos.accion) {
      // REGISTRAR REMUNERACION

      case "crear": {
        let entrada;

        try {
          entrada = validarCrearRemuneracionInput(datos);
        } catch (error) {
          return responder(
            {
              ok: false,
              mensaje:
                ERRORES[error instanceof Error ? error.message : ""]?.mensaje ??
                "Los datos de registro no son válidos.",
            },
            400,
          );
        }

        const remuneracion = await crearRemuneracion(entrada);

        return responder(
          {
            ok: true,
            mensaje: "Remuneración registrada correctamente.",
            remuneracion,
          },
          201,
        );
      }

      // ACTUALIZAR AJUSTE ECONOMICO

      case "actualizar": {
        let entrada;

        try {
          entrada = validarActualizarRemuneracionInput(datos);
        } catch (error) {
          return responder(
            {
              ok: false,
              mensaje:
                ERRORES[error instanceof Error ? error.message : ""]?.mensaje ??
                "Los datos de actualización no son válidos.",
            },
            400,
          );
        }

        const remuneracion = await actualizarRemuneracion(entrada);

        return responder({
          ok: true,
          mensaje: "Remuneración actualizada correctamente.",
          remuneracion,
        });
      }

      // ACTUALIZAR ESTADO ADMINISTRATIVO

      case "actualizar_estado": {
        let entrada;

        try {
          entrada = validarActualizarEstadoRemuneracionInput(datos);
        } catch (error) {
          return responder(
            {
              ok: false,
              mensaje:
                ERRORES[error instanceof Error ? error.message : ""]?.mensaje ??
                "Los datos del estado administrativo no son válidos.",
            },
            400,
          );
        }

        const remuneracion = await actualizarEstadoRemuneracion(entrada);

        return responder({
          ok: true,
          mensaje: "Estado administrativo actualizado correctamente.",
          remuneracion,
        });
      }

      // ACCION NO RECONOCIDA

      default:
        return responder(
          {
            ok: false,
            mensaje: "Operación no reconocida.",
          },
          400,
        );
    }
  } catch (error) {
    return responderError(error);
  }
};
