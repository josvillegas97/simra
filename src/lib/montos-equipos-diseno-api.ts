import type {
  CrearMontoEquipoDisenoInput,
  ActualizarMontoEquipoDisenoInput,
  EquiposDisenoSemestral,
  DetalleMontoEquipoDiseno,
  RespuestaMontoEquipoDiseno,
} from "../types/monto-equipo-diseno";

import { normalizarMontoEquipoDiseno } from "../utils/montos-equipos-diseno";

// =============================================
// CONFIGURACION
// =============================================

const API_MONTOS_EQUIPOS = "/api/montos-equipos-diseno";

// =============================================
// OPERACIONES DISPONIBLES
// =============================================

export type OperacionMontoEquipoDiseno =
  | ({ accion: "crear" } & CrearMontoEquipoDisenoInput)
  | ({ accion: "actualizar" } & ActualizarMontoEquipoDisenoInput);

// =============================================
// ERROR DE COMUNICACION
// =============================================

export class ErrorApiMontoEquipoDiseno extends Error {
  public readonly status: number;

  public readonly codigo: string | null;

  constructor(mensaje: string, status: number, codigo: string | null = null) {
    super(mensaje);

    this.name = "ErrorApiMontoEquipoDiseno";

    this.status = status;

    this.codigo = codigo;
  }
}

// =============================================
// PROCESAR RESPUESTA
// =============================================

async function procesarRespuesta(
  response: Response,
): Promise<RespuestaMontoEquipoDiseno> {
  const contentType = response.headers.get("content-type") ?? "";

  if (!contentType.includes("application/json")) {
    throw new ErrorApiMontoEquipoDiseno(
      "El servidor devolvió una respuesta no válida.",
      response.status,
    );
  }

  let datos: unknown;

  try {
    datos = await response.json();
  } catch {
    throw new ErrorApiMontoEquipoDiseno(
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
    throw new ErrorApiMontoEquipoDiseno(
      "La estructura de la respuesta no es válida.",
      response.status,
    );
  }

  const resultado = datos as RespuestaMontoEquipoDiseno;

  if (!response.ok || !resultado.ok) {
    throw new ErrorApiMontoEquipoDiseno(
      resultado.mensaje,

      response.status,

      typeof resultado.codigo === "string" ? resultado.codigo : null,
    );
  }

  return resultado;
}

// =============================================
// CONSULTAS GET
// =============================================

async function consultar(
  accion: "listar" | "detalle",
  id?: string,
  signal?: AbortSignal,
): Promise<RespuestaMontoEquipoDiseno> {
  const parametros = new URLSearchParams({
    accion,
  });

  if (id !== undefined) {
    parametros.set("id", id);
  }

  const response = await fetch(
    `${API_MONTOS_EQUIPOS}?${parametros.toString()}`,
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

  return procesarRespuesta(response);
}

// =============================================
// CONSULTAR CONFIGURACIONES SEMESTRALES
// =============================================

export async function consultarEquiposDisenoSemestrales(
  signal?: AbortSignal,
): Promise<EquiposDisenoSemestral[]> {
  const resultado = await consultar("listar", undefined, signal);

  if (!Array.isArray(resultado.semestres)) {
    throw new ErrorApiMontoEquipoDiseno(
      "No se recibieron las configuraciones económicas.",
      200,
    );
  }

  return resultado.semestres;
}

// =============================================
// CONSULTAR DETALLE ECONOMICO
// =============================================

export async function consultarDetalleMontoEquipoDiseno(
  montoEquipoId: string,
  signal?: AbortSignal,
): Promise<DetalleMontoEquipoDiseno> {
  const resultado = await consultar("detalle", montoEquipoId, signal);

  if (
    !resultado.detalle ||
    resultado.detalle.id !== montoEquipoId ||
    !Array.isArray(resultado.detalle.historial)
  ) {
    throw new ErrorApiMontoEquipoDiseno(
      "No se recibió el detalle económico solicitado.",
      200,
    );
  }

  return resultado.detalle;
}

// =============================================
// EJECUTAR OPERACIONES ECONOMICAS
// =============================================

export async function ejecutarOperacionMontoEquipoDiseno(
  entrada: OperacionMontoEquipoDiseno,
): Promise<RespuestaMontoEquipoDiseno> {
  const response = await fetch(API_MONTOS_EQUIPOS, {
    method: "POST",

    credentials: "same-origin",

    cache: "no-store",

    headers: {
      "Content-Type": "application/json",

      Accept: "application/json",
    },

    body: JSON.stringify(entrada),
  });

  const resultado = await procesarRespuesta(response);

  const monto = resultado.monto;

  let confirmado = false;

  if (monto?.id) {
    const importeEsperado = normalizarMontoEquipoDiseno(entrada.monto_asignado);

    const mismoContenido =
      monto.monto_asignado === importeEsperado &&
      monto.observacion === entrada.observacion.trim();

    if (entrada.accion === "crear") {
      confirmado =
        mismoContenido &&
        monto.semestre_id === entrada.semestre_id &&
        monto.concepto === entrada.concepto;
    } else {
      confirmado =
        mismoContenido &&
        monto.id === entrada.monto_equipo_id &&
        monto.updated_at !== entrada.updated_at_esperado;
    }
  }

  if (!confirmado) {
    throw new ErrorApiMontoEquipoDiseno(
      "No se pudo confirmar la operación. Consulte nuevamente la información antes de reintentar.",
      response.status,
    );
  }

  return resultado;
}
