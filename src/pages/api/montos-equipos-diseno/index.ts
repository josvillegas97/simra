import { entornoSimraDisponible } from "../../../lib/entorno.server.ts";

import type { APIRoute } from "astro";

import type { RespuestaMontoEquipoDiseno } from "../../../types/monto-equipo-diseno";

import {
  listarEquiposDisenoSemestrales,
  obtenerDetalleMontoEquipoDiseno,
  crearMontoEquipoDiseno,
  actualizarMontoEquipoDiseno,
} from "../../../services/montos-equipos-diseno.server";

import {
  validarCrearMontoEquipoDisenoInput,
  validarActualizarMontoEquipoDisenoInput,
} from "../../../utils/montos-equipos-diseno";

import { validarIdTrabajoRealizado } from "../../../utils/trabajos-realizados";

export const prerender = false;

// =============================================
// RESPUESTA JSON
// =============================================

function responder(
  contenido: RespuestaMontoEquipoDiseno,
  status = 200,
): Response {
  return new Response(JSON.stringify(contenido), {
    status,

    headers: {
      "Content-Type": "application/json; charset=utf-8",

      "Cache-Control": "no-store",
    },
  });
}

// =============================================
// MENSAJES DE ERROR
// =============================================

const ERRORES: Record<string, [number, string]> = {
  DATOS_MONTO_EQUIPO_DISENO_INVALIDOS: [
    400,
    "Los datos ingresados no son válidos.",
  ],

  CONCEPTO_EQUIPO_DISENO_INVALIDO: [
    400,
    "Seleccione un concepto económico válido.",
  ],

  MONTO_EQUIPO_DISENO_INVALIDO: [
    400,
    "Ingrese un importe válido con un máximo de dos decimales.",
  ],

  JUSTIFICACION_MONTO_EQUIPO_REQUERIDA: [
    400,
    "Ingrese una observación o justificación de hasta 2000 caracteres.",
  ],

  SEMESTRE_NO_ENCONTRADO: [404, "No se encontró el semestre seleccionado."],

  MONTO_EQUIPO_DISENO_NO_ENCONTRADO: [
    404,
    "No se encontró el registro económico.",
  ],

  MONTO_EQUIPO_DISENO_YA_REGISTRADO: [
    409,
    "El concepto ya tiene un monto registrado para este semestre.",
  ],

  VERSION_MONTO_EQUIPO_DESACTUALIZADA: [
    409,
    "El importe fue modificado. Consulte nuevamente la información.",
  ],

  MONTO_EQUIPO_DISENO_SIN_CAMBIOS: [
    400,
    "El nuevo importe debe ser diferente del importe vigente.",
  ],

  DETALLE_MONTO_EQUIPO_DESACTUALIZADO: [
    409,
    "El registro cambió durante la consulta. Intente nuevamente.",
  ],

  HISTORIAL_MONTO_EQUIPO_INCONSISTENTE: [
    500,
    "El historial económico no coincide con el importe vigente.",
  ],

  MONTO_EQUIPO_DISENO_DUPLICADO: [
    500,
    "Se encontraron registros económicos duplicados.",
  ],

  MONTO_EQUIPO_DISENO_SEMESTRE_INCONSISTENTE: [
    500,
    "Existe un registro asociado a un semestre no disponible.",
  ],

  REGISTRO_MONTO_EQUIPO_NO_CONFIRMADO: [
    500,
    "No se pudo confirmar el registro. Consulte nuevamente la información.",
  ],
};

// =============================================
// PROCESAR ERRORES
// =============================================

