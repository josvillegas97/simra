import type {
  CrearTrabajoRealizadoInput,
  ActualizarTrabajoRealizadoInput,
  EliminarTrabajoRealizadoInput,
  RespuestaTrabajoRealizado,
  AsignacionTrabajoDetalle,
} from "../types/trabajo-realizado";

// =============================================
// OPERACIONES DISPONIBLES
// =============================================

export type OperacionTrabajoRealizado =
  | ({
      accion: "crear";
    } & CrearTrabajoRealizadoInput)
  | ({
      accion: "actualizar";
    } & ActualizarTrabajoRealizadoInput)
  | ({
      accion: "eliminar";
    } & EliminarTrabajoRealizadoInput);

// =============================================
// RUTA DE LA API
// =============================================

const API_TRABAJOS_REALIZADOS = "/api/trabajos-realizados";

// =============================================
// INTERPRETAR RESPUESTA DE LA API
// =============================================

async function interpretarRespuestaTrabajo(
  respuesta: Response,
): Promise<RespuestaTrabajoRealizado> {
  let resultado: RespuestaTrabajoRealizado;

  try {
    resultado = await respuesta.json();
  } catch {
    throw new Error("No se pudo interpretar la respuesta del servidor.");
  }

  if (
    resultado === null ||
    typeof resultado !== "object" ||
    typeof resultado.ok !== "boolean"
  ) {
    throw new Error("La respuesta del servidor no es válida.");
  }

  if (!respuesta.ok || !resultado.ok) {
    throw new Error(resultado.mensaje || "No se pudo completar la operación.");
  }

  return resultado;
}

// =============================================
// CONSULTAR DETALLE DE TRABAJOS
// =============================================

export async function consultarDetalleTrabajoAsignacion(
  asignacionId: string,
  signal?: AbortSignal,
): Promise<AsignacionTrabajoDetalle> {
  const parametros = new URLSearchParams({
    asignacion_id: asignacionId,
  });

  const respuesta = await fetch(
    `${API_TRABAJOS_REALIZADOS}?${parametros.toString()}`,

    {
      method: "GET",

      credentials: "same-origin",

      cache: "no-store",

      signal,

      headers: {
        Accept: "application/json",
      },
    },
  );

  const resultado = await interpretarRespuestaTrabajo(respuesta);

  if (!resultado.detalle) {
    throw new Error("No se recibió el detalle de la asignación.");
  }

  return resultado.detalle;
}

// =============================================
// EJECUTAR OPERACIONES DE ESCRITURA
// =============================================

export async function ejecutarOperacionTrabajoRealizado(
  operacion: OperacionTrabajoRealizado,
): Promise<RespuestaTrabajoRealizado> {
  const respuesta = await fetch(
    API_TRABAJOS_REALIZADOS,

    {
      method: "POST",

      credentials: "same-origin",

      headers: {
        "Content-Type": "application/json",

        Accept: "application/json",
      },

      body: JSON.stringify(operacion),
    },
  );

  return interpretarRespuestaTrabajo(respuesta);
}
