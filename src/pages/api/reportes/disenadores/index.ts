import { entornoSimraDisponible } from "../../../../lib/entorno.server.ts";

import type { APIRoute } from "astro";

import type {
  FiltrosReporteDisenadores,
  RespuestaReporteDisenadores,
} from "../../../../types/reporte-disenadores";

export const prerender = false;

// =============================================
// CONFIGURACION
// =============================================

const PATRON_UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PARAMETROS_PERMITIDOS = new Set(["anio", "semestre_id", "detalle"]);

// =============================================
// RESPUESTA JSON
// =============================================

function responderJSON(
  contenido: RespuestaReporteDisenadores,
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
): FiltrosReporteDisenadores {
  const filtros: FiltrosReporteDisenadores = {};

  for (const clave of parametros.keys()) {
    if (
      !PARAMETROS_PERMITIDOS.has(clave) ||
      parametros.getAll(clave).length !== 1
    ) {
      throw new Error("FILTRO_REPORTE_DISENO_INVALIDO");
    }
  }

  const anio = parametros.get("anio");

  if (anio !== null && anio !== "todos") {
    if (!/^[1-9]\d{3}$/.test(anio)) {
      throw new Error("FILTRO_REPORTE_DISENO_INVALIDO");
    }

    filtros.anio = Number(anio);
  }

  const semestre = parametros.get("semestre_id");

  if (semestre !== null && semestre !== "todos") {
    if (!PATRON_UUID.test(semestre)) {
      throw new Error("FILTRO_REPORTE_DISENO_INVALIDO");
    }

    filtros.semestre_id = semestre.toLowerCase();
  }

  const detalle = parametros.get("detalle");

  if (detalle !== null) {
    if (detalle !== "1" || !filtros.semestre_id) {
      throw new Error("FILTRO_REPORTE_DISENO_INVALIDO");
    }
  }

  return filtros;
}

// =============================================
// CONSULTA GET
// =============================================

export const GET: APIRoute = async ({ url }) => {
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

  let filtros: FiltrosReporteDisenadores;

  try {
    filtros = obtenerFiltros(url.searchParams);
  } catch {
    return responderJSON(
      {
        ok: false,
        codigo: "FILTRO_REPORTE_DISENO_INVALIDO",
        mensaje: "Los filtros proporcionados no son válidos.",
      },
      400,
    );
  }

  try {
    // Importacion dinamica despues de validar acceso.

    const { obtenerReporteDisenadores, obtenerDetalleReporteDisenadores } =
      await import("../../../../services/reporte-disenadores.server");

    if (url.searchParams.get("detalle") === "1" && filtros.semestre_id) {
      const detalle = await obtenerDetalleReporteDisenadores(
        filtros.semestre_id,
        filtros,
      );

      if (!detalle) {
        return responderJSON(
          {
            ok: false,
            codigo: "SEMESTRE_REPORTE_DISENO_NO_ENCONTRADO",
            mensaje: "No se encontró el semestre seleccionado.",
          },
          404,
        );
      }

      return responderJSON({
        ok: true,
        mensaje: "Detalle obtenido correctamente.",
        detalle,
      });
    }

    const reporte = await obtenerReporteDisenadores(filtros);

    return responderJSON({
      ok: true,
      mensaje: "Reporte generado correctamente.",
      reporte,
    });
  } catch (error) {
    console.error("[REPORTE DISENADORES]", error);

    if (
      error instanceof Error &&
      [
        "DETALLE_REPORTE_DISENO_DESACTUALIZADO",
        "DETALLE_MONTO_EQUIPO_DESACTUALIZADO",
      ].includes(error.message)
    ) {
      return responderJSON(
        {
          ok: false,
          codigo: error.message,
          mensaje: "La información cambió. Actualice el reporte.",
        },
        409,
      );
    }

    return responderJSON(
      {
        ok: false,
        codigo: "ERROR_REPORTE_DISENADORES",
        mensaje: "No fue posible generar el reporte.",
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
