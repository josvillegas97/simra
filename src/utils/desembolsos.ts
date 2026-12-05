import {
  MODALIDADES_PAGO,
  type ModalidadPago,
  type DatosCalculoDesembolso,
  type ResultadoCalculoDesembolso,
  type RegistrarDesembolsoInput,
} from "../types/desembolso.ts";

import {
  validarMontoRemuneracion,
  validarMontoDesembolsado,
  normalizarTextoRemuneracion,
} from "./remuneraciones.ts";

import { solesACentimos, centimosASolesTexto } from "./moneda.ts";

import {
  validarIdTrabajoRealizado,
  validarVersionTrabajo,
} from "./trabajos-realizados.ts";

// =============================================
// VALIDAR MODALIDAD DE PAGO
// =============================================

export function validarModalidadPago(valor: unknown): ModalidadPago {
  if (
    typeof valor !== "string" ||
    !MODALIDADES_PAGO.includes(valor as ModalidadPago)
  ) {
    throw new Error("MODALIDAD_PAGO_INVALIDA");
  }

  return valor as ModalidadPago;
}

// =============================================
// OBTENER FECHA ACTUAL DE PERU
// =============================================

export function obtenerFechaActualPeru(fecha: Date = new Date()): string {
  const partes = new Intl.DateTimeFormat(
    "en-CA",

    {
      timeZone: "America/Lima",

      year: "numeric",

      month: "2-digit",

      day: "2-digit",
    },
  ).formatToParts(fecha);

  const obtenerParte = (tipo: string) =>
    partes.find((parte) => parte.type === tipo)?.value ?? "";

  return [
    obtenerParte("year"),

    obtenerParte("month"),

    obtenerParte("day"),
  ].join("-");
}

// =============================================
// VALIDAR FECHA DEL DESEMBOLSO
// =============================================

export function validarFechaDesembolso(
  valor: unknown,

  fechaActual: string = obtenerFechaActualPeru(),
): string {
  if (
    typeof valor !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(valor) ||
    valor.startsWith("0000-")
  ) {
    throw new Error("FECHA_DESEMBOLSO_INVALIDA");
  }

  const fecha = new Date(`${valor}T00:00:00.000Z`);

  if (
    !Number.isFinite(fecha.getTime()) ||
    fecha.toISOString().slice(0, 10) !== valor ||
    valor > fechaActual
  ) {
    throw new Error("FECHA_DESEMBOLSO_INVALIDA");
  }

  return valor;
}

// =============================================
// VALIDAR IMPORTE DEL DESEMBOLSO
// =============================================

export function validarMontoDesembolso(valor: unknown): bigint {
  let centimos: bigint;

  try {
    centimos = validarMontoRemuneracion(valor);
  } catch {
    throw new Error("MONTO_DESEMBOLSO_INVALIDO");
  }

  if (centimos <= 0n) {
    throw new Error("MONTO_DESEMBOLSO_INVALIDO");
  }

  return centimos;
}

// =============================================
// VALIDAR DISPONIBILIDAD DEL SALDO
// =============================================

export function validarDisponibilidadDesembolso(
  montoRemuneracion: string,

  montoDesembolsado: string,

  montoNuevoDesembolso: string,
): void {
  const remuneracionCentimos = validarMontoRemuneracion(montoRemuneracion);

  const desembolsadoCentimos = validarMontoDesembolsado(montoDesembolsado);

  const nuevoDesembolsoCentimos = validarMontoDesembolso(montoNuevoDesembolso);

  if (desembolsadoCentimos > remuneracionCentimos) {
    throw new Error("SALDO_DESEMBOLSO_INCONSISTENTE");
  }

  const saldoPendiente = remuneracionCentimos - desembolsadoCentimos;

  if (saldoPendiente === 0n) {
    throw new Error("REMUNERACION_SIN_SALDO_PENDIENTE");
  }

  if (nuevoDesembolsoCentimos > saldoPendiente) {
    throw new Error("DESEMBOLSO_SUPERA_SALDO_PENDIENTE");
  }
}

