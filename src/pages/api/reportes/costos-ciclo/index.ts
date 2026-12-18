import { entornoSimraDisponible } from "../../../../lib/entorno.server.ts";

import type { APIRoute } from "astro";

import type {
  FiltrosReporteCostosCiclo,
  RespuestaReporteCostosCiclo,
} from "../../../../types/reporte-costos-ciclo";

// =============================================
// SIMRA
// API REPORTE DE COSTOS POR CICLO
//
// API exclusivamente de consulta.
// No permite operaciones de escritura.
// =============================================

export const prerender = false;

// =============================================
// PARAMETROS PERMITIDOS
// =============================================

const PARAMETROS_PERMITIDOS = new Set([
  "anio",
  "semestre_id",
  "facultad_id",
  "escuela_id",
  "ciclo",
]);

// =============================================
// VALIDACION DE IDENTIFICADORES
// =============================================

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// =============================================
// ERRORES DE FILTROS
// =============================================

const ERRORES_FILTROS = new Set([
  "FILTROS_REPORTE_INVALIDOS",
  "FILTRO_REPORTE_INVALIDO",
  "PARAMETRO_REPORTE_NO_PERMITIDO",
  "PARAMETRO_REPORTE_DUPLICADO",
  "ANIO_REPORTE_INVALIDO",
  "ANIO_REPORTE_NO_DISPONIBLE",
  "SEMESTRE_REPORTE_NO_DISPONIBLE",
  "SEMESTRE_ANIO_REPORTE_INCOMPATIBLE",
  "FACULTAD_REPORTE_NO_DISPONIBLE",
  "ESCUELA_REPORTE_NO_DISPONIBLE",
  "ESCUELA_FACULTAD_REPORTE_INCOMPATIBLE",
  "CICLO_REPORTE_NO_DISPONIBLE",
]);

// =============================================
// MENSAJES PARA EL USUARIO
// =============================================

const MENSAJES_ERROR: Record<string, string> = {
  FILTROS_REPORTE_INVALIDOS: "Los filtros del reporte no son válidos.",

  FILTRO_REPORTE_INVALIDO: "Uno de los filtros proporcionados no es válido.",

  PARAMETRO_REPORTE_NO_PERMITIDO: "Se proporcionó un parámetro no permitido.",

  PARAMETRO_REPORTE_DUPLICADO: "Se proporcionó un parámetro duplicado.",

  ANIO_REPORTE_INVALIDO: "El año académico no es válido.",

  ANIO_REPORTE_NO_DISPONIBLE:
    "El año académico seleccionado no está disponible.",

  SEMESTRE_REPORTE_NO_DISPONIBLE:
    "El semestre seleccionado no está disponible.",

  SEMESTRE_ANIO_REPORTE_INCOMPATIBLE:
    "El semestre no pertenece al año seleccionado.",

  FACULTAD_REPORTE_NO_DISPONIBLE:
    "La facultad seleccionada no está disponible.",

  ESCUELA_REPORTE_NO_DISPONIBLE: "La escuela profesional no está disponible.",

  ESCUELA_FACULTAD_REPORTE_INCOMPATIBLE:
    "La escuela no pertenece a la facultad seleccionada.",

  CICLO_REPORTE_NO_DISPONIBLE: "El ciclo seleccionado no está disponible.",
};

// =============================================
// RESPUESTA JSON
// =============================================

function responderJSON(
  contenido: RespuestaReporteCostosCiclo,

  estado = 200,

  encabezados: Record<string, string> = {},
): Response {
  return new Response(
    JSON.stringify(contenido),

    {
      status: estado,

      headers: {
        "Content-Type": "application/json; charset=utf-8",

        "Cache-Control": "private, no-store, max-age=0",

        "X-Content-Type-Options": "nosniff",

        ...encabezados,
      },
    },
  );
}

// =============================================
// VALIDAR PARAMETROS DE CONSULTA
// =============================================

function validarParametros(parametros: URLSearchParams): void {
  const registrados = new Set<string>();

  for (const clave of parametros.keys()) {
    if (!PARAMETROS_PERMITIDOS.has(clave)) {
      throw new Error("PARAMETRO_REPORTE_NO_PERMITIDO");
    }

    if (registrados.has(clave)) {
      throw new Error("PARAMETRO_REPORTE_DUPLICADO");
    }

    registrados.add(clave);
  }
}

