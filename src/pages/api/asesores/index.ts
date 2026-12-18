import { entornoSimraDisponible } from "../../../lib/entorno.server.ts";

import type { APIRoute } from "astro";

import {
  listarCatalogosAsesores,
  listarServiciosAsesores,
  obtenerAsesorPorId,
  obtenerDetalleServicioAsesor,
  obtenerDesembolsoAsesorPorOperacion,
  crearAsesor,
  actualizarAsesor,
  crearServiciosAsesorMasivo,
  actualizarServicioAsesor,
  registrarDesembolsoAsesor,
  obtenerOperacionServiciosAsesor,
  obtenerDesembolsoAsesorAgrupado,
  registrarDesembolsoAsesorAgrupado,
  cancelarOperacionAsesor,
} from "../../../services/asesores.server";

import {
  validarCrearAsesorInput,
  validarActualizarAsesorInput,
  validarCrearServiciosAsesorMasivoInput,
  validarActualizarServicioAsesorInput,
  validarRegistrarDesembolsoAsesorInput,
  validarRegistrarDesembolsoAsesorAgrupadoInput,
} from "../../../utils/asesores";

import { validarIdTrabajoRealizado } from "../../../utils/trabajos-realizados";

import type { RespuestaAsesor } from "../../../types/asesor";

export const prerender = false;

// =============================================
// RESPUESTA JSON
// =============================================

