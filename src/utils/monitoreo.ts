// =====================================================
// SIMRA - MONITOREO ACADEMICO
// ETAPA 31.3.3 - VALIDACIONES
// MIGRACION 051
// =====================================================

import {
  esUUIDMonitoreo,
  esTipoPersonalDisenador,
  esOrdenMonitoreo,
} from "./monitoreo-catalogos.ts";

import type { ResultadoValidacionMonitoreo } from "../types/monitoreo-catalogos.ts";

import type {
  TablaMonitoreo,
  TipoSesionMonitoreo,
  CreacionPorTablaMonitoreo,
  ActualizacionPorTablaMonitoreo,
  ImplementarMonitoreoRPC,
} from "../types/monitoreo.ts";

// =====================================================
// 1. TIPOS INTERNOS
// =====================================================

type EntradaMonitoreo = Record<string, unknown>;

type ErroresMonitoreo = Record<string, string>;

type ModoValidacion = "crear" | "actualizar";

type TablaActualizableMonitoreo = Exclude<
  TablaMonitoreo,
  "monitoreo_despliegues"
>;

type ReglaCampo =
  | "uuid"
  | "uuid_nullable"
  | "texto"
  | "texto_nullable"
  | "entero"
  | "booleano"
  | "booleano_nullable"
  | "tipo_sesion"
  | "tipo_personal_nullable";

interface ConfiguracionTabla {
  campos: Record<string, ReglaCampo>;
  obligatorios: readonly string[];
  inmutables: readonly string[];
}

// =====================================================
// 2. CONFIGURACION DE CAMPOS AUTORIZADOS
// =====================================================

const CONFIGURACION: Record<TablaMonitoreo, ConfiguracionTabla> = {
  monitoreo_cursos: {
    campos: {
      curso_semestre_id: "uuid",
      empresa_id: "uuid_nullable",
      di_id: "uuid_nullable",
      estado_mdi_id: "uuid_nullable",
      observacion_monitoreo: "texto_nullable",
    },
    obligatorios: ["curso_semestre_id"],
    inmutables: ["curso_semestre_id"],
  },

  monitoreo_unidades: {
    campos: {
      monitoreo_curso_id: "uuid",
      numero: "entero",
      nombre: "texto_nullable",
      activo: "booleano",
    },
    obligatorios: ["monitoreo_curso_id", "numero"],
    inmutables: ["monitoreo_curso_id"],
  },

  monitoreo_sesiones: {
    campos: {
      monitoreo_curso_id: "uuid",
      unidad_id: "uuid",
      numero: "entero",
      nombre: "texto_nullable",
      tipo_sesion: "tipo_sesion",
      activo: "booleano",
    },
    obligatorios: ["monitoreo_curso_id", "unidad_id", "numero"],
    inmutables: ["monitoreo_curso_id"],
  },

  recursos_curso: {
    campos: {
      curso_semestre_id: "uuid",
      sesion_id: "uuid",
      tipo_recurso_id: "uuid",
      nombre: "texto",
      enlace: "texto_nullable",
      disenador_id: "uuid_nullable",
      tipo_personal: "tipo_personal_nullable",
      fuera_horario: "booleano_nullable",
      estado_recurso_id: "uuid",
      activo: "booleano",
    },
    obligatorios: [
      "curso_semestre_id",
      "sesion_id",
      "tipo_recurso_id",
      "nombre",
      "estado_recurso_id",
    ],
    inmutables: ["curso_semestre_id", "sesion_id"],
  },

  monitoreo_despliegues: {
    campos: {
      sesion_id: "uuid",
      responsable_ti_id: "uuid",
    },
    obligatorios: ["sesion_id", "responsable_ti_id"],
    inmutables: ["sesion_id", "responsable_ti_id"],
  },

  monitoreo_lms: {
    campos: {
      curso_semestre_id: "uuid",
      programa_curricular: "texto_nullable",
      planificacion_base: "texto_nullable",
      ciclo_lms: "texto_nullable",
      observacion_despliegue: "texto_nullable",
      observacion_lms: "texto_nullable",
    },
    obligatorios: ["curso_semestre_id"],
    inmutables: ["curso_semestre_id"],
  },
};

