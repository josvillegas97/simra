import {
  CODIGOS_ESTADO_RECURSO,
  type DatosEmpresaRecurso,
  type DatosPersonalMonitoreo,
  type DatosDisenadorRecurso,
  type DatosTipoRecursoMonitoreo,
  type DatosEstadoMonitoreo,
  type DatosActualizarEstadoMonitoreo,
  type TipoPersonalDisenador,
  type ResultadoValidacionMonitoreo,
} from "../types/monitoreo-catalogos.ts";

// =============================================
// CONSTANTES
// =============================================

const PATRON_UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PATRON_COLOR = /^#[0-9a-f]{6}$/i;

const PATRON_CODIGO_ESTADO = /^[a-z][a-z0-9_]{0,49}$/;

const MAXIMO_ENTERO_POSTGRESQL = 2147483647;

// =============================================
// NORMALIZACION
// =============================================

export function normalizarTextoMonitoreo(valor: unknown): string {
  return typeof valor === "string" ? valor.trim().replace(/\s+/g, " ") : "";
}

export function normalizarCodigoEmpresa(valor: unknown): string {
  return normalizarTextoMonitoreo(valor).toUpperCase();
}

export function normalizarCodigoEstado(valor: unknown): string {
  return normalizarTextoMonitoreo(valor).toLowerCase();
}

export function normalizarColorEstado(valor: unknown): string {
  return normalizarTextoMonitoreo(valor).toLowerCase();
}

// =============================================
// VALIDACIONES GENERALES
// =============================================

export function esUUIDMonitoreo(valor: unknown): valor is string {
  return typeof valor === "string" && PATRON_UUID.test(valor);
}

export function esTipoPersonalDisenador(
  valor: unknown,
): valor is TipoPersonalDisenador {
  return valor === "Interno" || valor === "Externo";
}

export function esColorMonitoreo(valor: unknown): valor is string {
  return typeof valor === "string" && PATRON_COLOR.test(valor);
}

export function esCodigoEstadoMonitoreo(valor: unknown): valor is string {
  return typeof valor === "string" && PATRON_CODIGO_ESTADO.test(valor);
}

export function esOrdenMonitoreo(valor: unknown): valor is number {
  return (
    typeof valor === "number" &&
    Number.isInteger(valor) &&
    valor >= 1 &&
    valor <= MAXIMO_ENTERO_POSTGRESQL
  );
}

function longitudTexto(valor: string): number {
  return Array.from(valor).length;
}

function longitudValida(
  valor: string,
  minimo: number,
  maximo: number,
): boolean {
  const longitud = longitudTexto(valor);

  return longitud >= minimo && longitud <= maximo;
}

function resultado<T>(
  datos: T,
  errores: Record<string, string>,
): ResultadoValidacionMonitoreo<T> {
  if (Object.keys(errores).length > 0) {
    return {
      ok: false,
      errores,
    };
  }

  return {
    ok: true,
    datos,
  };
}

// =============================================
// EMPRESAS
// =============================================

export function validarEmpresaRecurso(
  entrada: Record<string, unknown>,
): ResultadoValidacionMonitoreo<DatosEmpresaRecurso> {
  const errores: Record<string, string> = {};

  const codigo = normalizarCodigoEmpresa(entrada.codigo);

  const nombre = normalizarTextoMonitoreo(entrada.nombre);

  if (!longitudValida(codigo, 1, 30)) {
    errores.codigo = "El código debe contener entre 1 y 30 caracteres.";
  }

  if (!longitudValida(nombre, 2, 150)) {
    errores.nombre = "El nombre debe contener entre 2 y 150 caracteres.";
  }

  if (typeof entrada.activo !== "boolean") {
    errores.activo = "El estado activo no es válido.";
  }

  return resultado(
    {
      codigo,
      nombre,
      activo: entrada.activo === true,
    },
    errores,
  );
}

// =============================================
// PERSONAL DI Y TI
// =============================================

export function validarPersonalMonitoreo(
  entrada: Record<string, unknown>,
): ResultadoValidacionMonitoreo<DatosPersonalMonitoreo> {
  const errores: Record<string, string> = {};

  const nombres = normalizarTextoMonitoreo(entrada.nombres);

  const apellidos = normalizarTextoMonitoreo(entrada.apellidos);

  if (!longitudValida(nombres, 1, 100)) {
    errores.nombres = "Los nombres deben contener entre 1 y 100 caracteres.";
  }

  if (!longitudValida(apellidos, 1, 100)) {
    errores.apellidos =
      "Los apellidos deben contener entre 1 y 100 caracteres.";
  }

  if (typeof entrada.activo !== "boolean") {
    errores.activo = "El estado activo no es válido.";
  }

  return resultado(
    {
      nombres,
      apellidos,
      activo: entrada.activo === true,
    },
    errores,
  );
}

// =============================================
// DISENADORES
// =============================================

