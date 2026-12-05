import type {
  Presupuesto,
  PresupuestoDetalle,
  CrearPresupuestoInput,
  ActualizarPresupuestoInput,
  RespuestaPresupuesto,
} from "../types/presupuesto";

// =============================================
// CONFIGURACION
// =============================================

const API_PRESUPUESTOS = "/api/presupuestos";

// =============================================
// OPERACIONES DISPONIBLES
// =============================================

export type OperacionPresupuesto =
  | ({ accion: "crear" } & CrearPresupuestoInput)
  | ({ accion: "actualizar" } & ActualizarPresupuestoInput);

// =============================================
// ERROR API
// =============================================

export class ErrorApiPresupuesto extends Error {
  public readonly status: number;

  constructor(
    mensaje: string,

    status: number,
  ) {
    super(mensaje);

    this.name = "ErrorApiPresupuesto";

    this.status = status;
  }
}

// =============================================
// PROCESAR RESPUESTA
// =============================================

async function procesarRespuesta(
  response: Response,
): Promise<RespuestaPresupuesto> {
  const contentType = response.headers.get("content-type") ?? "";

  if (!contentType.includes("application/json")) {
    throw new ErrorApiPresupuesto(
      "El servidor devolvió una respuesta no válida.",

      response.status,
    );
  }

  let datos: unknown;

  try {
    datos = await response.json();
  } catch {
    throw new ErrorApiPresupuesto(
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
    throw new ErrorApiPresupuesto(
      "La estructura de la respuesta no es válida.",

      response.status,
    );
  }

  const resultado = datos as RespuestaPresupuesto;

  if (!response.ok || !resultado.ok) {
    throw new ErrorApiPresupuesto(
      resultado.mensaje,

      response.status,
    );
  }

  return resultado;
}

// =============================================
// CONSULTAR DETALLE PRESUPUESTARIO
// =============================================

export async function consultarDetallePresupuesto(
  semestreId: string,

  signal?: AbortSignal,
): Promise<PresupuestoDetalle> {
  const parametros = new URLSearchParams({
    semestre_id: semestreId,
  });

  const response = await fetch(
    `${API_PRESUPUESTOS}?${parametros.toString()}`,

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
    throw new ErrorApiPresupuesto(
      "No se recibió el detalle presupuestario.",

      response.status,
    );
  }

  return resultado.detalle;
}

// =============================================
// EJECUTAR OPERACION PRESUPUESTARIA
// =============================================

export async function ejecutarOperacionPresupuesto(
  entrada: OperacionPresupuesto,
): Promise<Presupuesto> {
  const response = await fetch(
    API_PRESUPUESTOS,

    {
      method: "POST",

      credentials: "same-origin",

      cache: "no-store",

      headers: {
        "Content-Type": "application/json",

        Accept: "application/json",
      },

      body: JSON.stringify(entrada),
    },
  );

  const resultado = await procesarRespuesta(response);

  if (!resultado.presupuesto) {
    throw new ErrorApiPresupuesto(
      "No se recibió la confirmación del presupuesto. Consulte nuevamente la información.",

      response.status,
    );
  }

  return resultado.presupuesto;
}