// =====================================================
// 3. FUNCIONES GENERALES
// =====================================================

function tieneCampo(entrada: object, campo: string): boolean {
  return Object.prototype.hasOwnProperty.call(entrada, campo);
}

export function esObjetoMonitoreo(valor: unknown): valor is EntradaMonitoreo {
  if (typeof valor !== "object" || valor === null || Array.isArray(valor)) {
    return false;
  }

  const prototipo = Object.getPrototypeOf(valor);

  return prototipo === Object.prototype || prototipo === null;
}

export function esTablaMonitoreo(valor: unknown): valor is TablaMonitoreo {
  return typeof valor === "string" && tieneCampo(CONFIGURACION, valor);
}

export function esTipoSesionMonitoreo(
  valor: unknown,
): valor is TipoSesionMonitoreo {
  return valor === "recursos" || valor === "evaluacion";
}

// =====================================================
// 4. VALIDACION DE VERSIONES
// =====================================================

export function esVersionMonitoreo(valor: unknown): valor is string {
  if (typeof valor !== "string") {
    return false;
  }

  const patron =
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/;

  const partes = patron.exec(valor);

  if (!partes) {
    return false;
  }

  const anio = Number(partes[1]);
  const mes = Number(partes[2]);
  const dia = Number(partes[3]);
  const hora = Number(partes[4]);
  const minuto = Number(partes[5]);
  const segundo = Number(partes[6]);

  if (
    anio < 1 ||
    mes < 1 ||
    mes > 12 ||
    dia < 1 ||
    hora > 23 ||
    minuto > 59 ||
    segundo > 59
  ) {
    return false;
  }

  const bisiesto = anio % 4 === 0 && (anio % 100 !== 0 || anio % 400 === 0);

  const diasPorMes = [
    31,
    bisiesto ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];

  if (dia > diasPorMes[mes - 1]!) {
    return false;
  }

  return Number.isFinite(Date.parse(valor));
}

// =====================================================
// 5. RESULTADOS DE VALIDACION
// =====================================================

