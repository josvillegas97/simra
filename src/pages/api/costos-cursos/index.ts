import { entornoSimraDisponible } from "../../../lib/entorno.server.ts";

import type { APIRoute } from "astro";

export const prerender = false;

const patronUUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// =============================================
// RESPUESTAS DE LA API
// =============================================

function responder(datos: Record<string, unknown>, estado = 200) {
  return new Response(JSON.stringify(datos), {
    status: estado,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function responderError(mensaje: string, estado = 400) {
  return responder(
    {
      ok: false,
      mensaje,
    },
    estado,
  );
}

// =============================================
// CONSULTAR DETALLE ECONÓMICO INDIVIDUAL
// =============================================

export const GET: APIRoute = async ({ request, url }) => {
  if (!entornoSimraDisponible) {
    return responderError("Acceso no disponible.", 403);
  }

  // Rechazar consultas explícitamente externas.

  const origen = request.headers.get("Origin");
  const sitio = request.headers.get("Sec-Fetch-Site");

  if (
    (origen && origen !== url.origin) ||
    sitio === "cross-site" ||
    sitio === "same-site"
  ) {
    return responderError("Origen de solicitud no permitido.", 403);
  }

  // Validar identificador del curso.

  const cursoSemestreId =
    url.searchParams.get("curso_semestre_id")?.trim().toLowerCase() || "";

  if (!patronUUID.test(cursoSemestreId)) {
    return responderError("El identificador del curso no es válido.");
  }

  try {
    const { listarCostosDesdeAsignaciones } =
      await import("../../../services/costos-cursos.server");

    const cursos = await listarCostosDesdeAsignaciones(cursoSemestreId);

    const detalle = cursos[0];

    if (!detalle) {
      return responderError("El curso seleccionado no existe.", 404);
    }

    return responder({
      ok: true,
      mensaje: "Información económica recuperada.",
      detalle,
      materiales: detalle.materiales,
    });
  } catch (error) {
    const informacion = error as {
      code?: string;
      message?: string;
    };

    if (informacion.message === "No se encontró el curso por semestre.") {
      return responderError("El curso seleccionado no existe.", 404);
    }

    console.error("[SIMRA - API de costos económicos]", {
      codigo: informacion.code,
      mensaje: informacion.message,
    });

    return responderError(
      "No se pudo recuperar la información económica del curso.",
      500,
    );
  }
};
