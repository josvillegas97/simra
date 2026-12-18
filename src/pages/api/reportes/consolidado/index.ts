import { entornoSimraDisponible } from "../../../../lib/entorno.server.ts";

import type { APIRoute } from "astro";

import type {
  FiltrosReporteConsolidado,
  RespuestaReporteConsolidado,
} from "../../../../types/reporte-consolidado";

export const prerender = false;

// =============================================
// CONFIGURACION
// =============================================

const PATRON_UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PARAMETROS_PERMITIDOS = new Set(["anio", "semestre_id"]);

const ERRORES_FILTROS = new Set([
  "FILTRO_CONSOLIDADO_INVALIDO",
  "FILTROS_REPORTE_INVALIDOS",
  "FILTRO_REPORTE_INVALIDO",
  "ANIO_REPORTE_NO_DISPONIBLE",
  "SEMESTRE_REPORTE_NO_DISPONIBLE",
  "SEMESTRE_ANIO_REPORTE_INCOMPATIBLE",
]);

// =============================================
// RESPUESTA JSON
// =============================================

function responderJSON(
  contenido: RespuestaReporteConsolidado,
  estado = 200,
): Response {
  return new Response(JSON.stringify(contenido), {
    status: estado,

    headers: {
      "Content-Type": "application/json; charset=utf-8",

      "Cache-Control": "no-store",
    },
  });
}

// =============================================
// VALIDAR FILTROS
// =============================================

function obtenerFiltros(
  parametros: URLSearchParams,
): FiltrosReporteConsolidado {
  const filtros: FiltrosReporteConsolidado = {};

  for (const clave of parametros.keys()) {
    if (
      !PARAMETROS_PERMITIDOS.has(clave) ||
      parametros.getAll(clave).length !== 1
    ) {
      throw new Error("FILTRO_CONSOLIDADO_INVALIDO");
    }
  }

  const anio = parametros.get("anio");

  if (anio !== null && anio !== "todos") {
    if (!/^[1-9]\d{3}$/.test(anio)) {
      throw new Error("FILTRO_CONSOLIDADO_INVALIDO");
    }

    filtros.anio = Number(anio);
  }

  const semestre = parametros.get("semestre_id");

  if (semestre !== null && semestre !== "todos") {
    if (!PATRON_UUID.test(semestre)) {
      throw new Error("FILTRO_CONSOLIDADO_INVALIDO");
    }

    filtros.semestre_id = semestre.toLowerCase();
  }

  return filtros;
}

// =============================================
// CONSULTA GET
// =============================================

export const GET: APIRoute = async ({ url }) => {
  // Mantener el reporte bloqueado en produccion.

  if (!entornoSimraDisponible) {
    return responderJSON(
      {
        ok: false,
        codigo: "ACCESO_NO_DISPONIBLE",
        mensaje: "Acceso no disponible.",
      },
      403,
    );
  }

  try {
    const filtros = obtenerFiltros(url.searchParams);

    // Importar el servicio despues de validar
    // el acceso y los parametros.

    const { obtenerReporteConsolidado } =
      await import("../../../../services/reporte-consolidado.server");

    const reporte = await obtenerReporteConsolidado(filtros);

    return responderJSON({
      ok: true,

      mensaje: "Consolidado financiero generado correctamente.",

      reporte,
    });
  } catch (error) {
    if (error instanceof Error && ERRORES_FILTROS.has(error.message)) {
      return responderJSON(
        {
          ok: false,

          codigo: error.message,

          mensaje:
            "Los filtros proporcionados no son válidos o no están disponibles.",
        },
        400,
      );
    }

    console.error("[REPORTE CONSOLIDADO]", error);

    return responderJSON(
      {
        ok: false,

        codigo: "ERROR_REPORTE_CONSOLIDADO",

        mensaje: "No fue posible generar el Consolidado financiero.",
      },
      500,
    );
  }
};

// =============================================
// RECHAZAR OTROS METODOS
// =============================================

export const ALL: APIRoute = () => {
  const respuesta = responderJSON(
    {
      ok: false,

      codigo: "METODO_NO_PERMITIDO",

      mensaje: "Método no permitido.",
    },
    405,
  );

  respuesta.headers.set("Allow", "GET");

  return respuesta;
};
