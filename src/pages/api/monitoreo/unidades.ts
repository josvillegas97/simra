// =====================================================
// SIMRA - MONITOREO ACADEMICO
// ETAPA 31.3.6 - API DE UNIDADES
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

const PARAMETROS_CONSULTA = ["id", "monitoreo_curso_id", "activo"] as const;

// =====================================================
// 2. CONSULTAR UNIDADES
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

    const activo = obtenerBooleanoConsultaMonitoreo(
      parametros.get("activo"),
      "activo",
    );

    // Evitar consultas ambiguas.

    if (id && (monitoreoCursoId !== undefined || activo !== undefined)) {
      throw new ErrorMonitoreo(
        "FILTRO_INVALIDO",
        "La consulta individual no admite filtros adicionales.",
      );
    }

    if (!id && !monitoreoCursoId) {
      throw new ErrorMonitoreo(
        "FILTRO_INVALIDO",
        "Debe indicar el monitoreo del curso.",
      );
    }

    const { obtenerMonitoreoUnidad, listarMonitoreoUnidades } =
      await import("../../../services/monitoreo.server.ts");

    // =============================================
    // 2.1. CONSULTAR UNIDAD INDIVIDUAL
    // =============================================

    if (id) {
      const registro = await obtenerMonitoreoUnidad(id);

      return responderExitoMonitoreo(
        registro,
        "Unidad consultada correctamente.",
      );
    }

    // =============================================
    // 2.2. LISTAR UNIDADES DEL CURSO
    // =============================================

    const registros = await listarMonitoreoUnidades(
      monitoreoCursoId!,
      activo === true,
    );

    const unidades =
      activo === false
        ? registros.filter((unidad) => !unidad.activo)
        : registros;

    return responderExitoMonitoreo(
      unidades,
      "Unidades consultadas correctamente.",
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
    // 3.1. CREAR UNIDAD
    // =============================================

    if (accion === "crear") {
      validarCamposSolicitudMonitoreo(
        solicitud,
        ["accion", "datos"],
        ["accion", "datos"],
      );

      const { crearMonitoreoUnidad } =
        await import("../../../services/monitoreo.server.ts");

      const registro = await crearMonitoreoUnidad(solicitud.datos);

      return responderExitoMonitoreo(
        registro,
        "Unidad registrada correctamente.",
        201,
      );
    }

    // =============================================
    // 3.2. ACTUALIZAR UNIDAD
    // =============================================

    if (accion === "actualizar") {
      validarCamposSolicitudMonitoreo(
        solicitud,
        ["accion", "id", "updated_at", "datos"],
        ["accion", "id", "updated_at", "datos"],
      );

      const id = obtenerIdSolicitudMonitoreo(solicitud.id);

      const version = obtenerVersionSolicitudMonitoreo(solicitud.updated_at);

      const { actualizarMonitoreoUnidad } =
        await import("../../../services/monitoreo.server.ts");

      const registro = await actualizarMonitoreoUnidad(
        id,
        version,
        solicitud.datos,
      );

      return responderExitoMonitoreo(
        registro,
        "Unidad actualizada correctamente.",
      );
    }

    // =============================================
    // 3.3. ACTIVAR O DESACTIVAR UNIDAD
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
        "El estado de la unidad no es válido.",
        {
          activo: "Utilice verdadero o falso.",
        },
      );
    }

    const { cambiarEstadoMonitoreoUnidad } =
      await import("../../../services/monitoreo.server.ts");

    const registro = await cambiarEstadoMonitoreoUnidad(
      id,
      version,
      solicitud.activo,
    );

    return responderExitoMonitoreo(
      registro,
      registro.activo
        ? "Unidad activada correctamente."
        : "Unidad desactivada correctamente.",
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
