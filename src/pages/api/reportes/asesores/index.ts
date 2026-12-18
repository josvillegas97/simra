import { entornoSimraDisponible } from "../../../../lib/entorno.server.ts";

import type { APIRoute } from "astro";

import type {
  FiltrosReporteAsesores,
  RespuestaReporteAsesores,
} from "../../../../types/reporte-asesores";

export const prerender = false;

// =============================================
// CONFIGURACION
// =============================================

const PATRON_UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PARAMETROS_PERMITIDOS = new Set([
  "anio",
  "semestre_id",
  "facultad_id",
  "escuela_id",
  "asesor_id",
  "estado_pago",
  "detalle",
]);

// =============================================
// RESPUESTA JSON
// =============================================

function responderJSON(
  contenido: RespuestaReporteAsesores,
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

function obtenerFiltros(parametros: URLSearchParams): FiltrosReporteAsesores {
  const filtros: FiltrosReporteAsesores = {};

  for (const clave of parametros.keys()) {
    if (
      !PARAMETROS_PERMITIDOS.has(clave) ||
      parametros.getAll(clave).length !== 1
    ) {
      throw new Error("FILTRO_REPORTE_ASESOR_INVALIDO");
    }
  }

  const anio = parametros.get("anio");

  if (anio !== null && anio !== "todos") {
    if (!/^[1-9]\d{3}$/.test(anio)) {
      throw new Error("FILTRO_REPORTE_ASESOR_INVALIDO");
    }

    filtros.anio = Number(anio);
  }

  const campos = [
    "semestre_id",
    "facultad_id",
    "escuela_id",
    "asesor_id",
  ] as const;

  for (const campo of campos) {
    const valor = parametros.get(campo);

    if (valor === null || valor === "todos") {
      continue;
    }

    if (!PATRON_UUID.test(valor)) {
      throw new Error("FILTRO_REPORTE_ASESOR_INVALIDO");
    }

    filtros[campo] = valor.toLowerCase();
  }

  const estado = parametros.get("estado_pago");

  if (estado !== null && estado !== "todos") {
    switch (estado) {
      case "sin_desembolso":
      case "parcial":
      case "pagado":
      case "sin_importe":
        filtros.estado_pago = estado;
        break;

      default:
        throw new Error("FILTRO_REPORTE_ASESOR_INVALIDO");
    }
  }

  const detalle = parametros.get("detalle");

  if (detalle !== null) {
    if (detalle !== "1" || !filtros.asesor_id) {
      throw new Error("FILTRO_REPORTE_ASESOR_INVALIDO");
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

  let filtros: FiltrosReporteAsesores;

  try {
    filtros = obtenerFiltros(url.searchParams);
  } catch {
    return responderJSON(
      {
        ok: false,
        codigo: "FILTRO_REPORTE_ASESOR_INVALIDO",
        mensaje: "Los filtros proporcionados no son válidos.",
      },
      400,
    );
  }

  try {
    // Importacion dinamica despues de validar el acceso.

    const { obtenerReporteAsesores, obtenerDetalleReporteAsesor } =
      await import("../../../../services/reporte-asesores.server");

    if (url.searchParams.get("detalle") === "1" && filtros.asesor_id) {
      const detalle = await obtenerDetalleReporteAsesor(
        filtros.asesor_id,
        filtros,
      );

      if (!detalle) {
        return responderJSON(
          {
            ok: false,
            codigo: "ASESOR_REPORTE_NO_ENCONTRADO",
            mensaje: "No existen servicios para la selección.",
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

    const reporte = await obtenerReporteAsesores(filtros);

    return responderJSON({
      ok: true,
      mensaje: "Reporte generado correctamente.",
      reporte,
    });
  } catch (error) {
    console.error("[REPORTE ASESORES]", error);

    if (
      error instanceof Error &&
      error.message === "DETALLE_REPORTE_ASESOR_DESACTUALIZADO"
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
        codigo: "ERROR_REPORTE_ASESORES",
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