function responder(
  contenido: RespuestaAsesor | Record<string, unknown>,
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

const ERRORES: Record<string, [number, string]> = {
  OPERACION_ASESOR_CANCELADA: [
    409,
    "La operación fue cancelada definitivamente y no puede volver a ejecutarse.",
  ],

  RESOLUCION_OPERACION_ASESOR_INVALIDA: [
    500,
    "No se pudo confirmar la resolución de la operación.",
  ],

  DATOS_ASESOR_INVALIDOS: [400, "Los datos ingresados no son válidos."],

  TIPO_ASESOR_INVALIDO: [400, "Seleccione un tipo de asesor válido."],

  DOCENTE_ASESOR_REQUERIDO: [400, "Seleccione un docente registrado."],

  DOCENTE_NO_ENCONTRADO: [404, "No se encontró el docente seleccionado."],

  DOCENTE_YA_REGISTRADO_COMO_ASESOR: [
    409,
    "El docente ya está registrado como asesor.",
  ],

  NOMBRE_ASESOR_REQUERIDO: [400, "Ingrese los nombres y apellidos del asesor."],

  RAZON_SOCIAL_REQUERIDA: [400, "Ingrese la razón social de la empresa."],

  TEXTO_ASESOR_INVALIDO: [400, "Uno de los campos de texto no es válido."],

  ESTADO_ASESOR_INVALIDO: [400, "El estado del asesor no es válido."],

  ASESOR_NO_ENCONTRADO: [404, "No se encontró el asesor seleccionado."],

  ASESOR_NO_DISPONIBLE: [409, "El asesor no existe o se encuentra inactivo."],

  VERSION_ASESOR_DESACTUALIZADA: [
    409,
    "El asesor fue modificado. Consulte nuevamente sus datos.",
  ],

  SEMESTRE_NO_ENCONTRADO: [404, "No se encontró el semestre seleccionado."],

  ESCUELA_NO_ENCONTRADA: [404, "No se encontró la escuela profesional."],

  MODALIDAD_ASESORIA_INVALIDA: [400, "Seleccione la modalidad Curso o Sesión."],

  CANTIDAD_ASESORIA_INVALIDA: [
    400,
    "Ingrese una cantidad entera mayor que cero.",
  ],

  TARIFA_ASESORIA_INVALIDA: [
    400,
    "Ingrese una tarifa válida con un máximo de dos decimales.",
  ],

  TOTAL_ASESORIA_INVALIDO: [
    400,
    "El importe total de la asesoría no es válido.",
  ],

  SERVICIOS_ASESOR_INVALIDOS: [400, "Los servicios ingresados no son válidos."],

  SERVICIO_ASESOR_INVALIDO: [
    400,
    "Uno de los servicios ingresados no es válido.",
  ],

  CANTIDAD_SERVICIOS_ASESOR_INVALIDA: [
    400,
    "Registre entre 1 y 100 servicios por operación.",
  ],

  SERVICIO_ASESOR_NO_ENCONTRADO: [
    404,
    "No se encontró el servicio de asesoría.",
  ],

  ESTADO_ADMINISTRATIVO_INVALIDO: [
    400,
    "Seleccione un estado administrativo válido.",
  ],

  JUSTIFICACION_ASESORIA_REQUERIDA: [
    400,
    "Debe justificar la modificación económica de la asesoría.",
  ],

  VERSION_ASESORIA_DESACTUALIZADA: [
    409,
    "La asesoría fue modificada. Actualice la información.",
  ],

  TOTAL_ASESORIA_INFERIOR_A_DESEMBOLSADO: [
    409,
    "El nuevo importe no puede ser inferior a lo desembolsado.",
  ],

  MODALIDAD_ASESORIA_PROTEGIDA: [
    409,
    "No puede cambiar la modalidad de una asesoría con desembolsos.",
  ],

  MONTO_DESEMBOLSO_ASESOR_INVALIDO: [
    400,
    "Ingrese un importe mayor que cero y con un máximo de dos decimales.",
  ],

  FECHA_DESEMBOLSO_ASESOR_INVALIDA: [
    400,
    "Ingrese una fecha de desembolso válida que no sea futura.",
  ],

  IDENTIFICADOR_DESEMBOLSO_ASESOR_INVALIDO: [
    400,
    "El identificador del desembolso no es válido.",
  ],

  ASESORIA_SIN_SALDO_PENDIENTE: [409, "La asesoría no tiene saldo pendiente."],

  DESEMBOLSO_ASESOR_SUPERA_SALDO: [
    409,
    "El desembolso supera el saldo pendiente.",
  ],

  OPERACION_DESEMBOLSO_ASESOR_INCOMPATIBLE: [
    409,
    "El identificador pertenece a otro desembolso.",
  ],

  DETALLE_ASESORIA_DESACTUALIZADO: [
    409,
    "La asesoría cambió durante la consulta. Intente nuevamente.",
  ],

  HISTORIAL_ASESORIA_INCONSISTENTE: [
    500,
    "El historial económico no coincide con el servicio vigente.",
  ],

  HISTORIAL_DESEMBOLSOS_ASESOR_INCONSISTENTE: [
    500,
    "Los desembolsos no coinciden con el total registrado. Verifique la información.",
  ],
  IDENTIFICADOR_OPERACION_ASESOR_INVALIDO: [
    400,
    "El identificador de la operación no es válido.",
  ],

  OPERACION_SERVICIOS_ASESOR_INCOMPATIBLE: [
    409,
    "El identificador pertenece a otro registro de servicios.",
  ],

  OPERACION_SERVICIOS_ASESOR_INCONSISTENTE: [
    500,
    "La operación de servicios presenta inconsistencias.",
  ],

  IDENTIFICADOR_GRUPO_DESEMBOLSO_INVALIDO: [
    400,
    "El identificador del desembolso agrupado no es válido.",
  ],

  MONTO_GRUPO_DESEMBOLSO_INVALIDO: [
    400,
    "El importe total del desembolso no es válido.",
  ],

  DISTRIBUCION_DESEMBOLSO_INVALIDA: [
    400,
    "La distribución del desembolso no es válida.",
  ],

  CANTIDAD_DESEMBOLSOS_GRUPO_INVALIDA: [
    400,
    "Seleccione entre 1 y 100 servicios.",
  ],

  SERVICIO_DUPLICADO_GRUPO_DESEMBOLSO: [
    400,
    "Un servicio aparece más de una vez en la distribución.",
  ],

  OPERACION_DUPLICADA_GRUPO_DESEMBOLSO: [
    400,
    "Existen identificadores de desembolso duplicados.",
  ],

  DISTRIBUCION_NO_COINCIDE_MONTO_TOTAL: [
    400,
    "La distribución debe coincidir con el importe total.",
  ],

  MONTO_GRUPO_SUPERA_SALDO_DISPONIBLE: [
    400,
    "El importe supera el saldo disponible de los servicios.",
  ],

  DISTRIBUCION_SUPERA_MONTO_TOTAL: [
    400,
    "El importe distribuido supera el monto del comprobante.",
  ],

  SERVICIO_NO_PERTENECE_GRUPO_DESEMBOLSO: [
    409,
    "Todos los servicios deben pertenecer al mismo asesor y semestre.",
  ],

  OPERACION_GRUPO_DESEMBOLSO_INCOMPATIBLE: [
    409,
    "El identificador pertenece a otro desembolso agrupado.",
  ],

  GRUPO_DESEMBOLSO_ASESOR_INCONSISTENTE: [
    500,
    "El desembolso agrupado presenta inconsistencias.",
  ],
};

// =============================================
// PROCESAR ERRORES
// =============================================

function responderError(error: unknown, validacion = false): Response {
  const codigo = error instanceof Error ? error.message : String(error);

  const conocido = ERRORES[codigo];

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

  console.error("[API Asesores]", error);

  return responder(
    {
      ok: false,
      mensaje:
        "No se pudo confirmar la operación. Consulte nuevamente la información antes de reintentar.",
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

  const accion = url.searchParams.get("accion");

  if (
    accion !== "catalogos" &&
    accion !== "servicios" &&
    accion !== "asesor" &&
    accion !== "detalle" &&
    accion !== "operacion" &&
    accion !== "operacion_servicios" &&
    accion !== "operacion_desembolso_agrupado"
  ) {
    return responder(
      {
        ok: false,
        mensaje: "Consulta no válida.",
      },
      400,
    );
  }

  let id = "";

  if (
    accion === "asesor" ||
    accion === "detalle" ||
    accion === "operacion" ||
    accion === "operacion_servicios" ||
    accion === "operacion_desembolso_agrupado"
  ) {
    try {
      id = validarIdTrabajoRealizado(url.searchParams.get("id"));
    } catch (error) {
      return responderError(error, true);
    }
  }

  try {
    switch (accion) {
      case "catalogos": {
        const catalogos = await listarCatalogosAsesores();

        return responder({
          ok: true,
          mensaje: "Catálogos obtenidos.",
          catalogos,
        });
      }

      case "servicios": {
        const servicios = await listarServiciosAsesores();

        return responder({
          ok: true,
          mensaje: "Servicios obtenidos.",
          servicios,
        });
      }

      case "asesor": {
        const asesor = await obtenerAsesorPorId(id);

        if (!asesor) {
          return responder(
            {
              ok: false,
              mensaje: "Asesor no encontrado.",
            },
            404,
          );
        }

        return responder({
          ok: true,
          mensaje: "Asesor encontrado.",
          asesor,
        });
      }

      case "detalle": {
        const detalle = await obtenerDetalleServicioAsesor(id);

        if (!detalle) {
          return responder(
            {
              ok: false,
              mensaje: "Servicio no encontrado.",
            },
            404,
          );
        }

        return responder({
          ok: true,
          mensaje: "Detalle obtenido.",
          detalle,
        });
      }

      case "operacion": {
        const desembolso = await obtenerDesembolsoAsesorPorOperacion(id);

        if (!desembolso) {
          return responder(
            {
              ok: false,
              mensaje: "No se encontró el desembolso.",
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

      case "operacion_servicios": {
        const operacion = await obtenerOperacionServiciosAsesor(id);

        if (!operacion) {
          return responder(
            {
              ok: false,
              mensaje: "Operación de servicios no encontrada.",
            },
            404,
          );
        }

        return responder({
          ok: true,
          mensaje: "Operación encontrada.",
          operacion_servicios: operacion,
        });
      }

      case "operacion_desembolso_agrupado": {
        const desembolso = await obtenerDesembolsoAsesorAgrupado(id);

        if (!desembolso) {
          return responder(
            {
              ok: false,
              mensaje: "Desembolso agrupado no encontrado.",
            },
            404,
          );
        }

        return responder({
          ok: true,
          mensaje: "Desembolso agrupado encontrado.",
          desembolso_agrupado: desembolso,
        });
      }

      default:
        return responder(
          {
            ok: false,
            mensaje: "Consulta no válida.",
          },
          400,
        );
    }
  } catch (error) {
    return responderError(error);
  }
};

// =============================================
// POST: OPERACIONES TRANSACCIONALES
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

  if (request.headers.get("origin") !== url.origin) {
    return responder(
      {
        ok: false,
        mensaje: "Origen no autorizado.",
      },
      403,
    );
  }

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

  // Validar la entrada antes de realizar
  // cualquier operacion en Supabase.

  function validar<T>(validador: (valor: unknown) => T): T {
    return validador(datos);
  }

  // Preparar la operacion sin ejecutarla.

  let operacion: () => Promise<RespuestaAsesor>;

  try {
    switch (accion) {
      case "crear_asesor": {
        const entrada = validar(validarCrearAsesorInput);

        operacion = async () => ({
          ok: true,

          mensaje: "Asesor registrado correctamente.",

          asesor: await crearAsesor(entrada),
        });

        break;
      }

      case "actualizar_asesor": {
        const entrada = validar(validarActualizarAsesorInput);

        operacion = async () => ({
          ok: true,

          mensaje: "Asesor actualizado correctamente.",

          asesor: await actualizarAsesor(entrada),
        });

        break;
      }

      case "crear_servicios_masivo": {
        const entrada = validar(validarCrearServiciosAsesorMasivoInput);

        operacion = async () => ({
          ok: true,

          mensaje: "Servicios registrados correctamente.",

          servicios_ids: await crearServiciosAsesorMasivo(entrada),
        });

        break;
      }

      case "actualizar_servicio": {
        const entrada = validar(validarActualizarServicioAsesorInput);

        operacion = async () => ({
          ok: true,

          mensaje: "Servicio actualizado correctamente.",

          servicio: await actualizarServicioAsesor(entrada),
        });

        break;
      }

      case "registrar_desembolso": {
        const entrada = validar(validarRegistrarDesembolsoAsesorInput);

        operacion = async () => ({
          ok: true,

          mensaje: "Desembolso registrado correctamente.",

          desembolso: await registrarDesembolsoAsesor(entrada),
        });

        break;
      }

      case "registrar_desembolso_agrupado": {
        const entrada = validar(validarRegistrarDesembolsoAsesorAgrupadoInput);

        operacion = async () => ({
          ok: true,
          mensaje: "Desembolso agrupado registrado correctamente.",
          desembolso_agrupado: await registrarDesembolsoAsesorAgrupado(entrada),
        });

        break;
      }

      case "cancelar_operacion": {
        const operacionId = validarIdTrabajoRealizado(datos.operacion_id);

        operacion = async () => {
          const resolucion = await cancelarOperacionAsesor(operacionId);

          return {
            ok: true,

            mensaje:
              resolucion.estado === "cancelada"
                ? "Operación cancelada definitivamente."
                : "La operación ya se encuentra registrada.",

            resolucion_operacion: resolucion,
          };
        };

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

  // Ejecutar exclusivamente operaciones autorizadas.

  try {
    const resultado = await operacion();

    const esCreacion =
      accion === "crear_asesor" || accion === "crear_servicios_masivo";

    return responder(resultado, esCreacion ? 201 : 200);
  } catch (error) {
    return responderError(error);
  }
};
