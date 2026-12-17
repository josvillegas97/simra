// =====================================================
// SIMRA - MONITOREO ACADEMICO
// ETAPA 31.3.5 - UTILIDADES API
// MIGRACION 051
// =====================================================

import {
  ErrorMonitoreo,
  verificarEntornoMonitoreo,
} from "../services/monitoreo-base.server.ts";

import { ErrorCatalogoMonitoreo } from "../services/monitoreo-catalogos.server.ts";

import { esObjetoMonitoreo, esVersionMonitoreo } from "./monitoreo.ts";

import { esUUIDMonitoreo } from "./monitoreo-catalogos.ts";

// =====================================================
// 1. CONFIGURACION
// =====================================================

const MAXIMO_BYTES_SOLICITUD = 65536;

type DatosSolicitud = Record<string, unknown>;

// =====================================================
// 2. RESPUESTAS JSON
// =====================================================

export function responderMonitoreo(
  datos: Record<string, unknown>,
  estado = 200,
): Response {
  return new Response(JSON.stringify(datos), {
    status: estado,

    headers: {
      "Content-Type": "application/json; charset=utf-8",

      "Cache-Control": "no-store, max-age=0",

      "X-Content-Type-Options": "nosniff",
    },
  });
}

// =====================================================
// 3. RESPUESTAS CORRECTAS
// =====================================================

export function responderExitoMonitoreo<T>(
  datos: T,
  mensaje = "Operación realizada correctamente.",
  estado = 200,
): Response {
  return responderMonitoreo(
    {
      ok: true,
      mensaje,
      datos,
    },
    estado,
  );
}

// =====================================================
// 4. RESPUESTAS DE ERROR
// =====================================================

export function responderErrorMonitoreo(
  codigo: string,
  mensaje: string,
  estado = 400,
  errores: Record<string, string> = {},
): Response {
  return responderMonitoreo(
    {
      ok: false,
      codigo,
      mensaje,
      errores,
    },
    estado,
  );
}

// =====================================================
// 5. PROTECCION DEL ENTORNO
// =====================================================

export function protegerAPIMonitoreo(): void {
  verificarEntornoMonitoreo();
}

// =====================================================
// 6. PROTECCION DE SOLICITUDES DE ESCRITURA
// =====================================================

export function protegerEscrituraMonitoreo(request: Request, url: URL): void {
  protegerAPIMonitoreo();

  if (request.headers.get("Origin") !== url.origin) {
    throw new ErrorMonitoreo(
      "ORIGEN_NO_PERMITIDO",
      "El origen de la solicitud no está permitido.",
    );
  }

  const tipoContenido = (request.headers.get("Content-Type") ?? "")
    .split(";")[0]!
    .trim()
    .toLowerCase();

  if (tipoContenido !== "application/json") {
    throw new ErrorMonitoreo(
      "FORMATO_NO_PERMITIDO",
      "La solicitud debe utilizar formato JSON.",
    );
  }

  const longitud = request.headers.get("Content-Length");

  if (longitud !== null) {
    const bytes = Number(longitud);

    if (!Number.isSafeInteger(bytes) || bytes < 0) {
      throw new ErrorMonitoreo(
        "SOLICITUD_INVALIDA",
        "La longitud de la solicitud no es válida.",
      );
    }

    if (bytes > MAXIMO_BYTES_SOLICITUD) {
      throw new ErrorMonitoreo(
        "SOLICITUD_DEMASIADO_GRANDE",
        "La solicitud supera el tamaño permitido.",
      );
    }
  }
}

// =====================================================
// 7. LEER CUERPO JSON CON LIMITE DE TAMANO
// =====================================================

export async function leerSolicitudMonitoreo(
  request: Request,
  url: URL,
): Promise<DatosSolicitud> {
  protegerEscrituraMonitoreo(request, url);

  if (!request.body) {
    throw new ErrorMonitoreo(
      "SOLICITUD_INVALIDA",
      "La solicitud no contiene datos.",
    );
  }

  const lector = request.body.getReader();

  const decodificador = new TextDecoder("utf-8", { fatal: true });

  let totalBytes = 0;
  let contenido = "";

  try {
    while (true) {
      const { done, value } = await lector.read();

      if (done) {
        break;
      }

      totalBytes += value.byteLength;

      if (totalBytes > MAXIMO_BYTES_SOLICITUD) {
        await lector.cancel();

        throw new ErrorMonitoreo(
          "SOLICITUD_DEMASIADO_GRANDE",
          "La solicitud supera el tamaño permitido.",
        );
      }

      contenido += decodificador.decode(value, { stream: true });
    }

    contenido += decodificador.decode();
  } catch (error) {
    if (error instanceof ErrorMonitoreo) {
      throw error;
    }

    throw new ErrorMonitoreo(
      "SOLICITUD_INVALIDA",
      "No fue posible leer la solicitud.",
    );
  } finally {
    lector.releaseLock();
  }

  let datos: unknown;

  try {
    datos = JSON.parse(contenido);
  } catch {
    throw new ErrorMonitoreo(
      "JSON_INVALIDO",
      "No fue posible interpretar los datos enviados.",
    );
  }

  if (!esObjetoMonitoreo(datos)) {
    throw new ErrorMonitoreo(
      "SOLICITUD_INVALIDA",
      "Los datos enviados no son válidos.",
    );
  }

  return datos;
}

