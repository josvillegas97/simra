import { entornoSimraDisponible } from "../../../lib/entorno.server.ts";

import type { APIRoute } from "astro";

import {
  obtenerDetallePresupuesto,
  crearPresupuesto,
  actualizarPresupuesto,
} from "../../../services/presupuestos.server";

import {
  validarCrearPresupuestoInput,
  validarActualizarPresupuestoInput,
} from "../../../utils/presupuestos";

import { validarIdTrabajoRealizado } from "../../../utils/trabajos-realizados";

import type { RespuestaPresupuesto } from "../../../types/presupuesto";

export const prerender = false;

// =============================================
// RESPUESTA JSON
// =============================================

function responder(
  contenido: RespuestaPresupuesto,

  status = 200,
): Response {
  return new Response(
    JSON.stringify(contenido),

    {
      status,

      headers: {
        "Content-Type": "application/json; charset=utf-8",

        "Cache-Control": "no-store",
      },
    },
  );
}

// =============================================
// MENSAJES DE ERROR
// =============================================

const ERRORES: Record<
  string,
  {
    status: number;
    mensaje: string;
  }
> = {
  DATOS_PRESUPUESTO_INVALIDOS: {
    status: 400,

    mensaje: "Los datos del presupuesto no son válidos.",
  },

  MONTO_PRESUPUESTO_INVALIDO: {
    status: 400,

    mensaje:
      "Ingrese un importe válido, no negativo y con un máximo de dos decimales.",
  },

  OBSERVACION_PRESUPUESTO_INVALIDA: {
    status: 400,

    mensaje: "La observación ingresada no es válida.",
  },

  JUSTIFICACION_PRESUPUESTO_REQUERIDA: {
    status: 400,

    mensaje: "Debe justificar la modificación del presupuesto asignado.",
  },

  SEMESTRE_NO_ENCONTRADO: {
    status: 404,

    mensaje: "No se encontró el semestre seleccionado.",
  },

  PRESUPUESTO_NO_ENCONTRADO: {
    status: 404,

    mensaje: "No se encontró el presupuesto seleccionado.",
  },

  PRESUPUESTO_SEMESTRE_EXISTENTE: {
    status: 409,

    mensaje: "El semestre ya tiene un presupuesto registrado.",
  },

  VERSION_PRESUPUESTO_DESACTUALIZADA: {
    status: 409,

    mensaje:
      "El presupuesto fue modificado. Consulte nuevamente la información.",
  },

  DETALLE_PRESUPUESTO_DESACTUALIZADO: {
    status: 409,

    mensaje:
      "La información presupuestaria cambió durante la consulta. Intente nuevamente.",
  },

  HISTORIAL_PRESUPUESTO_INCONSISTENTE: {
    status: 500,

    mensaje:
      "El historial no coincide con el presupuesto vigente. Verifique la información.",
  },
};

// =============================================
// PROCESAR ERRORES
// =============================================

function responderError(error: unknown): Response {
  const codigo = error instanceof Error ? error.message : String(error);

  const conocido = ERRORES[codigo];

  if (conocido) {
    return responder(
      {
        ok: false,

        mensaje: conocido.mensaje,
      },

      conocido.status,
    );
  }

  console.error("[API Presupuestos]", error);

  return responder(
    {
      ok: false,

      mensaje:
        "No se pudo completar la operación presupuestaria. Consulte nuevamente la información antes de reintentar.",
    },

    500,
  );
}

// =============================================
// GET: CONSULTAR DETALLE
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

  let semestreId: string;

  try {
    semestreId = validarIdTrabajoRealizado(url.searchParams.get("semestre_id"));
  } catch {
    return responder(
      {
        ok: false,

        mensaje: "El identificador del semestre no es válido.",
      },

      400,
    );
  }

  try {
    const detalle = await obtenerDetallePresupuesto(semestreId);

    if (!detalle) {
      return responder(
        {
          ok: false,

          mensaje: "No se encontró el semestre seleccionado.",
        },

        404,
      );
    }

    return responder({
      ok: true,

      mensaje: "Información presupuestaria obtenida correctamente.",

      detalle,
    });
  } catch (error) {
    return responderError(error);
  }
};

// =============================================
// POST: CREAR O ACTUALIZAR PRESUPUESTO
// =============================================

export const POST: APIRoute = async ({
  request,

  url,
}) => {
  // SEGURIDAD DE ACCESO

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

  if (request.headers.get("origin") !== url.origin) {
    return responder(
      {
        ok: false,

        mensaje: "Origen de solicitud no autorizado.",
      },

      403,
    );
  }

  // VALIDAR FORMATO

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

  // LEER SOLICITUD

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

        mensaje: "Los datos del presupuesto no son válidos.",
      },

      400,
    );
  }

  const datos = contenido as Record<string, unknown>;

  const accion = datos.accion;

  if (accion !== "crear" && accion !== "actualizar") {
    return responder(
      {
        ok: false,

        mensaje: "La operación solicitada no es válida.",
      },

      400,
    );
  }

  // VALIDAR DATOS SEGUN LA OPERACION

  let entrada;

  try {
    entrada =
      accion === "crear"
        ? validarCrearPresupuestoInput(datos)
        : validarActualizarPresupuestoInput(datos);
  } catch (error) {
    const codigo = error instanceof Error ? error.message : "";

    return responder(
      {
        ok: false,

        mensaje:
          ERRORES[codigo]?.mensaje ??
          "Los datos del presupuesto no son válidos.",
      },

      400,
    );
  }

  // EJECUTAR OPERACION TRANSACCIONAL

  try {
    if ("semestre_id" in entrada) {
      const presupuesto = await crearPresupuesto(entrada);

      return responder(
        {
          ok: true,

          mensaje: "Presupuesto registrado correctamente.",

          presupuesto,
        },

        201,
      );
    }

    const presupuesto = await actualizarPresupuesto(entrada);

    return responder({
      ok: true,

      mensaje: "Presupuesto actualizado correctamente.",

      presupuesto,
    });
  } catch (error) {
    return responderError(error);
  }
};
