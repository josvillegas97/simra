import type {
  Desembolso,
  DetalleDesembolsos,
  RegistrarDesembolsoInput,
  RespuestaDesembolso,
} from "../types/desembolso";

// =============================================
// CONFIGURACION
// =============================================

const API_DESEMBOLSOS = "/api/desembolsos";

// =============================================
// ERROR DE COMUNICACION
// =============================================

export class ErrorApiDesembolso extends Error {
  public readonly status: number;

  constructor(mensaje: string, status: number) {
    super(mensaje);

    this.name = "ErrorApiDesembolso";

    this.status = status;
  }
}

// =============================================
// PROCESAR RESPUESTA
// =============================================

async function procesarRespuesta(
  response: Response,
): Promise<RespuestaDesembolso> {
  const contentType = response.headers.get("content-type") ?? "";

  if (!contentType.includes("application/json")) {
    throw new ErrorApiDesembolso(
      "El servidor devolvió una respuesta no válida.",

      response.status,
    );
  }

  let datos: unknown;

  try {
    datos = await response.json();
  } catch {
    throw new ErrorApiDesembolso(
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
    throw new ErrorApiDesembolso(
      "La estructura de la respuesta no es válida.",

      response.status,
    );
  }

  const resultado = datos as RespuestaDesembolso;

  if (!response.ok || !resultado.ok) {
    throw new ErrorApiDesembolso(
      resultado.mensaje,

      response.status,
    );
  }

  return resultado;
}

// =============================================
// CONSULTAR DETALLE E HISTORIAL
// =============================================

export async function consultarDetalleDesembolsos(
  remuneracionId: string,

  signal?: AbortSignal,
): Promise<DetalleDesembolsos> {
  const parametros = new URLSearchParams({
    remuneracion_id: remuneracionId,
  });

  const response = await fetch(
    `${API_DESEMBOLSOS}?${parametros.toString()}`,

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
    throw new ErrorApiDesembolso(
      "No se recibió el detalle de los desembolsos.",

      response.status,
    );
  }

  return resultado.detalle;
}

// =============================================
// CONSULTAR OPERACION ESPECIFICA
// =============================================

export async function consultarDesembolsoPorOperacion(
  operacionId: string,

  signal?: AbortSignal,
): Promise<Desembolso | null> {
  const parametros = new URLSearchParams({
    operacion_id: operacionId,
  });

  const response = await fetch(
    `${API_DESEMBOLSOS}?${parametros.toString()}`,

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

  try {
    const resultado = await procesarRespuesta(response);

    if (!resultado.desembolso) {
      throw new ErrorApiDesembolso(
        "No se recibió el desembolso solicitado.",

        response.status,
      );
    }

    return resultado.desembolso;
  } catch (error) {
    if (error instanceof ErrorApiDesembolso && error.status === 404) {
      return null;
    }

    throw error;
  }
}

// =============================================
// REGISTRAR PAGO
// =============================================

export async function ejecutarRegistroDesembolso(
  entrada: RegistrarDesembolsoInput,
): Promise<Desembolso> {
  const response = await fetch(
    API_DESEMBOLSOS,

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

  if (!resultado.desembolso) {
    throw new ErrorApiDesembolso(
      "No se recibió la confirmación del desembolso. Verifique la operación antes de volver a intentarlo.",

      response.status,
    );
  }

  return resultado.desembolso;
}