// =====================================================
// 8. VALIDAR CAMPOS DE LA SOLICITUD
// =====================================================

export function validarCamposSolicitudMonitoreo(
  datos: DatosSolicitud,
  permitidos: readonly string[],
  obligatorios: readonly string[] = [],
): void {
  const errores: Record<string, string> = Object.create(null);

  for (const campo of Object.keys(datos)) {
    if (!permitidos.includes(campo)) {
      errores[campo] = "Este campo no está permitido.";
    }
  }

  for (const campo of obligatorios) {
    if (!Object.prototype.hasOwnProperty.call(datos, campo)) {
      errores[campo] = "Este campo es obligatorio.";
    }
  }

  if (Object.keys(errores).length > 0) {
    throw new ErrorMonitoreo(
      "DATOS_INVALIDOS",
      "Revise los datos enviados.",
      errores,
    );
  }
}

// =====================================================
// 9. VALIDAR IDENTIFICADOR
// =====================================================

export function obtenerIdSolicitudMonitoreo(
  valor: unknown,
  campo = "id",
): string {
  if (!esUUIDMonitoreo(valor)) {
    throw new ErrorMonitoreo("ID_INVALIDO", "El identificador no es válido.", {
      [campo]: "Identificador no válido.",
    });
  }

  return valor;
}

// =====================================================
// 10. VALIDAR VERSION
// =====================================================

export function obtenerVersionSolicitudMonitoreo(valor: unknown): string {
  if (!esVersionMonitoreo(valor)) {
    throw new ErrorMonitoreo(
      "VERSION_INVALIDA",
      "La versión del registro no es válida.",
      {
        updated_at: "Actualice la información antes de continuar.",
      },
    );
  }

  // Conservar los microsegundos de PostgreSQL.

  return valor;
}

// =====================================================
// 11. VALIDAR PARAMETROS BOOLEANOS
// =====================================================

export function obtenerBooleanoConsultaMonitoreo(
  valor: string | null,
  campo: string,
): boolean | undefined {
  if (valor === null) {
    return undefined;
  }

  if (valor === "true") {
    return true;
  }

  if (valor === "false") {
    return false;
  }

  throw new ErrorMonitoreo(
    "FILTRO_INVALIDO",
    "El filtro solicitado no es válido.",
    {
      [campo]: "Utilice true o false.",
    },
  );
}

// =====================================================
// 12. VALIDAR PARAMETROS DE CONSULTA
// =====================================================

export function validarParametrosConsultaMonitoreo(
  parametros: URLSearchParams,
  permitidos: readonly string[],
): void {
  const encontrados = new Set<string>();

  for (const campo of parametros.keys()) {
    if (!permitidos.includes(campo)) {
      throw new ErrorMonitoreo(
        "FILTRO_INVALIDO",
        "El parámetro solicitado no está permitido.",
        {
          [campo]: "Parámetro no autorizado.",
        },
      );
    }

    if (encontrados.has(campo)) {
      throw new ErrorMonitoreo(
        "FILTRO_INVALIDO",
        "No se permiten parámetros duplicados.",
        {
          [campo]: "Parámetro duplicado.",
        },
      );
    }

    encontrados.add(campo);
  }
}

// =====================================================
// 13. CODIGOS HTTP
// =====================================================

