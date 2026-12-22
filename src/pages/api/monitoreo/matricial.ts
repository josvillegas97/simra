// =====================================================
// SIMRA - MONITOREO MATRICIAL
// ETAPA 31.4.11
// API DE CONSULTA CONSOLIDADA
// =====================================================

import type { APIRoute } from "astro";

import type { FiltrosAcademicosMonitoreo } from "../../../lib/monitoreo-filtros.ts";

import type { ResultadoConsultaMatricial } from "../../../types/monitoreo-matricial.ts";

import {
  buscarCursosMonitoreo,
  construirOpcionesCursosMonitoreo,
  filtrarCursosMonitoreo,
  normalizarFiltrosAcademicos,
} from "../../../lib/monitoreo-filtros.ts";

import { ErrorMonitoreo } from "../../../services/monitoreo-base.server.ts";

import {
  protegerAPIMonitoreo,
  validarParametrosConsultaMonitoreo,
  obtenerIdSolicitudMonitoreo,
  responderExitoMonitoreo,
  responderErrorMonitoreo,
  procesarErrorAPIMonitoreo,
} from "../../../utils/monitoreo-api.server.ts";

export const prerender = false;

// =====================================================
// 1. CONFIGURACION
// =====================================================

const PARAMETROS_CONSULTA = [
  "semestre_id",
  "facultad_id",
  "escuela_id",
  "ciclo",
  "curso_semestre_id",
  "busqueda",
  "pagina",
] as const;

const TAMANO_PAGINA = 25;

// =====================================================
// 2. OBTENER FILTRO UUID OPCIONAL
// =====================================================

function obtenerFiltroUUID(parametros: URLSearchParams, campo: string): string {
  const valor = parametros.get(campo);

  if (valor === null || valor === "") {
    return "";
  }

  return obtenerIdSolicitudMonitoreo(valor, campo);
}

// =====================================================
// 3. VALIDAR PAGINA
// =====================================================

function obtenerPagina(parametros: URLSearchParams): number {
  const valor = parametros.get("pagina") ?? "1";

  const pagina = Number(valor);

  if (!/^[1-9]\d*$/.test(valor) || !Number.isSafeInteger(pagina)) {
    throw new ErrorMonitoreo(
      "FILTRO_INVALIDO",
      "La página solicitada no es válida.",
    );
  }

  return pagina;
}

// =====================================================
// 4. CONSULTAR MONITOREO MATRICIAL
// =====================================================

export const GET: APIRoute = async ({ url }) => {
  try {
    protegerAPIMonitoreo();

    const parametros = url.searchParams;

    validarParametrosConsultaMonitoreo(parametros, PARAMETROS_CONSULTA);

    // ===============================================
    // 4.1. RECUPERAR FILTROS
    // ===============================================

    const filtros: FiltrosAcademicosMonitoreo = {
      semestre_id: obtenerIdSolicitudMonitoreo(
        parametros.get("semestre_id"),
        "semestre_id",
      ),

      facultad_id: obtenerFiltroUUID(parametros, "facultad_id"),

      escuela_id: obtenerFiltroUUID(parametros, "escuela_id"),

      ciclo: parametros.get("ciclo") ?? "",

      curso_semestre_id: obtenerFiltroUUID(parametros, "curso_semestre_id"),
    };

    const busqueda = parametros.get("busqueda") ?? "";
    if (busqueda.length > 150 || /[\u0000-\u001f\u007f]/.test(busqueda)) {
      throw new ErrorMonitoreo(
        "FILTRO_INVALIDO",
        "La búsqueda del curso no es válida.",
      );
    }

    const pagina = obtenerPagina(parametros);

    // ===============================================
    // 4.2. RECUPERAR SERVICIOS
    // ===============================================

    const [servicioFiltros, servicioMatricial, servicioInstitucional] =
      await Promise.all([
        import("../../../services/monitoreo-filtros.server.ts"),

        import("../../../services/monitoreo-matricial.server.ts"),

        import("../../../services/monitoreo-institucional-matricial.server.ts"),
      ]);

    // ===============================================
    // 4.3. VALIDAR FILTROS INSTITUCIONALES
    // ===============================================

    const catalogos = await servicioFiltros.listarCatalogosFiltrosMonitoreo();

    const normalizados = normalizarFiltrosAcademicos(catalogos, filtros);

    // No ampliar una consulta automaticamente
    // cuando se recibe un filtro invalido.

    if (
      normalizados.semestre_id !== filtros.semestre_id ||
      normalizados.facultad_id !== filtros.facultad_id ||
      normalizados.escuela_id !== filtros.escuela_id ||
      normalizados.ciclo !== filtros.ciclo ||
      normalizados.curso_semestre_id !== filtros.curso_semestre_id
    ) {
      throw new ErrorMonitoreo(
        "FILTRO_INVALIDO",
        "Los filtros académicos no son válidos o no corresponden entre sí.",
      );
    }

    // ===============================================
    // 4.4. IDENTIFICAR CURSOS
    // ===============================================

    const opcionesCursos = construirOpcionesCursosMonitoreo(catalogos);

    let cursos = buscarCursosMonitoreo(
      filtrarCursosMonitoreo(opcionesCursos, filtros),
      busqueda,
    );

    // El filtro individual de curso debe
    // aplicarse explicitamente.

    if (filtros.curso_semestre_id) {
      cursos = cursos.filter((curso) => curso.id === filtros.curso_semestre_id);
    }

    // ===============================================
    // 4.5. PAGINAR CURSOS
    // ===============================================

    const totalCursosFiltrados = cursos.length;

    const totalPaginas = Math.ceil(totalCursosFiltrados / TAMANO_PAGINA);

    if (pagina > Math.max(1, totalPaginas)) {
      throw new ErrorMonitoreo(
        "FILTRO_INVALIDO",
        "La página solicitada no está disponible.",
      );
    }

    const inicio = (pagina - 1) * TAMANO_PAGINA;

    const cursosPagina = cursos.slice(inicio, inicio + TAMANO_PAGINA);

    // ===============================================
    // 4.6. CONSULTA CONSOLIDADA
    // ===============================================

    const [resultado, cursosInstitucionales] = await Promise.all([
      servicioMatricial.consultarMonitoreoMatricial(
        cursosPagina.map((curso) => curso.id),
      ),

      servicioInstitucional.obtenerCursosInstitucionalesMatriciales(
        cursosPagina,
        catalogos,
      ),
    ]);

    // ===============================================
    // 4.7. RESPUESTA
    // ===============================================

    const respuesta: ResultadoConsultaMatricial = {
      ...resultado,

      cursos: cursosInstitucionales,

      pagina,

      tamano_pagina: TAMANO_PAGINA,

      total_paginas: totalPaginas,

      total_cursos_filtrados: totalCursosFiltrados,
    };

    return responderExitoMonitoreo(
      respuesta,
      "Monitoreo matricial consultado correctamente.",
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

    respuesta.headers.set("Allow", "GET");

    return respuesta;
  } catch (error) {
    return procesarErrorAPIMonitoreo(error);
  }
};
