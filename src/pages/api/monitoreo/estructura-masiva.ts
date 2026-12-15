// =====================================================
// SIMRA - MONITOREO ACADEMICO
// API DE CREACION MASIVA DE ESTRUCTURA ACADEMICA
// ETAPA 32.2 - MIGRACION 055
// =====================================================

import type { APIRoute } from "astro";

import { ErrorMonitoreo } from "../../../services/monitoreo-base.server.ts";

import {
  protegerAPIMonitoreo,
  leerSolicitudMonitoreo,
  validarCamposSolicitudMonitoreo,
  responderExitoMonitoreo,
  responderErrorMonitoreo,
  procesarErrorAPIMonitoreo,
} from "../../../utils/monitoreo-api.server.ts";

export const prerender = false;

// =====================================================
// 1. CREAR ESTRUCTURA ACADEMICA
// =====================================================

export const POST: APIRoute = async ({ request, url }) => {
  try {
    // =================================================
    // 1.1. LEER SOLICITUD
    // =================================================

    const solicitud = await leerSolicitudMonitoreo(request, url);

    // =================================================
    // 1.2. VALIDAR CAMPOS AUTORIZADOS
    // =================================================

    validarCamposSolicitudMonitoreo(
      solicitud,

      ["accion", "datos"],

      ["accion", "datos"],
    );

    // =================================================
    // 1.3. VALIDAR ACCION
    // =================================================

    if (solicitud.accion !== "crear") {
      throw new ErrorMonitoreo(
        "ACCION_NO_PERMITIDA",
        "La operación solicitada no está permitida.",
      );
    }

    // =================================================
    // 1.4. IMPORTAR SERVICIO
    // =================================================

    const { crearEstructuraAcademicaMasiva } =
      await import("../../../services/monitoreo-estructura-masiva.server.ts");

    // =================================================
    // 1.5. EJECUTAR CREACION MASIVA
    // =================================================

    const resultado = await crearEstructuraAcademicaMasiva(solicitud.datos);

    // =================================================
    // 1.6. RESPONDER RESULTADO
    // =================================================

    return responderExitoMonitoreo(
      resultado,

      `Estructura académica creada correctamente. Unidades: ${resultado.unidades_creadas}. Sesiones: ${resultado.sesiones_creadas}.`,

      201,
    );
  } catch (error) {
    return procesarErrorAPIMonitoreo(error);
  }
};

// =====================================================
// 2. BLOQUEAR OTROS METODOS HTTP
// =====================================================

export const ALL: APIRoute = async () => {
  try {
    protegerAPIMonitoreo();

    const respuesta = responderErrorMonitoreo(
      "METODO_NO_PERMITIDO",
      "El método solicitado no está permitido.",
      405,
    );

    respuesta.headers.set("Allow", "POST");

    return respuesta;
  } catch (error) {
    return procesarErrorAPIMonitoreo(error);
  }
};