// =============================================
// OBTENER IDENTIFICADOR OPCIONAL
// =============================================

function obtenerParametroId(
  parametros: URLSearchParams,

  nombre: string,
): string | null {
  const valor = parametros.get(nombre);

  if (valor === null || valor === "") {
    return null;
  }

  if (!UUID_REGEX.test(valor)) {
    throw new Error("FILTRO_REPORTE_INVALIDO");
  }

  return valor.toLowerCase();
}

// =============================================
// OBTENER NUMERO ENTERO OPCIONAL
// =============================================

function obtenerParametroEntero(
  parametros: URLSearchParams,

  nombre: string,

  minimo: number,

  maximo: number,
): number | null {
  const valor = parametros.get(nombre);

  if (valor === null || valor === "") {
    return null;
  }

  if (!/^\d+$/.test(valor)) {
    throw new Error("FILTRO_REPORTE_INVALIDO");
  }

  const numero = Number(valor);

  if (!Number.isSafeInteger(numero) || numero < minimo || numero > maximo) {
    throw new Error("FILTRO_REPORTE_INVALIDO");
  }

  return numero;
}

// =============================================
// CONSTRUIR FILTROS DESDE LA URL
// =============================================

function obtenerFiltros(url: URL): FiltrosReporteCostosCiclo {
  const parametros = url.searchParams;

  validarParametros(parametros);

  return {
    anio: obtenerParametroEntero(parametros, "anio", 1, 9999),

    semestre_id: obtenerParametroId(parametros, "semestre_id"),

    facultad_id: obtenerParametroId(parametros, "facultad_id"),

    escuela_id: obtenerParametroId(parametros, "escuela_id"),

    ciclo: obtenerParametroEntero(parametros, "ciclo", 0, 2147483647),
  };
}

// =============================================
// GET - CONSULTAR REPORTE
// =============================================

export const GET: APIRoute = async ({ url }) => {
  if (!entornoSimraDisponible) {
    return responderJSON(
      {
        ok: false,

        codigo: "ACCESO_NO_DISPONIBLE",

        mensaje: "El reporte solo está disponible en el entorno de desarrollo.",
      },

      403,
    );
  }

  try {
    const { obtenerReporteCostosCiclo } =
      await import("../../../../services/reportes-costos-ciclo.server");

    // 1. Validar filtros recibidos.

    const filtros = obtenerFiltros(url);

    // 2. Obtener reporte consolidado.

    const reporte = await obtenerReporteCostosCiclo(filtros);

    // 3. Devolver respuesta JSON.

    return responderJSON({
      ok: true,

      mensaje: "Reporte generado correctamente.",

      reporte,
    });
  } catch (error) {
    const codigo =
      error instanceof Error ? error.message : "ERROR_REPORTE_COSTOS_CICLO";

    // Errores relacionados con los filtros.

    if (ERRORES_FILTROS.has(codigo)) {
      return responderJSON(
        {
          ok: false,

          codigo,

          mensaje:
            MENSAJES_ERROR[codigo] ??
            "Los filtros proporcionados no son válidos.",
        },

        400,
      );
    }

    // Registrar errores tecnicos solamente
    // en el servidor.

    console.error("[SIMRA][REPORTE_COSTOS_CICLO]", error);

    // No exponer errores internos de Supabase
    // ni detalles de la base de datos.

    return responderJSON(
      {
        ok: false,

        codigo: "ERROR_REPORTE_COSTOS_CICLO",

        mensaje: "No fue posible generar el reporte de costos por ciclo.",
      },

      500,
    );
  }
};

// =============================================
// METODOS HTTP NO PERMITIDOS
// =============================================

export const ALL: APIRoute = async () => {
  return responderJSON(
    {
      ok: false,

      codigo: "METODO_NO_PERMITIDO",

      mensaje: "Este reporte admite únicamente consultas GET.",
    },

    405,

    {
      Allow: "GET",
    },
  );
};
