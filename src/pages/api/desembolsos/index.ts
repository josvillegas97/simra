import { entornoSimraDisponible } from "../../../lib/entorno.server.ts";

import type { APIRoute } from "astro";

import {
  obtenerDetalleDesembolsos,
  obtenerDesembolsoPorOperacion,
  registrarDesembolso,
} from "../../../services/desembolsos.server";

import { validarRegistrarDesembolsoInput } from "../../../utils/desembolsos";

import { validarIdTrabajoRealizado } from "../../../utils/trabajos-realizados";

import type { RespuestaDesembolso } from "../../../types/desembolso";

export const prerender = false;

// =============================================
// RESPUESTA JSON
// =============================================

function responder(
  contenido: RespuestaDesembolso,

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
  DATOS_DESEMBOLSO_INVALIDOS: {
    status: 400,
    mensaje: "Los datos del desembolso no son válidos.",
  },

  IDENTIFICADOR_DESEMBOLSO_INVALIDO: {
    status: 400,
    mensaje: "El identificador de la operación no es válido.",
  },

  MONTO_DESEMBOLSO_INVALIDO: {
    status: 400,
    mensaje:
      "Ingrese un importe mayor que cero, con un máximo de dos decimales.",
  },

  FECHA_DESEMBOLSO_INVALIDA: {
    status: 400,
    mensaje: "Ingrese una fecha válida que no sea posterior a la fecha actual.",
  },

  TEXTO_REMUNERACION_INVALIDO: {
    status: 400,
    mensaje: "La referencia u observación no es válida.",
  },

  REMUNERACION_NO_ENCONTRADA: {
    status: 404,
    mensaje: "No se encontró la remuneración seleccionada.",
  },

  DESEMBOLSO_SUPERA_SALDO_PENDIENTE: {
    status: 409,
    mensaje: "El desembolso supera el saldo pendiente de pago.",
  },

  REMUNERACION_SIN_SALDO_PENDIENTE: {
    status: 409,
    mensaje: "La remuneración no tiene saldo pendiente.",
  },

  VERSION_REMUNERACION_DESACTUALIZADA: {
    status: 409,
    mensaje:
      "La remuneración fue modificada. Actualice la información antes de continuar.",
  },

  OPERACION_DESEMBOLSO_INCOMPATIBLE: {
    status: 409,
    mensaje:
      "El identificador de operación ya está asociado a otro desembolso.",
  },

  DETALLE_DESEMBOLSOS_DESACTUALIZADO: {
    status: 409,
    mensaje:
      "La información económica cambió durante la consulta. Vuelva a consultar el detalle.",
  },

  HISTORIAL_DESEMBOLSOS_INCONSISTENTE: {
    status: 500,
    mensaje:
      "El historial de desembolsos no coincide con el importe registrado. No realice nuevos pagos hasta verificar la información.",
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

  console.error("[API Desembolsos]", error);

  return responder(
    {
      ok: false,

      mensaje:
        "No se pudo completar la operación. Verifique el historial antes de intentar registrar otro pago.",
    },

    500,
  );
}

// =============================================
// GET: CONSULTAR PAGOS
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

  const remuneracionId = url.searchParams.get("remuneracion_id");

  const operacionId = url.searchParams.get("operacion_id");

  // Permitir una sola modalidad de consulta.

  if ((!remuneracionId && !operacionId) || (remuneracionId && operacionId)) {
    return responder(
      {
        ok: false,

        mensaje: "Seleccione un identificador de consulta válido.",
      },

      400,
    );
  }

  let id: string;

  try {
    id = validarIdTrabajoRealizado(operacionId ?? remuneracionId);
  } catch {
    return responder(
      {
        ok: false,

        mensaje: "El identificador enviado no es válido.",
      },

      400,
    );
  }

  try {
    // Consultar una operacion especifica.

    if (operacionId) {
      const desembolso = await obtenerDesembolsoPorOperacion(id);

      if (!desembolso) {
        return responder(
          {
            ok: false,

            mensaje:
              "No se encontró un desembolso con ese identificador de operación.",
          },

          404,
        );
      }

      return responder({
        ok: true,

        mensaje: "Desembolso encontrado.",

        desembolso,
      });
    }

    // Consultar detalle e historial.

    const detalle = await obtenerDetalleDesembolsos(id);

    if (!detalle) {
      return responder(
        {
          ok: false,

          mensaje: "No se encontró la remuneración.",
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
// POST: REGISTRAR DESEMBOLSO
// =============================================

export const POST: APIRoute = async ({
  request,

  url,
}) => {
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

  // VALIDAR ENTRADA

  let entrada;

  try {
    entrada = validarRegistrarDesembolsoInput(contenido);
  } catch (error) {
    const codigo = error instanceof Error ? error.message : "";

    return responder(
      {
        ok: false,

        mensaje:
          ERRORES[codigo]?.mensaje ??
          "Los datos del desembolso no son válidos.",
      },

      400,
    );
  }

  // REGISTRAR MEDIANTE RPC

  try {
    const desembolso = await registrarDesembolso(entrada);

    return responder({
      ok: true,

      mensaje: "Desembolso confirmado correctamente.",

      desembolso,
    });
  } catch (error) {
    return responderError(error);
  }
};
