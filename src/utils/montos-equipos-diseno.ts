import {
  CONCEPTOS_EQUIPO_DISENO,
  type ConceptoEquipoDiseno,
  type EstadoConfiguracionEquipoDiseno,
  type DatosCalculoEquiposDiseno,
  type ResultadoCalculoEquiposDiseno,
  type CrearMontoEquipoDisenoInput,
  type ActualizarMontoEquipoDisenoInput,
  type MontoEquipoDiseno,
} from "../types/monto-equipo-diseno.ts";

import { solesACentimos, centimosASolesTexto } from "./moneda.ts";

import {
  validarIdTrabajoRealizado,
  validarVersionTrabajo,
} from "./trabajos-realizados.ts";

// =============================================
// CONSTANTES ECONOMICAS
// =============================================

export const MONTO_EQUIPO_DISENO_MAXIMO = "999999999999.99";

export const LONGITUD_OBSERVACION_EQUIPO_MAXIMA = 2000;

const MONTO_MAXIMO_CENTIMOS = solesACentimos(MONTO_EQUIPO_DISENO_MAXIMO);

// =============================================
// VALIDAR OBJETO DE ENTRADA
// =============================================

function validarObjetoEntrada(valor: unknown): Record<string, unknown> {
  if (typeof valor !== "object" || valor === null || Array.isArray(valor)) {
    throw new Error("DATOS_MONTO_EQUIPO_DISENO_INVALIDOS");
  }

  return valor as Record<string, unknown>;
}

// =============================================
// VALIDAR CONCEPTO ECONOMICO
// =============================================

export function validarConceptoEquipoDiseno(
  valor: unknown,
): ConceptoEquipoDiseno {
  if (
    typeof valor !== "string" ||
    !CONCEPTOS_EQUIPO_DISENO.includes(valor as ConceptoEquipoDiseno)
  ) {
    throw new Error("CONCEPTO_EQUIPO_DISENO_INVALIDO");
  }

  return valor as ConceptoEquipoDiseno;
}

// =============================================
// VALIDAR MONTO ECONOMICO
// =============================================

export function validarMontoEquipoDiseno(valor: unknown): bigint {
  if (typeof valor !== "string" && typeof valor !== "number") {
    throw new Error("MONTO_EQUIPO_DISENO_INVALIDO");
  }

  let centimos: bigint;

  try {
    centimos = solesACentimos(valor);
  } catch {
    throw new Error("MONTO_EQUIPO_DISENO_INVALIDO");
  }

  if (centimos < 0n || centimos > MONTO_MAXIMO_CENTIMOS) {
    throw new Error("MONTO_EQUIPO_DISENO_INVALIDO");
  }

  return centimos;
}

// =============================================
// NORMALIZAR MONTO ECONOMICO
// =============================================

export function normalizarMontoEquipoDiseno(valor: unknown): string {
  return centimosASolesTexto(validarMontoEquipoDiseno(valor));
}

// =============================================
// VALIDAR OBSERVACION O JUSTIFICACION
// =============================================

export function validarObservacionEquipoDiseno(valor: unknown): string {
  if (typeof valor !== "string") {
    throw new Error("JUSTIFICACION_MONTO_EQUIPO_REQUERIDA");
  }

  const observacion = valor.trim();

  if (
    observacion.length === 0 ||
    Array.from(observacion).length > LONGITUD_OBSERVACION_EQUIPO_MAXIMA
  ) {
    throw new Error("JUSTIFICACION_MONTO_EQUIPO_REQUERIDA");
  }

  return observacion;
}

// =============================================
// VALIDAR CREACION
// =============================================

export function validarCrearMontoEquipoDisenoInput(
  valor: unknown,
): CrearMontoEquipoDisenoInput {
  const datos = validarObjetoEntrada(valor);

  return {
    semestre_id: validarIdTrabajoRealizado(datos.semestre_id),

    concepto: validarConceptoEquipoDiseno(datos.concepto),

    monto_asignado: normalizarMontoEquipoDiseno(datos.monto_asignado),

    observacion: validarObservacionEquipoDiseno(datos.observacion),
  };
}

// =============================================
// VALIDAR ACTUALIZACION
// =============================================