function responderError(error: unknown, validacion = false): Response {
  const codigo = error instanceof Error ? error.message : String(error);

  const conocido = Object.hasOwn(ERRORES, codigo) ? ERRORES[codigo] : undefined;

  if (conocido) {
    return responder(
      {
        ok: false,

        mensaje: conocido[1],

        codigo,
      },
      conocido[0],
    );
  }

  if (validacion) {
    return responder(
      {
        ok: false,

        mensaje: "Los datos o identificadores ingresados no son válidos.",
      },
      400,
    );
  }

  console.error("[API Montos equipos diseño]", error);

  return responder(
    {
      ok: false,

      mensaje:
        "No se pudo confirmar la operación. Consulte nuevamente la información.",
    },
    500,
  );
}

// =============================================
// GET: CONSULTAR INFORMACION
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

  const accion = url.searchParams.get("accion") ?? "listar";

  if (accion !== "listar" && accion !== "detalle") {
    return responder(
      {
        ok: false,
        mensaje: "Consulta no válida.",
      },
      400,
    );
  }

  let id = "";

  if (accion === "detalle") {
    try {
      id = validarIdTrabajoRealizado(url.searchParams.get("id"));
    } catch (error) {
      return responderError(error, true);
    }
  }

  try {
    if (accion === "listar") {
      const semestres = await listarEquiposDisenoSemestrales();

      return responder({
        ok: true,

        mensaje: "Configuraciones económicas obtenidas.",

        semestres,
      });
    }

    const detalle = await obtenerDetalleMontoEquipoDiseno(id);

    if (!detalle) {
      return responder(
        {
          ok: false,

          mensaje: "No se encontró el registro económico.",

          codigo: "MONTO_EQUIPO_DISENO_NO_ENCONTRADO",
        },
        404,
      );
    }

    return responder({
      ok: true,

      mensaje: "Detalle económico obtenido.",

      detalle,
    });
  } catch (error) {
    return responderError(error);
  }
};

// =============================================
// POST: OPERACIONES ECONOMICAS
// =============================================

export const POST: APIRoute = async ({ request, url }) => {
  if (!entornoSimraDisponible) {
    return responder(
      {
        ok: false,
        mensaje: "Acceso no disponible.",
      },
      403,
    );
  }

  // Validar origen de la solicitud.

  if (request.headers.get("origin") !== url.origin) {
    return responder(
      {
        ok: false,
        mensaje: "Origen no autorizado.",
      },
      403,
    );
  }

  // Validar formato JSON.

  const contentType = request.headers
    .get("content-type")
    ?.split(";")[0]
    .trim()
    .toLowerCase();

  if (contentType !== "application/json") {
    return responder(
      {
        ok: false,
        mensaje: "Formato no compatible.",
      },
      415,
    );
  }

  let contenido: unknown;

  try {
    contenido = await request.json();
  } catch {
    return responder(
      {
        ok: false,
        mensaje: "Solicitud JSON inválida.",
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
        mensaje: "Datos de solicitud inválidos.",
      },
      400,
    );
  }

  const datos = contenido as Record<string, unknown>;

  const accion = datos.accion;

  let operacion: () => Promise<RespuestaMontoEquipoDiseno>;

  // Validar antes de ejecutar.

  try {
    switch (accion) {
      case "crear": {
        const entrada = validarCrearMontoEquipoDisenoInput(datos);

        operacion = async () => ({
          ok: true,

          mensaje: "Monto asignado registrado correctamente.",

          monto: await crearMontoEquipoDiseno(entrada),
        });

        break;
      }

      case "actualizar": {
        const entrada = validarActualizarMontoEquipoDisenoInput(datos);

        operacion = async () => ({
          ok: true,

          mensaje: "Monto asignado actualizado correctamente.",

          monto: await actualizarMontoEquipoDiseno(entrada),
        });

        break;
      }

      default:
        return responder(
          {
            ok: false,
            mensaje: "Operación no válida.",
          },
          400,
        );
    }
  } catch (error) {
    return responderError(error, true);
  }

  // Ejecutar operacion autorizada.

  try {
    const resultado = await operacion();

    return responder(resultado, accion === "crear" ? 201 : 200);
  } catch (error) {
    return responderError(error);
  }
};
