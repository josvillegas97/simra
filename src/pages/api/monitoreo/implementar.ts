// =====================================================
// SIMRA - MONITOREO ACADEMICO
// ETAPA 31.3.8 - API DE IMPLEMENTACION
// MIGRACION 051
// =====================================================

import type { APIRoute } from "astro";

import { ErrorMonitoreo } from "../../../services/monitoreo-base.server.ts";

import {
  protegerAPIMonitoreo,
  leerSolicitudMonitoreo,
  validarCamposSolicitudMonitoreo,
  obtenerIdSolicitudMonitoreo,
  obtenerVersionSolicitudMonitoreo,
  responderExitoMonitoreo,
  responderErrorMonitoreo,
  procesarErrorAPIMonitoreo,
} from "../../../utils/monitoreo-api.server.ts";

export const prerender = false;

// =====================================================
// 1. IMPLEMENTAR RECURSOS
// =====================================================

export const POST: APIRoute = async ({ request, url }) => {
  try {
    const solicitud = await leerSolicitudMonitoreo(request, url);

    const accion = solicitud.accion;

    if (accion !== "implementar_recurso" && accion !== "implementar_sesion") {
      throw new ErrorMonitoreo(
        "ACCION_NO_PERMITIDA",
        "La operación de implementación no está permitida.",
      );
    }

    // =============================================
    // 1.1. IMPLEMENTAR RECURSO INDIVIDUAL
    // =============================================

    if (accion === "implementar_recurso") {
      validarCamposSolicitudMonitoreo(
        solicitud,
        ["accion", "sesion_id", "recurso_id", "updated_at"],
        ["accion", "sesion_id", "recurso_id", "updated_at"],
      );

      const sesionId = obtenerIdSolicitudMonitoreo(
        solicitud.sesion_id,
        "sesion_id",
      );

      const recursoId = obtenerIdSolicitudMonitoreo(
        solicitud.recurso_id,
        "recurso_id",
      );

      // La version corresponde a la sesion.

      const version = obtenerVersionSolicitudMonitoreo(solicitud.updated_at);

      const { implementarRecursoIndividual } =
        await import("../../../services/monitoreo-despliegue.server.ts");

      const resultado = await implementarRecursoIndividual(
        sesionId,
        recursoId,
        version,
      );

      return responderExitoMonitoreo(
        resultado,
        resultado.actualizados === 0
          ? "El recurso ya se encontraba implementado."
          : "Recurso implementado correctamente.",
      );
    }

    // =============================================
    // 1.2. IMPLEMENTAR SESION COMPLETA
    // =============================================

    validarCamposSolicitudMonitoreo(
      solicitud,
      ["accion", "sesion_id", "updated_at"],
      ["accion", "sesion_id", "updated_at"],
    );

    const sesionId = obtenerIdSolicitudMonitoreo(
      solicitud.sesion_id,
      "sesion_id",
    );

    const version = obtenerVersionSolicitudMonitoreo(solicitud.updated_at);

    const { implementarSesionCompleta } =
      await import("../../../services/monitoreo-despliegue.server.ts");

    const resultado = await implementarSesionCompleta(sesionId, version);

    return responderExitoMonitoreo(
      resultado,
      resultado.actualizados === 0
        ? "Los recursos de la sesión ya se encontraban implementados."
        : "Sesión implementada correctamente.",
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