export function validarActualizarMontoEquipoDisenoInput(
  valor: unknown,
): ActualizarMontoEquipoDisenoInput {
  const datos = validarObjetoEntrada(valor);

  return {
    monto_equipo_id: validarIdTrabajoRealizado(datos.monto_equipo_id),

    updated_at_esperado: validarVersionTrabajo(datos.updated_at_esperado),

    monto_asignado: normalizarMontoEquipoDiseno(datos.monto_asignado),

    observacion: validarObservacionEquipoDiseno(datos.observacion),
  };
}

// =============================================
// VALIDAR AJUSTE ECONOMICO
// =============================================

export function validarAjusteMontoEquipoDiseno(
  montoAnterior: unknown,
  montoNuevo: unknown,
  observacion: unknown,
): void {
  const anterior = validarMontoEquipoDiseno(montoAnterior);

  const nuevo = validarMontoEquipoDiseno(montoNuevo);

  validarObservacionEquipoDiseno(observacion);

  if (anterior === nuevo) {
    throw new Error("MONTO_EQUIPO_DISENO_SIN_CAMBIOS");
  }
}

// =============================================
// OBTENER ESTADO DE CONFIGURACION
// =============================================

export function obtenerEstadoConfiguracionEquipoDiseno(
  datos: DatosCalculoEquiposDiseno,
): EstadoConfiguracionEquipoDiseno {
  const extrasRegistrado = datos.equipo_extras !== null;

  const externosRegistrado = datos.disenadores_externos !== null;

  if (!extrasRegistrado && !externosRegistrado) {
    return "sin_configurar";
  }

  if (extrasRegistrado && externosRegistrado) {
    return "configurado";
  }

  return "configuracion_parcial";
}

// =============================================
// CALCULAR MONTOS ASIGNADOS
// =============================================

export function calcularMontosEquiposDiseno(
  datos: DatosCalculoEquiposDiseno,
): ResultadoCalculoEquiposDiseno {
  const extras =
    datos.equipo_extras === null
      ? null
      : validarMontoEquipoDiseno(datos.equipo_extras);

  const externos =
    datos.disenadores_externos === null
      ? null
      : validarMontoEquipoDiseno(datos.disenadores_externos);

  const registrado = (extras ?? 0n) + (externos ?? 0n);

  const configuracionCompleta = extras !== null && externos !== null;

  return {
    equipo_extras: extras === null ? null : centimosASolesTexto(extras),

    disenadores_externos:
      externos === null ? null : centimosASolesTexto(externos),

    monto_registrado: centimosASolesTexto(registrado),

    monto_total: configuracionCompleta ? centimosASolesTexto(registrado) : null,

    configuracion_completa: configuracionCompleta,

    estado: obtenerEstadoConfiguracionEquipoDiseno(datos),
  };
}

// =============================================
// CALCULAR DIFERENCIA DE UN AJUSTE
// =============================================

export function calcularDiferenciaMontoEquipoDiseno(
  montoAnterior: unknown,
  montoNuevo: unknown,
): string {
  const anterior = validarMontoEquipoDiseno(montoAnterior);

  const nuevo = validarMontoEquipoDiseno(montoNuevo);

  return centimosASolesTexto(nuevo - anterior);
}

// =============================================
// OBTENER REGISTRO POR CONCEPTO
// =============================================

export function obtenerMontoEquipoPorConcepto(
  registros: readonly MontoEquipoDiseno[],
  semestreId: string,
  concepto: ConceptoEquipoDiseno,
): MontoEquipoDiseno | null {
  const coincidencias = registros.filter(
    (registro) =>
      registro.semestre_id === semestreId && registro.concepto === concepto,
  );

  if (coincidencias.length > 1) {
    throw new Error("MONTO_EQUIPO_DISENO_DUPLICADO");
  }

  return coincidencias[0] ?? null;
}

// =============================================
// CONSOLIDAR MONTOS DE UN SEMESTRE
// =============================================

export function consolidarMontosEquiposDiseno(
  registros: readonly MontoEquipoDiseno[],
  semestreId: string,
): ResultadoCalculoEquiposDiseno {
  const extras = obtenerMontoEquipoPorConcepto(
    registros,
    semestreId,
    "equipo_extras",
  );

  const externos = obtenerMontoEquipoPorConcepto(
    registros,
    semestreId,
    "disenadores_externos",
  );

  return calcularMontosEquiposDiseno({
    equipo_extras: extras?.monto_asignado ?? null,

    disenadores_externos: externos?.monto_asignado ?? null,
  });
}
