// =====================================================
// SIMRA - MONITOREO ACADEMICO
// ETAPA 31.3.6 - API DE SESIONES
// MIGRACION 051
// =====================================================

import type { APIRoute } from "astro";

import { ErrorMonitoreo } from "../../../services/monitoreo-base.server.ts";

import type { FiltrosMonitoreoSesiones } from "../../../services/monitoreo.server.ts";

import { esTipoSesionMonitoreo } from "../../../utils/monitoreo.ts";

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

const PARAMETROS_CONSULTA = [
  "id",
  "monitoreo_curso_id",
  "unidad_id",
  "activo",
  "tipo_sesion",
] as const;

// =====================================================
// 2. CONSULTAR SESIONES
// =====================================================

export const GET: APIRoute = async ({ url }) => {
  try {
    protegerAPIMonitoreo();

    const parametros = url.searchParams;

    validarParametrosConsultaMonitoreo(parametros, PARAMETROS_CONSULTA);

    const id = parametros.has("id")
      ? obtenerIdSolicitudMonitoreo(parametros.get("id"))
      : undefined;

    const monitoreoCursoId = parametros.has("monitoreo_curso_id")
      ? obtenerIdSolicitudMonitoreo(
          parametros.get("monitoreo_curso_id"),
          "monitoreo_curso_id",
        )
      : undefined;

    const unidadId = parametros.has("unidad_id")
      ? obtenerIdSolicitudMonitoreo(parametros.get("unidad_id"), "unidad_id")
      : undefined;

    const activo = obtenerBooleanoConsultaMonitoreo(
      parametros.get("activo"),
      "activo",
    );

    const tipoSesion = parametros.get("tipo_sesion");

    // Validar tipo de sesion.

    if (tipoSesion !== null && !esTipoSesionMonitoreo(tipoSesion)) {
      throw new ErrorMonitoreo(
        "FILTRO_INVALIDO",
        "El tipo de sesión no es válido.",
        {
          tipo_sesion: "Seleccione recursos o evaluación.",
        },
      );
    }

    // Evitar consultas ambiguas.

    if (
      id &&
      (monitoreoCursoId !== undefined ||
        unidadId !== undefined ||
        activo !== undefined ||
        tipoSesion !== null)
    ) {
      throw new ErrorMonitoreo(
        "FILTRO_INVALIDO",
        "La consulta individual no admite filtros adicionales.",
      );
    }

    if (!id && !monitoreoCursoId && !unidadId) {
      throw new ErrorMonitoreo(
        "FILTRO_INVALIDO",
        "Debe indicar el monitoreo del curso o la unidad académica.",
      );
    }

    const {
      obtenerMonitoreoSesion,
      listarMonitoreoSesiones,
      listarSesionesPorUnidad,
    } = await import("../../../services/monitoreo.server.ts");

    // =============================================
    // 2.1. CONSULTAR SESION INDIVIDUAL
    // =============================================

    if (id) {
      const registro = await obtenerMonitoreoSesion(id);

      return responderExitoMonitoreo(
        registro,
        "Sesión consultada correctamente.",
      );
    }

    // =============================================
    // 2.2. LISTAR SESIONES POR CURSO
    // =============================================

    if (monitoreoCursoId) {
      const filtros: FiltrosMonitoreoSesiones = {};

      if (unidadId !== undefined) {
        filtros.unidad_id = unidadId;
      }

      if (activo !== undefined) {
        filtros.activo = activo;
      }

      if (esTipoSesionMonitoreo(tipoSesion)) {
        filtros.tipo_sesion = tipoSesion;
      }

      const registros = await listarMonitoreoSesiones(
        monitoreoCursoId,
        filtros,
      );

      return responderExitoMonitoreo(
        registros,
        "Sesiones consultadas correctamente.",
      );
    }

    // =============================================
    // 2.3. LISTAR SESIONES POR UNIDAD
    // =============================================

    const registros = await listarSesionesPorUnidad(unidadId!, activo === true);

    const sesiones = registros.filter((sesion) => {
      if (activo !== undefined && sesion.activo !== activo) {
        return false;
      }

      if (tipoSesion !== null && sesion.tipo_sesion !== tipoSesion) {
        return false;
      }

      return true;
    });

    return responderExitoMonitoreo(
      sesiones,
      "Sesiones de la unidad consultadas correctamente.",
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

    if (
      accion !== "crear" &&
      accion !== "actualizar" &&
      accion !== "cambiar_estado"
    ) {
      throw new ErrorMonitoreo(
        "ACCION_NO_PERMITIDA",
        "La operación solicitada no está permitida.",
      );
    }

    // =============================================
    // 3.1. CREAR SESION
    // =============================================

    if (accion === "crear") {
      validarCamposSolicitudMonitoreo(
        solicitud,
        ["accion", "datos"],
        ["accion", "datos"],
      );

      const { crearMonitoreoSesion } =
        await import("../../../services/monitoreo.server.ts");

      const registro = await crearMonitoreoSesion(solicitud.datos);

      return responderExitoMonitoreo(
        registro,
        "Sesión registrada correctamente.",
        201,
      );
    }

    // =============================================
    // 3.2. ACTUALIZAR SESION
    // =============================================

    if (accion === "actualizar") {
      validarCamposSolicitudMonitoreo(
        solicitud,
        ["accion", "id", "updated_at", "datos"],
        ["accion", "id", "updated_at", "datos"],
      );

      const id = obtenerIdSolicitudMonitoreo(solicitud.id);

      const version = obtenerVersionSolicitudMonitoreo(solicitud.updated_at);

      const { actualizarMonitoreoSesion } =
        await import("../../../services/monitoreo.server.ts");

      const registro = await actualizarMonitoreoSesion(
        id,
        version,
        solicitud.datos,
      );

      return responderExitoMonitoreo(
        registro,
        "Sesión actualizada correctamente.",
      );
    }

    // =============================================
    // 3.3. ACTIVAR O DESACTIVAR SESION
    // =============================================

    validarCamposSolicitudMonitoreo(
      solicitud,
      ["accion", "id", "updated_at", "activo"],
      ["accion", "id", "updated_at", "activo"],
    );

    const id = obtenerIdSolicitudMonitoreo(solicitud.id);

    const version = obtenerVersionSolicitudMonitoreo(solicitud.updated_at);

    if (typeof solicitud.activo !== "boolean") {
      throw new ErrorMonitoreo(
        "DATOS_INVALIDOS",
        "El estado de la sesión no es válido.",
        {
          activo: "Utilice verdadero o falso.",
        },
      );
    }

    const { cambiarEstadoMonitoreoSesion } =
      await import("../../../services/monitoreo.server.ts");

    const registro = await cambiarEstadoMonitoreoSesion(
      id,
      version,
      solicitud.activo,
    );

    return responderExitoMonitoreo(
      registro,
      registro.activo
        ? "Sesión activada correctamente."
        : "Sesión desactivada correctamente.",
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
