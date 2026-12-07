import type {
  Asesor,
  ServicioAsesorResumen,
  ServicioAsesorDetalle,
  DesembolsoAsesor,
  CrearAsesorInput,
  ActualizarAsesorInput,
  CrearServiciosAsesorMasivoInput,
  ActualizarServicioAsesorInput,
  RegistrarDesembolsoAsesorInput,
  RespuestaAsesor,
  RegistrarDesembolsoAsesorAgrupadoInput,
  DesembolsoAsesorAgrupado,
  OperacionServiciosAsesor,
  ResolucionOperacionAsesor,
} from "../types/asesor";

// =============================================
// CONFIGURACION
// =============================================

const API_ASESORES = "/api/asesores";

// =============================================
// CATALOGOS PARA FORMULARIOS
// =============================================

export interface DocenteDisponibleAsesor {
  id: string;

  nombres: string;

  apellidos: string;

  nombre_completo: string;

  registrado_como_asesor: boolean;
}

export interface CatalogosAsesores {
  asesores: Asesor[];

  docentes: DocenteDisponibleAsesor[];

  semestres: {
    id: string;
    codigo: string;
  }[];

  facultades: {
    id: string;
    nombre: string;
  }[];

  escuelas: {
    id: string;
    nombre: string;
    facultad_id: string;
  }[];
}

interface RespuestaCatalogosAsesores extends RespuestaAsesor {
  catalogos?: CatalogosAsesores;
}

interface RespuestaServiciosAsesores extends RespuestaAsesor {
  servicios?: ServicioAsesorResumen[];
}

// =============================================
// OPERACIONES DISPONIBLES
// =============================================

export type OperacionAsesor =
  | ({ accion: "crear_asesor" } & CrearAsesorInput)
  | ({ accion: "actualizar_asesor" } & ActualizarAsesorInput)
  | ({ accion: "crear_servicios_masivo" } & CrearServiciosAsesorMasivoInput)
  | ({ accion: "actualizar_servicio" } & ActualizarServicioAsesorInput)
  | ({ accion: "registrar_desembolso" } & RegistrarDesembolsoAsesorInput)
  | ({
      accion: "registrar_desembolso_agrupado";
    } & RegistrarDesembolsoAsesorAgrupadoInput);

// =============================================
// ERROR DE COMUNICACION
// =============================================

export class ErrorApiAsesor extends Error {
  public readonly status: number;
  public readonly codigo: string | null;

  constructor(mensaje: string, status: number, codigo: string | null = null) {
    super(mensaje);

    this.name = "ErrorApiAsesor";
    this.status = status;
    this.codigo = codigo;
  }
}

// =============================================
// PROCESAR RESPUESTA
// =============================================

