import type {
  CrearRemuneracionInput,
  ActualizarRemuneracionInput,
  ActualizarEstadoRemuneracionInput,
  RespuestaRemuneracion,
  RemuneracionDetalle,
  Remuneracion,
} from "../types/remuneracion";

// =============================================
// CONFIGURACION
// =============================================

const API_REMUNERACIONES = "/api/remuneraciones";

// =============================================
// OPERACIONES PERMITIDAS
// =============================================

export type OperacionRemuneracion =
  | ({
      accion: "crear";
    } & CrearRemuneracionInput)
  | ({
      accion: "actualizar";
    } & ActualizarRemuneracionInput)
  | ({
      accion: "actualizar_estado";
    } & ActualizarEstadoRemuneracionInput);

// =============================================
// ERROR DE COMUNICACION
// =============================================

export class ErrorApiRemuneracion extends Error {
  public readonly status: number;

  constructor(mensaje: string, status: number) {
    super(mensaje);

    this.name = "ErrorApiRemuneracion";

    this.status = status;
  }
}

// =============================================
// PROCESAR RESPUESTA DE LA API
// =============================================

async function procesarRespuesta(
  response: Response,
): Promise<RespuestaRemuneracion> {
  const contentType = response.headers.get("content-type") ?? "";

  if (!contentType.includes("application/json")) {
    throw new ErrorApiRemuneracion(
      "El servidor devolvió una respuesta no válida.",

      response.status,
    );
  }

  let datos: unknown;

  try {
    datos = await response.json();
  } catch {
    throw new ErrorApiRemuneracion(
      "No se pudo interpretar la respuesta del servidor.",

      response.status,
    );
  }

  if (
    typeof datos !== "object" ||
    datos === null ||
    !("ok" in datos) ||
    typeof datos.ok !== "boolean" ||
    !("mensaje" in datos) ||
    typeof datos.mensaje !== "string"
  ) {
    throw new ErrorApiRemuneracion(
      "La estructura de la respuesta no es válida.",

      response.status,
    );
  }

  const resultado = datos as RespuestaRemuneracion;

  if (!response.ok || !resultado.ok) {
    throw new ErrorApiRemuneracion(
      resultado.mensaje,

      response.status,
    );
  }

  return resultado;
}

// =============================================
// CONSULTAR DETALLE
// =============================================

export async function consultarDetalleRemuneracion(
  trabajoId: string,

  signal?: AbortSignal,
): Promise<RemuneracionDetalle> {
  const parametros = new URLSearchParams({
    trabajo_id: trabajoId,
  });

  const response = await fetch(
    `${API_REMUNERACIONES}?${parametros.toString()}`,

    {
      method: "GET",

      credentials: "same-origin",

      cache: "no-store",

      headers: {
        Accept: "application/json",
      },

      signal,
    },
  );

  const resultado = await procesarRespuesta(response);

  if (!resultado.detalle) {
    throw new ErrorApiRemuneracion(
      "El servidor no devolvió el detalle de la remuneración.",

      response.status,
    );
  }

  return resultado.detalle;
}

// =============================================
// EJECUTAR OPERACION
// =============================================

export async function ejecutarOperacionRemuneracion(
  operacion: OperacionRemuneracion,
): Promise<Remuneracion> {
  const response = await fetch(
    API_REMUNERACIONES,

    {
      method: "POST",

      credentials: "same-origin",

      cache: "no-store",

      headers: {
        "Content-Type": "application/json",

        Accept: "application/json",
      },

      body: JSON.stringify(operacion),
    },
  );

  const resultado = await procesarRespuesta(response);

  if (!resultado.remuneracion) {
    throw new ErrorApiRemuneracion(
      "El servidor no devolvió la remuneración. Consulte su estado antes de repetir la operación.",

      response.status,
    );
  }

  return resultado.remuneracion;
}
