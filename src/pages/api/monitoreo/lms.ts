// =====================================================
// SIMRA - MONITOREO ACADEMICO
// ETAPA 31.3.9 - API DE INFORMACION LMS
// MIGRACION 051
// =====================================================

import type { APIRoute } from "astro";

import { ErrorMonitoreo } from "../../../services/monitoreo-base.server.ts";

import {
  protegerAPIMonitoreo,
  leerSolicitudMonitoreo,
  validarCamposSolicitudMonitoreo,
  validarParametrosConsultaMonitoreo,
  obtenerIdSolicitudMonitoreo,
  obtenerVersionSolicitudMonitoreo,
  obtenerBooleanoConsultaMonitoreo,
  responderExitoMonitoreo,
  responderErrorMonitoreo,
  procesarErrorAPIMonitoreo,
} from "../../../utils/monitoreo-api.server.ts";

export const prerender = false;

// =====================================================
// 1. PARAMETROS AUTORIZADOS
// =====================================================

const PARAMETROS_CONSULTA = ["id", "curso_semestre_id", "resumen"] as const;

// =====================================================
// 2. CONSULTAR INFORMACION LMS
// =====================================================

export const GET: APIRoute = async ({ url }) => {
  try {
    protegerAPIMonitoreo();

    const parametros = url.searchParams;

    validarParametrosConsultaMonitoreo(parametros, PARAMETROS_CONSULTA);

    const id = parametros.has("id")
      ? obtenerIdSolicitudMonitoreo(parametros.get("id"))
      : undefined;

    const cursoSemestreId = parametros.has("curso_semestre_id")
      ? obtenerIdSolicitudMonitoreo(
          parametros.get("curso_semestre_id"),
          "curso_semestre_id",
        )
      : undefined;

    const resumen =
      obtenerBooleanoConsultaMonitoreo(parametros.get("resumen"), "resumen") ??
      false;

    // =============================================
    // 2.1. VALIDAR AMBITO DE CONSULTA
    // =============================================

    if (!id && !cursoSemestreId) {
      throw new ErrorMonitoreo(
        "FILTRO_INVALIDO",
        "Debe indicar un registro LMS o un curso-semestre.",
      );
    }

    if (id && cursoSemestreId) {
      throw new ErrorMonitoreo(
        "FILTRO_INVALIDO",
        "Seleccione un único identificador de consulta.",
      );
    }

    if (resumen && !cursoSemestreId) {
      throw new ErrorMonitoreo(
        "FILTRO_INVALIDO",
        "Debe indicar el curso-semestre para consultar el resumen LMS.",
      );
    }

    const servicios = await import("../../../services/monitoreo-lms.server.ts");

    // =============================================
    // 2.2. CONSULTAR REGISTRO LMS POR ID
    // =============================================

    if (id) {
      const registro = await servicios.obtenerMonitoreoLMS(id);

      return responderExitoMonitoreo(
        registro,
        "Información LMS consultada correctamente.",
      );
    }

    // =============================================
    // 2.3. CONSULTAR RESUMEN LMS
    // =============================================

    if (resumen) {
      const resultado = await servicios.obtenerResumenInformacionLMS(
        cursoSemestreId!,
      );

      return responderExitoMonitoreo(
        resultado,
        "Resumen de información LMS consultado correctamente.",
      );
    }

    // =============================================
    // 2.4. CONSULTAR LMS POR CURSO-SEMESTRE
    // =============================================

    const registro = await servicios.obtenerLMSPorCursoSemestre(
      cursoSemestreId!,
    );

    return responderExitoMonitoreo(
      registro,
      registro === null
        ? "El curso todavía no tiene información LMS registrada."
        : "Información LMS consultada correctamente.",
    );
  } catch (error) {
    return procesarErrorAPIMonitoreo(error);
  }
};

// =====================================================
// 3. OPERACIONES DE ESCRITURA
// =====================================================

export const POST: APIRoute = async ({ request, url }) => {
  try {
    const solicitud = await leerSolicitudMonitoreo(request, url);

    const accion = solicitud.accion;

    if (accion !== "crear" && accion !== "actualizar") {
      throw new ErrorMonitoreo(
        "ACCION_NO_PERMITIDA",
        "La operación solicitada no está permitida.",
      );
    }

    // =============================================
    // 3.1. CREAR INFORMACION LMS
    // =============================================

    if (accion === "crear") {
      validarCamposSolicitudMonitoreo(
        solicitud,
        ["accion", "datos"],
        ["accion", "datos"],
      );

      const { crearMonitoreoLMS } =
        await import("../../../services/monitoreo-lms.server.ts");

      const registro = await crearMonitoreoLMS(solicitud.datos);

      return responderExitoMonitoreo(
        registro,
        "Información LMS registrada correctamente.",
        201,
      );
    }

    // =============================================
    // 3.2. ACTUALIZAR INFORMACION LMS
    // =============================================

    validarCamposSolicitudMonitoreo(
      solicitud,
      ["accion", "id", "updated_at", "datos"],
      ["accion", "id", "updated_at", "datos"],
    );

    const id = obtenerIdSolicitudMonitoreo(solicitud.id);

    const version = obtenerVersionSolicitudMonitoreo(solicitud.updated_at);

    const { actualizarMonitoreoLMS } =
      await import("../../../services/monitoreo-lms.server.ts");

    const registro = await actualizarMonitoreoLMS(id, version, solicitud.datos);

    return responderExitoMonitoreo(
      registro,
      "Información LMS actualizada correctamente.",
    );
  } catch (error) {
    return procesarErrorAPIMonitoreo(error);
  }
};

// =====================================================
// 4. BLOQUEAR OTROS METODOS HTTP
// =====================================================

export const ALL: APIRoute = async () => {
  try {
    protegerAPIMonitoreo();

    const respuesta = responderErrorMonitoreo(
      "METODO_NO_PERMITIDO",
      "El método solicitado no está permitido.",
      405,
    );

    respuesta.headers.set("Allow", "GET, POST");

    return respuesta;
  } catch (error) {
    return procesarErrorAPIMonitoreo(error);
  }
};
