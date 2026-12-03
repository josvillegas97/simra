import type {
  CursoCostoConsulta,
  MaterialCostoAsignado,
} from "../types/costo-curso";

// =============================================
// RESPUESTA DE CONSULTA INDIVIDUAL
// =============================================

export interface RespuestaDetalleCostoCurso {
  ok: true;
  mensaje: string;
  detalle: CursoCostoConsulta;
  materiales: MaterialCostoAsignado[];
}

interface RespuestaErrorCostoCurso {
  ok: false;
  mensaje: string;
}

// =============================================
// CONSULTAR DETALLE ECONÓMICO
// =============================================

export async function consultarDetalleCostoCurso(
  cursoSemestreId: string,
  signal?: AbortSignal,
): Promise<RespuestaDetalleCostoCurso> {
  const parametros = new URLSearchParams({
    curso_semestre_id: cursoSemestreId,
  });

  const respuesta = await fetch(`/api/costos-cursos?${parametros.toString()}`, {
    method: "GET",

    headers: {
      Accept: "application/json",
    },

    credentials: "same-origin",

    cache: "no-store",

    signal,
  });

  let resultado: RespuestaDetalleCostoCurso | RespuestaErrorCostoCurso;

  try {
    resultado = await respuesta.json();
  } catch (error) {
    if (signal?.aborted) {
      throw error;
    }

    throw new Error("No se pudo interpretar la respuesta del servidor.");
  }

  if (!resultado || typeof resultado !== "object") {
    throw new Error("La respuesta del servidor no es válida.");
  }

  if (!respuesta.ok || resultado.ok !== true) {
    throw new Error(
      resultado.mensaje || "No se pudo consultar el costo económico.",
    );
  }

  // Verificar correspondencia del curso solicitado.

  if (
    !resultado.detalle ||
    resultado.detalle.curso_semestre_id !== cursoSemestreId.toLowerCase() ||
    !Array.isArray(resultado.materiales)
  ) {
    throw new Error(
      "La información recibida no corresponde " + "al curso solicitado.",
    );
  }

  return resultado;
}
