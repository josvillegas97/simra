// =====================================================
// SIMRA - MONITOREO ACADEMICO
// ETAPA 31.3.5 - API DE CURSOS
// MIGRACION 051
// =====================================================

import type { APIRoute } from "astro";

import { ErrorMonitoreo } from "../../../services/monitoreo-base.server.ts";

import type { FiltrosMonitoreoCursos } from "../../../services/monitoreo.server.ts";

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
  "curso_semestre_id",
  "empresa_id",
  "di_id",
  "estado_mdi_id",
  "detalle",
] as const;

// =====================================================
// 2. OBTENER FILTRO UUID OPCIONAL
// =====================================================

function obtenerFiltroUUID(
  parametros: URLSearchParams,
  campo: string,
  permiteNulo = false,
): string | null | undefined {
  const valor = parametros.get(campo);

  if (valor === null) {
    return undefined;
  }

  if (valor === "null" && permiteNulo) {
    return null;
  }

  return obtenerIdSolicitudMonitoreo(valor, campo);
}

// =====================================================
// 3. CONSULTAR MONITOREO DE CURSOS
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

    const detalle =
      obtenerBooleanoConsultaMonitoreo(parametros.get("detalle"), "detalle") ??
      false;

    const tieneFiltrosCatalogo = ["empresa_id", "di_id", "estado_mdi_id"].some(
      (campo) => parametros.has(campo),
    );

    // No permitir consultas ambiguas.

    if (id && cursoSemestreId) {
      throw new ErrorMonitoreo(
        "FILTRO_INVALIDO",
        "Seleccione un identificador de monitoreo o un curso-semestre, no ambos.",
      );
    }

    if (detalle && !id && !cursoSemestreId) {
      throw new ErrorMonitoreo(
        "FILTRO_INVALIDO",
        "Debe indicar el curso que desea consultar en detalle.",
      );
    }

    if ((id || cursoSemestreId) && tieneFiltrosCatalogo) {
      throw new ErrorMonitoreo(
        "FILTRO_INVALIDO",
        "Los filtros de catálogo solo están disponibles para consultas generales.",
      );
    }

    // Importar servicios despues de validar
    // el entorno y los parametros.

    const {
      listarMonitoreoCursos,
      obtenerMonitoreoCurso,
      obtenerMonitoreoPorCursoSemestre,
      obtenerMonitoreoCursoDetalle,
      obtenerDetallePorCursoSemestre,
    } = await import("../../../services/monitoreo.server.ts");

    // =============================================
    // 3.1. CONSULTAR POR ID DE MONITOREO
    // =============================================

    if (id) {
      const registro = detalle
        ? await obtenerMonitoreoCursoDetalle(id)
        : await obtenerMonitoreoCurso(id);

      return responderExitoMonitoreo(
        registro,
        "Monitoreo consultado correctamente.",
      );
    }

    // =============================================
    // 3.2. CONSULTAR POR CURSO-SEMESTRE
    // =============================================

    if (cursoSemestreId) {
      const registro = detalle
        ? await obtenerDetallePorCursoSemestre(cursoSemestreId)
        : await obtenerMonitoreoPorCursoSemestre(cursoSemestreId);

      return responderExitoMonitoreo(
        registro,
        registro === null
          ? "El curso todavía no tiene un registro de monitoreo."
          : "Monitoreo consultado correctamente.",
      );
    }

    // =============================================
    // 3.3. LISTAR REGISTROS DE MONITOREO
    // =============================================

    const filtros: FiltrosMonitoreoCursos = {};

    const empresaId = obtenerFiltroUUID(parametros, "empresa_id", true);

    const diId = obtenerFiltroUUID(parametros, "di_id", true);

    const estadoMdiId = obtenerFiltroUUID(parametros, "estado_mdi_id", true);

    if (empresaId !== undefined) {
      filtros.empresa_id = empresaId;
    }

    if (diId !== undefined) {
      filtros.di_id = diId;
    }

    if (estadoMdiId !== undefined) {
      filtros.estado_mdi_id = estadoMdiId;
    }

    const registros = await listarMonitoreoCursos(filtros);

    return responderExitoMonitoreo(
      registros,
      "Registros de monitoreo consultados correctamente.",
    );
  } catch (error) {
    return procesarErrorAPIMonitoreo(error);
  }
};

// =====================================================
// 4. CREAR O ACTUALIZAR MONITOREO
// =====================================================

export const POST: APIRoute = async ({ request, url }) => {
  try {
    // Incluye proteccion de entorno,
    // origen, formato y tamano.

    const solicitud = await leerSolicitudMonitoreo(request, url);

    const accion = solicitud.accion;

    if (accion !== "crear" && accion !== "actualizar") {
      throw new ErrorMonitoreo(
        "ACCION_NO_PERMITIDA",
        "La operación solicitada no está permitida.",
      );
    }

    // =============================================
    // 4.1. CREAR MONITOREO DE CURSO
    // =============================================

    if (accion === "crear") {
      validarCamposSolicitudMonitoreo(
        solicitud,
        ["accion", "datos"],
        ["accion", "datos"],
      );

      const { crearMonitoreoCurso } =
        await import("../../../services/monitoreo.server.ts");

      const registro = await crearMonitoreoCurso(solicitud.datos);

      return responderExitoMonitoreo(
        registro,
        "Monitoreo del curso registrado correctamente.",
        201,
      );
    }

    // =============================================
    // 4.2. ACTUALIZAR MONITOREO DE CURSO
    // =============================================

    validarCamposSolicitudMonitoreo(
      solicitud,
      ["accion", "id", "updated_at", "datos"],
      ["accion", "id", "updated_at", "datos"],
    );

    const id = obtenerIdSolicitudMonitoreo(solicitud.id);

    const version = obtenerVersionSolicitudMonitoreo(solicitud.updated_at);

    const { actualizarMonitoreoCurso } =
      await import("../../../services/monitoreo.server.ts");

    const registro = await actualizarMonitoreoCurso(
      id,
      version,
      solicitud.datos,
    );

    return responderExitoMonitoreo(
      registro,
      "Monitoreo del curso actualizado correctamente.",
    );
  } catch (error) {
    return procesarErrorAPIMonitoreo(error);
  }
};

// =====================================================
// 5. BLOQUEAR OTROS METODOS HTTP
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