const ESTADOS_HTTP: Record<string, number> = {
  // Solicitudes invalidas.

  SOLICITUD_INVALIDA: 400,
  JSON_INVALIDO: 400,
  DATOS_INVALIDOS: 400,
  ID_INVALIDO: 400,
  VERSION_INVALIDA: 400,
  FILTRO_INVALIDO: 400,
  ACCION_NO_PERMITIDA: 400,
  DATOS_MONITOREO_INVALIDOS: 400,
  CAMPO_MONITOREO_NO_PERMITIDO: 400,
  VERSION_INICIAL_INVALIDA: 400,
  RESTRICCION_INTEGRIDAD: 400,
  CONDICION_LABORAL_INVALIDA: 400,
  TIPO_PERSONAL_REQUERIDO: 400,

  // Validaciones de catalogos oficiales LMS.

  PROGRAMA_CURRICULAR_LMS_INVALIDO: 400,
  PLANIFICACION_BASE_LMS_INVALIDA: 400,
  CICLO_LMS_INVALIDO: 400,

  // Seguridad.

  ACCESO_NO_DISPONIBLE: 403,
  ORIGEN_NO_PERMITIDO: 403,
  OPERACION_NO_AUTORIZADA: 403,
  TABLA_NO_AUTORIZADA: 403,

  // Registros inexistentes.

  REGISTRO_NO_ENCONTRADO: 404,

  // Conflictos de concurrencia e integridad.

  CONFLICTO_CONCURRENCIA: 409,
  OPERACION_EN_CURSO: 409,
  REGISTRO_DUPLICADO: 409,
  REFERENCIA_INVALIDA: 409,

  CURSO_SEMESTRE_INMUTABLE: 409,
  CURSO_UNIDAD_INMUTABLE: 409,
  CURSO_SESION_INMUTABLE: 409,
  CURSO_LMS_INMUTABLE: 409,
  RELACION_RECURSO_INMUTABLE: 409,
  IDENTIDAD_MONITOREO_INMUTABLE: 409,

  EMPRESA_NO_ACTIVA: 409,
  DI_NO_ACTIVO: 409,
  ESTADO_MDI_NO_ACTIVO: 409,

  UNIDAD_CON_SESIONES_ACTIVAS: 409,
  UNIDAD_NO_ACTIVA_O_INCOMPATIBLE: 409,

  EVALUACION_NO_ADMITE_RECURSOS_NI_TI: 409,
  SESION_CON_RECURSOS_ACTIVOS_O_TI: 409,
  SESION_RECURSO_INVALIDA: 409,

  TIPO_RECURSO_NO_ACTIVO: 409,
  DISENADOR_NO_ACTIVO: 409,
  DISENADOR_REQUERIDO: 409,
  TIPO_PERSONAL_NO_COINCIDE_DISENADOR: 409,

  ESTADO_RECURSO_INVALIDO: 409,
  ESTADO_RECURSO_NO_ACTIVO: 409,
  RECURSO_IMPLEMENTADO_PROTEGIDO: 409,
  DISENADOR_REQUERIDO_PARA_APROBACION: 409,
  RECURSO_NO_APROBADO: 409,

  TI_REQUERIDO_PARA_IMPLEMENTAR: 409,
  TI_SIN_RECURSO_APROBADO_O_IMPLEMENTADO: 409,
  TRANSICION_RECURSO_TI_NO_PERMITIDA: 409,
  TI_SIN_RECURSO_COMPATIBLE: 409,
  FECHA_IMPLEMENTACION_SIN_ESTADO_IMPLEMENTADO: 409,

  REASIGNACION_TI_PENDIENTE_DE_HISTORIAL: 409,
  SESION_TI_INVALIDA: 409,
  TI_NO_ACTIVO: 409,
  SESION_SIN_RECURSOS_APROBADOS: 409,

  SESION_IMPLEMENTACION_INVALIDA: 409,
  RECURSO_NO_PERTENECE_SESION: 409,
  SESION_SIN_RECURSOS: 409,
  RECURSOS_PENDIENTES_DE_APROBACION: 409,
  IMPLEMENTACION_REQUIERE_RPC: 409,
  REGISTRO_MONITOREO_NO_ELIMINABLE: 409,

  // Tamano y formato.

  SOLICITUD_DEMASIADO_GRANDE: 413,
  FORMATO_NO_PERMITIDO: 415,

  // Errores internos.

  ERROR_BASE_DATOS: 500,
  RESPUESTA_RPC_INVALIDA: 500,
};

// =====================================================
// 14. OBTENER ESTADO HTTP
// =====================================================

export function obtenerEstadoHTTPMonitoreo(codigo: string): number {
  if (Object.prototype.hasOwnProperty.call(ESTADOS_HTTP, codigo)) {
    return ESTADOS_HTTP[codigo]!;
  }

  return 500;
}

// =====================================================
// 15. TRATAMIENTO CENTRALIZADO DE ERRORES
// =====================================================

export function procesarErrorAPIMonitoreo(error: unknown): Response {
  if (
    error instanceof ErrorMonitoreo ||
    error instanceof ErrorCatalogoMonitoreo
  ) {
    const estado = obtenerEstadoHTTPMonitoreo(error.codigo);

    if (estado === 500) {
      console.error("[SIMRA] Error controlado API monitoreo:", error.codigo);

      return responderErrorMonitoreo(
        "ERROR_INTERNO",
        "No fue posible completar la operación.",
        500,
      );
    }

    return responderErrorMonitoreo(
      error.codigo,
      error.message,
      estado,
      error.errores,
    );
  }

  // No exponer errores internos al navegador.

  console.error("[SIMRA] Error inesperado API monitoreo.");

  return responderErrorMonitoreo(
    "ERROR_INTERNO",
    "No fue posible completar la operación.",
    500,
  );
}