export function validarDisenadorRecurso(
  entrada: Record<string, unknown>,
): ResultadoValidacionMonitoreo<DatosDisenadorRecurso> {
  const personal = validarPersonalMonitoreo(entrada);

  const errores: Record<string, string> = personal.ok
    ? {}
    : { ...personal.errores };

  const tipo = entrada.tipo_personal;

  if (!esTipoPersonalDisenador(tipo)) {
    errores.tipo_personal = "Seleccione Interno o Externo.";
  }

  if (!personal.ok || !esTipoPersonalDisenador(tipo)) {
    return {
      ok: false,
      errores,
    };
  }

  return {
    ok: true,
    datos: {
      ...personal.datos,
      tipo_personal: tipo,
    },
  };
}

// =============================================
// TIPOS DE RECURSOS
// =============================================

export function validarTipoRecursoMonitoreo(
  entrada: Record<string, unknown>,
): ResultadoValidacionMonitoreo<DatosTipoRecursoMonitoreo> {
  const errores: Record<string, string> = {};

  const nombre = normalizarTextoMonitoreo(entrada.nombre);

  const orden = entrada.orden;

  if (!longitudValida(nombre, 1, 100)) {
    errores.nombre = "El nombre debe contener entre 1 y 100 caracteres.";
  }

  if (!esOrdenMonitoreo(orden)) {
    errores.orden = "El orden debe ser un número entero positivo válido.";
  }

  if (typeof entrada.activo !== "boolean") {
    errores.activo = "El estado activo no es válido.";
  }

  return resultado(
    {
      nombre,
      orden: esOrdenMonitoreo(orden) ? orden : 1,

      activo: entrada.activo === true,
    },
    errores,
  );
}

// =============================================
// ESTADOS DE MONITOREO
// =============================================

export function esEstadoRecursoEsencial(codigo: string): boolean {
  return (
    codigo === CODIGOS_ESTADO_RECURSO.APROBADO ||
    codigo === CODIGOS_ESTADO_RECURSO.IMPLEMENTADO
  );
}

export function validarEstadoMonitoreo(
  entrada: Record<string, unknown>,

  categoria: "mdi" | "recurso",
): ResultadoValidacionMonitoreo<DatosEstadoMonitoreo> {
  const errores: Record<string, string> = {};

  const codigo = normalizarCodigoEstado(entrada.codigo);

  const nombre = normalizarTextoMonitoreo(entrada.nombre);

  const color = normalizarColorEstado(entrada.color);

  const orden = entrada.orden;

  if (!esCodigoEstadoMonitoreo(codigo)) {
    errores.codigo =
      "El código debe comenzar con una letra y contener solo letras minúsculas, números o guiones bajos.";
  }

  if (!longitudValida(nombre, 1, 100)) {
    errores.nombre = "El nombre debe contener entre 1 y 100 caracteres.";
  }

  if (!esColorMonitoreo(color)) {
    errores.color = "Ingrese un color hexadecimal válido.";
  }

  if (!esOrdenMonitoreo(orden)) {
    errores.orden = "El orden debe ser un número entero positivo válido.";
  }

  if (typeof entrada.activo !== "boolean") {
    errores.activo = "El estado activo no es válido.";
  }

  if (categoria === "recurso") {
    const nombreNormalizado = nombre
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();

    if (codigo === "evaluacion" || nombreNormalizado === "evaluacion") {
      errores.nombre =
        "Evaluación es un tipo de sesión, no un estado de recurso.";
    }

    if (esEstadoRecursoEsencial(codigo) && entrada.activo === false) {
      errores.activo =
        "Los estados Aprobado e Implementado no pueden desactivarse.";
    }
  }

  return resultado(
    {
      codigo,
      nombre,
      color,

      orden: esOrdenMonitoreo(orden) ? orden : 1,

      activo: entrada.activo === true,
    },
    errores,
  );
}

// =============================================
// ACTUALIZACION DE ESTADOS
// =============================================

export function validarActualizacionEstadoMonitoreo(
  codigoActual: string,

  entrada: Record<string, unknown>,

  categoria: "mdi" | "recurso",
): ResultadoValidacionMonitoreo<DatosActualizarEstadoMonitoreo> {
  if (entrada.codigo !== undefined && entrada.codigo !== codigoActual) {
    return {
      ok: false,
      errores: {
        codigo: "El código técnico del estado no puede modificarse.",
      },
    };
  }

  const validacion = validarEstadoMonitoreo(
    {
      ...entrada,
      codigo: codigoActual,
    },
    categoria,
  );

  if (!validacion.ok) {
    return validacion;
  }

  return {
    ok: true,
    datos: {
      nombre: validacion.datos.nombre,
      color: validacion.datos.color,
      orden: validacion.datos.orden,
      activo: validacion.datos.activo,
    },
  };
}

// =============================================
// NOMBRE COMPLETO DEL PERSONAL
// =============================================

export function obtenerNombrePersonalMonitoreo(personal: {
  nombres: string;
  apellidos: string;
}): string {
  return normalizarTextoMonitoreo(`${personal.apellidos}, ${personal.nombres}`);
}