function resultado<T>(
  datos: T,
  errores: ErroresMonitoreo,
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

// =====================================================
// 6. VALIDAR CAMPOS INDIVIDUALES
// =====================================================

function validarCampo(
  campo: string,
  valor: unknown,
  regla: ReglaCampo,
  datos: EntradaMonitoreo,
  errores: ErroresMonitoreo,
): void {
  switch (regla) {
    case "uuid":
      if (!esUUIDMonitoreo(valor)) {
        errores[campo] = "El identificador no es válido.";
        return;
      }
      break;

    case "uuid_nullable":
      if (valor !== null && !esUUIDMonitoreo(valor)) {
        errores[campo] = "El identificador no es válido.";
        return;
      }
      break;

    case "texto":
      if (
        typeof valor !== "string" ||
        valor.trim() === "" ||
        valor.includes("\u0000")
      ) {
        errores[campo] = "Ingrese un texto válido.";
        return;
      }

      datos[campo] = valor.trim();
      return;

    case "texto_nullable":
      if (valor === null) {
        datos[campo] = null;
        return;
      }

      if (typeof valor !== "string" || valor.includes("\u0000")) {
        errores[campo] = "El texto no es válido.";
        return;
      }

      datos[campo] = valor.trim() === "" ? null : valor.trim();

      return;

    case "entero":
      if (!esOrdenMonitoreo(valor)) {
        errores[campo] = "Ingrese un número entero positivo válido.";
        return;
      }
      break;

    case "booleano":
      if (typeof valor !== "boolean") {
        errores[campo] = "El valor debe ser verdadero o falso.";
        return;
      }
      break;

    case "booleano_nullable":
      if (valor !== null && typeof valor !== "boolean") {
        errores[campo] = "El valor debe ser verdadero, falso o nulo.";
        return;
      }
      break;

    case "tipo_sesion":
      if (!esTipoSesionMonitoreo(valor)) {
        errores[campo] = "Seleccione recursos o evaluación.";
        return;
      }
      break;

    case "tipo_personal_nullable":
      if (valor !== null && !esTipoPersonalDisenador(valor)) {
        errores[campo] = "Seleccione Interno o Externo.";
        return;
      }
      break;
  }

  datos[campo] = valor;
}

// =====================================================
// 7. VALIDAR CONDICION LABORAL
// =====================================================

function validarCondicionLaboral(
  entrada: EntradaMonitoreo,
  errores: ErroresMonitoreo,
): void {
  const campos = ["disenador_id", "tipo_personal", "fuera_horario"];

  const enviados = campos.filter((campo) => tieneCampo(entrada, campo));

  // No modificar la asignacion existente.

  if (enviados.length === 0) {
    return;
  }

  // Los tres campos deben enviarse juntos.

  if (enviados.length !== campos.length) {
    for (const campo of campos) {
      if (!tieneCampo(entrada, campo)) {
        errores[campo] = "Complete los datos de la asignación del diseñador.";
      }
    }

    return;
  }

  const disenador = entrada.disenador_id;
  const tipo = entrada.tipo_personal;
  const fueraHorario = entrada.fuera_horario;

  // Recurso sin diseñador.

  if (disenador === null) {
    if (tipo !== null) {
      errores.tipo_personal =
        "No corresponde indicar tipo de personal sin diseñador.";
    }

    if (fueraHorario !== null) {
      errores.fuera_horario = "No corresponde indicar horario sin diseñador.";
    }

    return;
  }

  // Recurso con diseñador.

  if (!esUUIDMonitoreo(disenador)) {
    errores.disenador_id = "Seleccione un diseñador válido.";
  }

  if (!esTipoPersonalDisenador(tipo)) {
    errores.tipo_personal = "Seleccione Interno o Externo.";
  }

  if (typeof fueraHorario !== "boolean") {
    errores.fuera_horario = "Indique si el trabajo es fuera de horario.";
  }
}

// =====================================================
// 8. VALIDACION GENERAL POR TABLA
// =====================================================

function validarDatosMonitoreo(
  tabla: TablaMonitoreo,
  entrada: unknown,
  modo: ModoValidacion,
): ResultadoValidacionMonitoreo<EntradaMonitoreo> {
  const datos: EntradaMonitoreo = {};
  const errores: ErroresMonitoreo = {};

  if (!esTablaMonitoreo(tabla)) {
    return {
      ok: false,
      errores: {
        tabla: "La tabla no está autorizada.",
      },
    };
  }

  if (!esObjetoMonitoreo(entrada)) {
    return {
      ok: false,
      errores: {
        datos: "Los datos enviados no son válidos.",
      },
    };
  }

  const configuracion = CONFIGURACION[tabla];

  if (Object.keys(entrada).length === 0) {
    errores.datos = "Debe proporcionar al menos un campo.";
  }

  if (modo === "actualizar" && tabla === "monitoreo_despliegues") {
    return {
      ok: false,
      errores: {
        datos: "La reasignación de TI no está habilitada.",
      },
    };
  }

  // Validar campos obligatorios.

  if (modo === "crear") {
    for (const campo of configuracion.obligatorios) {
      if (!tieneCampo(entrada, campo)) {
        errores[campo] = "Este campo es obligatorio.";
      }
    }
  }

  // Validar campos enviados.

  for (const campo of Object.keys(entrada)) {
    if (!tieneCampo(configuracion.campos, campo)) {
      errores[`campo:${campo}`] = "Este campo no está permitido.";
      continue;
    }

    if (modo === "actualizar" && configuracion.inmutables.includes(campo)) {
      errores[campo] = "Este campo no puede modificarse.";
      continue;
    }

    validarCampo(
      campo,
      entrada[campo],
      configuracion.campos[campo]!,
      datos,
      errores,
    );
  }

  // Validaciones especiales de recursos.

  if (tabla === "recursos_curso") {
    validarCondicionLaboral(entrada, errores);
  }

  return resultado(datos, errores);
}

// =====================================================
// 9. VALIDADORES DE CREACION
// =====================================================

export function validarCreacionMonitoreo<T extends TablaMonitoreo>(
  tabla: T,
  entrada: unknown,
): ResultadoValidacionMonitoreo<CreacionPorTablaMonitoreo[T]> {
  const validacion = validarDatosMonitoreo(tabla, entrada, "crear");

  if (!validacion.ok) {
    return validacion;
  }

  return {
    ok: true,
    datos: validacion.datos as unknown as CreacionPorTablaMonitoreo[T],
  };
}

// =====================================================
// 10. VALIDADORES DE ACTUALIZACION
// =====================================================

export function validarActualizacionMonitoreo<
  T extends TablaActualizableMonitoreo,
>(
  tabla: T,
  entrada: unknown,
): ResultadoValidacionMonitoreo<ActualizacionPorTablaMonitoreo[T]> {
  const validacion = validarDatosMonitoreo(tabla, entrada, "actualizar");

  if (!validacion.ok) {
    return validacion;
  }

  return {
    ok: true,
    datos: validacion.datos as unknown as ActualizacionPorTablaMonitoreo[T],
  };
}

// =====================================================
// 11. IDENTIFICADOR Y VERSION PARA ACTUALIZACION
// =====================================================

export function validarIdentidadMonitoreo(
  id: unknown,
  updatedAt: unknown,
): ResultadoValidacionMonitoreo<{
  id: string;
  updated_at: string;
}> {
  const errores: ErroresMonitoreo = {};

  if (!esUUIDMonitoreo(id)) {
    errores.id = "El identificador del registro no es válido.";
  }

  if (!esVersionMonitoreo(updatedAt)) {
    errores.updated_at = "La versión del registro no es válida.";
  }

  if (!esUUIDMonitoreo(id) || !esVersionMonitoreo(updatedAt)) {
    return {
      ok: false,
      errores,
    };
  }

  return {
    ok: true,
    datos: {
      id,
      updated_at: updatedAt,
    },
  };
}

// =====================================================
// 12. VALIDAR IMPLEMENTACION DE RECURSOS
// =====================================================

export function validarImplementacionMonitoreo(
  entrada: unknown,
): ResultadoValidacionMonitoreo<ImplementarMonitoreoRPC> {
  const errores: ErroresMonitoreo = {};

  if (!esObjetoMonitoreo(entrada)) {
    return {
      ok: false,
      errores: {
        datos: "Los datos enviados no son válidos.",
      },
    };
  }

  const permitidos = ["p_sesion_id", "p_updated_at_esperado", "p_recurso_id"];

  for (const campo of Object.keys(entrada)) {
    if (!permitidos.includes(campo)) {
      errores[`campo:${campo}`] = "Este campo no está permitido.";
    }
  }

  const sesion = entrada.p_sesion_id;
  const version = entrada.p_updated_at_esperado;

  const recurso = tieneCampo(entrada, "p_recurso_id")
    ? entrada.p_recurso_id
    : null;

  if (!esUUIDMonitoreo(sesion)) {
    errores.p_sesion_id = "Seleccione una sesión válida.";
  }

  if (!esVersionMonitoreo(version)) {
    errores.p_updated_at_esperado = "La versión de la sesión no es válida.";
  }

  if (recurso !== null && !esUUIDMonitoreo(recurso)) {
    errores.p_recurso_id = "Seleccione un recurso válido.";
  }

  if (
    !esUUIDMonitoreo(sesion) ||
    !esVersionMonitoreo(version) ||
    (recurso !== null && !esUUIDMonitoreo(recurso)) ||
    Object.keys(errores).length > 0
  ) {
    return {
      ok: false,
      errores,
    };
  }

  return {
    ok: true,
    datos: {
      p_sesion_id: sesion,
      p_updated_at_esperado: version,
      p_recurso_id: recurso,
    },
  };
}