// =============================================
// CALCULAR PREVISUALIZACION DEL DESEMBOLSO
// =============================================

export function calcularDesembolso(
  datos: DatosCalculoDesembolso,
): ResultadoCalculoDesembolso {
  const modalidad = validarModalidadPago(datos.modalidad_pago);

  const remuneracionCentimos = validarMontoRemuneracion(
    datos.monto_remuneracion,
  );

  const desembolsadoAnterior = validarMontoDesembolsado(
    datos.monto_desembolsado,
  );

  // Verificar consistencia economica.

  if (desembolsadoAnterior > remuneracionCentimos) {
    throw new Error("SALDO_DESEMBOLSO_INCONSISTENTE");
  }

  // Calcular saldo disponible.

  const saldoAnterior = remuneracionCentimos - desembolsadoAnterior;

  if (saldoAnterior === 0n) {
    throw new Error("REMUNERACION_SIN_SALDO_PENDIENTE");
  }

  // Determinar importe del nuevo pago.

  let nuevoDesembolso: bigint;

  if (modalidad === "completo") {
    nuevoDesembolso = saldoAnterior;
  } else {
    nuevoDesembolso = validarMontoDesembolso(datos.monto_parcial);
  }

  // Impedir pagos superiores al saldo.

  if (nuevoDesembolso > saldoAnterior) {
    throw new Error("DESEMBOLSO_SUPERA_SALDO_PENDIENTE");
  }

  // Calcular resultado financiero.

  const desembolsadoFinal = desembolsadoAnterior + nuevoDesembolso;

  const saldoFinal = remuneracionCentimos - desembolsadoFinal;

  // Resultado consolidado.

  return {
    monto_remuneracion: centimosASolesTexto(remuneracionCentimos),

    monto_desembolsado_anterior: centimosASolesTexto(desembolsadoAnterior),

    saldo_pendiente_anterior: centimosASolesTexto(saldoAnterior),

    monto_desembolso: centimosASolesTexto(nuevoDesembolso),

    monto_desembolsado_final: centimosASolesTexto(desembolsadoFinal),

    saldo_pendiente_final: centimosASolesTexto(saldoFinal),

    pago_completado: saldoFinal === 0n,
  };
}

// =============================================
// SUMAR DESEMBOLSOS REGISTRADOS
// =============================================

export function sumarDesembolsos(
  desembolsos: readonly {
    monto: string;
  }[],
): string {
  let total = 0n;

  for (const desembolso of desembolsos) {
    total += validarMontoDesembolso(desembolso.monto);
  }

  return centimosASolesTexto(total);
}

// =============================================
// VERIFICAR CONSISTENCIA DEL HISTORIAL
// =============================================

export function verificarHistorialDesembolsos(
  desembolsos: readonly {
    monto: string;
  }[],

  montoDesembolsado: string,
): void {
  const totalHistorial = solesACentimos(sumarDesembolsos(desembolsos));

  const totalRegistrado = validarMontoDesembolsado(montoDesembolsado);

  if (totalHistorial !== totalRegistrado) {
    throw new Error("HISTORIAL_DESEMBOLSOS_INCONSISTENTE");
  }
}

// =============================================
// VALIDAR DATOS DE REGISTRO
// =============================================

export function validarRegistrarDesembolsoInput(
  valor: unknown,
): RegistrarDesembolsoInput {
  if (typeof valor !== "object" || valor === null || Array.isArray(valor)) {
    throw new Error("DATOS_DESEMBOLSO_INVALIDOS");
  }

  const datos = valor as Record<string, unknown>;

  return {
    remuneracion_id: validarIdTrabajoRealizado(datos.remuneracion_id),

    updated_at_esperado: validarVersionTrabajo(datos.updated_at_esperado),

    operacion_id: validarIdTrabajoRealizado(datos.operacion_id),

    fecha: validarFechaDesembolso(datos.fecha),

    monto: centimosASolesTexto(validarMontoDesembolso(datos.monto)),

    referencia: normalizarTextoRemuneracion(datos.referencia),

    observacion: normalizarTextoRemuneracion(datos.observacion),
  };
}
