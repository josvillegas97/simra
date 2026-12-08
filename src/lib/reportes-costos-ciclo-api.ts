import type {
  FiltrosReporteCostosCiclo,
  ReporteCostosCiclo,
  RespuestaReporteCostosCiclo,
} from "../types/reporte-costos-ciclo";

// =============================================
// SIMRA
// CLIENTE API - REPORTE DE COSTOS POR CICLO
//
// Cliente exclusivamente de consulta.
// =============================================

// =============================================
// CONFIGURACION
// =============================================

const API_REPORTE_COSTOS_CICLO = "/api/reportes/costos-ciclo";

// =============================================
// ERROR PERSONALIZADO
// =============================================

export class ErrorApiReporteCostosCiclo extends Error {
  readonly estado: number;

  readonly codigo: string;

  constructor(
    mensaje: string,

    estado: number,

    codigo = "ERROR_REPORTE_COSTOS_CICLO",
  ) {
    super(mensaje);

    this.name = "ErrorApiReporteCostosCiclo";

    this.estado = estado;

    this.codigo = codigo;
  }
}

// =============================================
// CONSTRUIR PARAMETROS DEL REPORTE
// =============================================

export function construirParametrosReporteCostos(
  filtros: Partial<FiltrosReporteCostosCiclo> = {},
): URLSearchParams {
  const parametros = new URLSearchParams();

  if (filtros.anio != null) {
    parametros.set("anio", String(filtros.anio));
  }

  if (filtros.semestre_id != null) {
    parametros.set("semestre_id", filtros.semestre_id);
  }

  if (filtros.facultad_id != null) {
    parametros.set("facultad_id", filtros.facultad_id);
  }

  if (filtros.escuela_id != null) {
    parametros.set("escuela_id", filtros.escuela_id);
  }

  if (filtros.ciclo != null) {
    parametros.set("ciclo", String(filtros.ciclo));
  }

  return parametros;
}

// =============================================
// CONSTRUIR URL DE CONSULTA
// =============================================

export function construirUrlReporteCostos(
  filtros: Partial<FiltrosReporteCostosCiclo> = {},
): string {
  const parametros = construirParametrosReporteCostos(filtros);

  const consulta = parametros.toString();

  return consulta.length > 0
    ? `${API_REPORTE_COSTOS_CICLO}?${consulta}`
    : API_REPORTE_COSTOS_CICLO;
}

// =============================================
// VALIDAR OBJETO
// =============================================

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

// =============================================
// VALIDAR ESTRUCTURA GENERAL DEL REPORTE
// =============================================

function esReporteValido(valor: unknown): valor is ReporteCostosCiclo {
  if (!esObjeto(valor)) {
    return false;
  }

  if (
    !esObjeto(valor.filtros) ||
    !esObjeto(valor.catalogos) ||
    !esObjeto(valor.totales) ||
    !Array.isArray(valor.filas) ||
    !Array.isArray(valor.semestres) ||
    !Array.isArray(valor.importes_no_distribuidos) ||
    !Array.isArray(valor.advertencias) ||
    typeof valor.generado_en !== "string"
  ) {
    return false;
  }

  const catalogos = valor.catalogos;

  if (
    !Array.isArray(catalogos.anios) ||
    !Array.isArray(catalogos.semestres) ||
    !Array.isArray(catalogos.facultades) ||
    !Array.isArray(catalogos.escuelas) ||
    !Array.isArray(catalogos.ciclos)
  ) {
    return false;
  }

  return true;
}

// =============================================
// PROCESAR RESPUESTA DE LA API
// =============================================

async function procesarRespuesta(
  response: Response,
): Promise<ReporteCostosCiclo> {
  const contentType = response.headers.get("content-type") ?? "";

  // Verificar que el servidor devuelva JSON.

  if (!contentType.toLowerCase().includes("application/json")) {
    throw new ErrorApiReporteCostosCiclo(
      "El servidor devolvió una respuesta no válida.",

      response.status,

      "RESPUESTA_REPORTE_NO_JSON",
    );
  }

  let contenido: unknown;

  try {
    contenido = await response.json();
  } catch {
    throw new ErrorApiReporteCostosCiclo(
      "No fue posible interpretar la respuesta del servidor.",

      response.status,

      "RESPUESTA_REPORTE_JSON_INVALIDO",
    );
  }

  // Validar estructura de respuesta.

  if (
    !esObjeto(contenido) ||
    typeof contenido.ok !== "boolean" ||
    typeof contenido.mensaje !== "string"
  ) {
    throw new ErrorApiReporteCostosCiclo(
      "La respuesta del reporte tiene una estructura incorrecta.",

      response.status,

      "RESPUESTA_REPORTE_INVALIDA",
    );
  }

  const resultado = contenido as unknown as RespuestaReporteCostosCiclo;

  // Procesar errores enviados por la API.

  if (!response.ok || !resultado.ok) {
    throw new ErrorApiReporteCostosCiclo(
      resultado.mensaje || "No fue posible consultar el reporte.",

      response.status,

      typeof resultado.codigo === "string"
        ? resultado.codigo
        : "ERROR_REPORTE_COSTOS_CICLO",
    );
  }

  // Verificar contenido del reporte.

  if (!esReporteValido(resultado.reporte)) {
    throw new ErrorApiReporteCostosCiclo(
      "El servidor devolvió un reporte incompleto.",

      response.status,

      "REPORTE_COSTOS_CICLO_INCOMPLETO",
    );
  }

  return resultado.reporte;
}

// =============================================
// CONSULTAR REPORTE DE COSTOS POR CICLO
// =============================================

export async function consultarReporteCostosCiclo(
  filtros: Partial<FiltrosReporteCostosCiclo> = {},

  signal?: AbortSignal,
): Promise<ReporteCostosCiclo> {
  const url = construirUrlReporteCostos(filtros);

  let response: Response;

  try {
    response = await fetch(
      url,

      {
        method: "GET",

        headers: {
          Accept: "application/json",
        },

        credentials: "same-origin",

        cache: "no-store",

        signal,
      },
    );
  } catch (error) {
    // Conservar las cancelaciones de consultas.
    // La interfaz gestionara estos casos.

    if (
      signal?.aborted ||
      (error instanceof Error && error.name === "AbortError")
    ) {
      throw error;
    }

    throw new ErrorApiReporteCostosCiclo(
      "No fue posible establecer comunicación con el servidor.",

      0,

      "ERROR_CONEXION_REPORTE_COSTOS",
    );
  }

  return procesarRespuesta(response);
}

// =============================================
// OBTENER MENSAJE DE ERROR
// =============================================

export function obtenerMensajeErrorReporteCostos(error: unknown): string {
  if (error instanceof ErrorApiReporteCostosCiclo) {
    return error.message;
  }

  return "Ocurrió un error inesperado " + "al consultar el reporte de costos.";
}

// =============================================
// IDENTIFICAR CONSULTA CANCELADA
// =============================================

export function esConsultaReporteCancelada(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}