async function procesarRespuesta<T extends RespuestaAsesor>(
  response: Response,
): Promise<T> {
  const contentType = response.headers.get("content-type") ?? "";

  if (!contentType.includes("application/json")) {
    throw new ErrorApiAsesor(
      "El servidor devolvió una respuesta no válida.",
      response.status,
    );
  }

  let datos: unknown;

  try {
    datos = await response.json();
  } catch {
    throw new ErrorApiAsesor(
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
    throw new ErrorApiAsesor(
      "La estructura de la respuesta no es válida.",
      response.status,
    );
  }

  const resultado = datos as T;

  if (!response.ok || !resultado.ok) {
    throw new ErrorApiAsesor(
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

async function consultar<T extends RespuestaAsesor>(
  accion: string,
  id?: string,
  signal?: AbortSignal,
): Promise<T> {
  const parametros = new URLSearchParams({
    accion,
  });

  if (id !== undefined) {
    parametros.set("id", id);
  }

  const response = await fetch(
    `${API_ASESORES}?${parametros.toString()}`,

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

  return procesarRespuesta<T>(response);
}

// =============================================
// CONSULTAR CATALOGOS
// =============================================

export async function consultarCatalogosAsesores(
  signal?: AbortSignal,
): Promise<CatalogosAsesores> {
  const resultado = await consultar<RespuestaCatalogosAsesores>(
    "catalogos",
    undefined,
    signal,
  );

  if (
    !resultado.catalogos ||
    !Array.isArray(resultado.catalogos.asesores) ||
    !Array.isArray(resultado.catalogos.docentes) ||
    !Array.isArray(resultado.catalogos.semestres) ||
    !Array.isArray(resultado.catalogos.facultades) ||
    !Array.isArray(resultado.catalogos.escuelas)
  ) {
    throw new ErrorApiAsesor("No se recibieron los catálogos requeridos.", 200);
  }

  return resultado.catalogos;
}

// =============================================
// CONSULTAR SERVICIOS
// =============================================

export async function consultarServiciosAsesores(
  signal?: AbortSignal,
): Promise<ServicioAsesorResumen[]> {
  const resultado = await consultar<RespuestaServiciosAsesores>(
    "servicios",
    undefined,
    signal,
  );

  if (!Array.isArray(resultado.servicios)) {
    throw new ErrorApiAsesor(
      "No se recibieron los servicios de asesoría.",
      200,
    );
  }

  return resultado.servicios;
}

// =============================================
// CONSULTAR ASESOR
// =============================================

export async function consultarAsesor(
  asesorId: string,
  signal?: AbortSignal,
): Promise<Asesor> {
  const resultado = await consultar<RespuestaAsesor>(
    "asesor",
    asesorId,
    signal,
  );

  if (!resultado.asesor) {
    throw new ErrorApiAsesor("No se recibió la información del asesor.", 200);
  }

  return resultado.asesor;
}

// =============================================
// CONSULTAR DETALLE DE SERVICIO
// =============================================

export async function consultarDetalleServicioAsesor(
  servicioId: string,
  signal?: AbortSignal,
): Promise<ServicioAsesorDetalle> {
  const resultado = await consultar<RespuestaAsesor>(
    "detalle",
    servicioId,
    signal,
  );

  if (!resultado.detalle) {
    throw new ErrorApiAsesor("No se recibió el detalle de la asesoría.", 200);
  }

  return resultado.detalle;
}

// =============================================
// CONSULTAR DESEMBOLSO POR OPERACION
// =============================================

export async function consultarDesembolsoAsesorPorOperacion(
  operacionId: string,
  signal?: AbortSignal,
): Promise<DesembolsoAsesor | null> {
  try {
    const resultado = await consultar<RespuestaAsesor>(
      "operacion",
      operacionId,
      signal,
    );

    if (!resultado.desembolso) {
      throw new ErrorApiAsesor("No se recibió el desembolso solicitado.", 200);
    }

    return resultado.desembolso;
  } catch (error) {
    if (error instanceof ErrorApiAsesor && error.status === 404) {
      return null;
    }

    throw error;
  }
}

// =============================================
// EJECUTAR OPERACIONES
// =============================================

export async function ejecutarOperacionAsesor(
  entrada: OperacionAsesor,
): Promise<RespuestaAsesor> {
  const response = await fetch(
    API_ASESORES,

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

  const resultado = await procesarRespuesta<RespuestaAsesor>(response);

  let confirmado = false;

  switch (entrada.accion) {
    case "crear_asesor":

    case "actualizar_asesor":
      confirmado = Boolean(resultado.asesor?.id);

      break;

    case "actualizar_servicio":
      confirmado = Boolean(resultado.servicio?.id);

      break;

    case "crear_servicios_masivo":
      confirmado =
        Array.isArray(resultado.servicios_ids) &&
        resultado.servicios_ids.length === entrada.servicios.length;

      break;

    case "registrar_desembolso":
      confirmado = Boolean(
        resultado.desembolso?.id &&
        resultado.desembolso.operacion_id === entrada.operacion_id,
      );

      break;

    case "registrar_desembolso_agrupado":
      confirmado = Boolean(
        resultado.desembolso_agrupado?.id &&
        resultado.desembolso_agrupado.id === entrada.operacion_id,
      );

      break;
  }

  if (!confirmado) {
    throw new ErrorApiAsesor(
      "No se pudo confirmar el resultado. Consulte la información antes de volver a registrar.",
      response.status,
    );
  }

  return resultado;
}

// =============================================
// RECUPERAR OPERACION DE SERVICIOS
// =============================================

export async function consultarOperacionServiciosAsesor(
  operacionId: string,
  signal?: AbortSignal,
): Promise<OperacionServiciosAsesor | null> {
  try {
    const resultado = await consultar<RespuestaAsesor>(
      "operacion_servicios",
      operacionId,
      signal,
    );

    if (!resultado.operacion_servicios) {
      throw new ErrorApiAsesor("No se recibió la operación solicitada.", 200);
    }

    return resultado.operacion_servicios;
  } catch (error) {
    if (error instanceof ErrorApiAsesor && error.status === 404) {
      return null;
    }

    throw error;
  }
}

// =============================================
// RECUPERAR DESEMBOLSO AGRUPADO
// =============================================

export async function consultarDesembolsoAsesorAgrupado(
  operacionId: string,
  signal?: AbortSignal,
): Promise<DesembolsoAsesorAgrupado | null> {
  try {
    const resultado = await consultar<RespuestaAsesor>(
      "operacion_desembolso_agrupado",
      operacionId,
      signal,
    );

    if (!resultado.desembolso_agrupado) {
      throw new ErrorApiAsesor("No se recibió el desembolso agrupado.", 200);
    }

    return resultado.desembolso_agrupado;
  } catch (error) {
    if (error instanceof ErrorApiAsesor && error.status === 404) {
      return null;
    }

    throw error;
  }
}

// =============================================
// CANCELAR OPERACION PENDIENTE
// =============================================

export async function cancelarOperacionPendienteAsesor(
  operacionId: string,
): Promise<ResolucionOperacionAsesor> {
  const response = await fetch(API_ASESORES, {
    method: "POST",

    credentials: "same-origin",

    cache: "no-store",

    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },

    body: JSON.stringify({
      accion: "cancelar_operacion",
      operacion_id: operacionId,
    }),
  });

  const resultado = await procesarRespuesta<RespuestaAsesor>(response);

  const resolucion = resultado.resolucion_operacion;

  if (
    !resolucion ||
    resolucion.operacion_id !== operacionId ||
    (resolucion.estado !== "cancelada" && resolucion.estado !== "registrada")
  ) {
    throw new ErrorApiAsesor(
      "No se pudo confirmar la cancelación de la operación.",
      response.status,
    );
  }

  return resolucion;
}
