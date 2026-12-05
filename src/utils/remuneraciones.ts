import {
  MODALIDADES_CALCULO,
  ESTADOS_ADMINISTRATIVOS,
  type ModalidadCalculo,
  type EstadoAdministrativo,
  type EstadoPagoRemuneracion,
  type DatosCalculoRemuneracion,
  type ResultadoCalculoRemuneracion,
  type CrearRemuneracionInput,
  type ActualizarRemuneracionInput,
  type ActualizarEstadoRemuneracionInput,
} from "../types/remuneracion.ts";

import { solesACentimos, centimosASolesTexto } from "./moneda.ts";

import {
  validarIdTrabajoRealizado,
  validarVersionTrabajo,
} from "./trabajos-realizados.ts";

// =============================================
// CONSTANTES
// =============================================

export const MONTO_REMUNERACION_MAXIMO = "9999999999.99";

export const MONTO_BASE_MAXIMO = "999999999999999999.99";

const MAXIMO_REMUNERACION_CENTIMOS = solesACentimos(MONTO_REMUNERACION_MAXIMO);

const MAXIMO_BASE_CENTIMOS = solesACentimos(MONTO_BASE_MAXIMO);

// =============================================
// VALIDACIONES GENERALES
// =============================================

function validarObjeto(valor: unknown): Record<string, unknown> {
  if (typeof valor !== "object" || valor === null || Array.isArray(valor)) {
    throw new Error("DATOS_REMUNERACION_INVALIDOS");
  }

  return valor as Record<string, unknown>;
}

export function validarModalidadCalculo(valor: unknown): ModalidadCalculo {
  if (
    typeof valor !== "string" ||
    !MODALIDADES_CALCULO.includes(valor as ModalidadCalculo)
  ) {
    throw new Error("MODALIDAD_REMUNERACION_INVALIDA");
  }

  return valor as ModalidadCalculo;
}

export function validarEstadoAdministrativo(
  valor: unknown,
): EstadoAdministrativo {
  if (
    typeof valor !== "string" ||
    !ESTADOS_ADMINISTRATIVOS.includes(valor as EstadoAdministrativo)
  ) {
    throw new Error("ESTADO_ADMINISTRATIVO_INVALIDO");
  }

  return valor as EstadoAdministrativo;
}

export function normalizarTextoRemuneracion(valor: unknown): string | null {
  if (valor === null || valor === undefined) {
    return null;
  }

  if (typeof valor !== "string") {
    throw new Error("TEXTO_REMUNERACION_INVALIDO");
  }

  const texto = valor.trim();

  return texto.length > 0 ? texto : null;
}

// =============================================
// VALIDACIONES MONETARIAS
// =============================================

function validarImporte(
  valor: unknown,
  maximo: bigint,
  codigoError: string,
): bigint {
  if (typeof valor !== "number" && typeof valor !== "string") {
    throw new Error(codigoError);
  }

  let centimos: bigint;

  try {
    centimos = solesACentimos(valor);
  } catch {
    throw new Error(codigoError);
  }

  if (centimos < 0n || centimos > maximo) {
    throw new Error(codigoError);
  }

  return centimos;
}

export function validarMontoBase(valor: unknown): bigint {
  return validarImporte(valor, MAXIMO_BASE_CENTIMOS, "MONTO_BASE_INVALIDO");
}

export function validarMontoRemuneracion(valor: unknown): bigint {
  return validarImporte(
    valor,
    MAXIMO_REMUNERACION_CENTIMOS,
    "MONTO_REMUNERACION_INVALIDO",
  );
}

export function validarMontoDesembolsado(valor: unknown): bigint {
  return validarImporte(
    valor,
    MAXIMO_REMUNERACION_CENTIMOS,
    "MONTO_DESEMBOLSADO_INVALIDO",
  );
}

// =============================================
// VALIDAR PORCENTAJES
// =============================================

export function validarPorcentajeDescuento(valor: unknown): number {
  if (
    typeof valor !== "number" ||
    !Number.isFinite(valor) ||
    valor <= 0 ||
    valor > 100 ||
    !/^\d+(?:\.\d{1,2})?$/.test(String(valor))
  ) {
    throw new Error("PORCENTAJE_DESCUENTO_INVALIDO");
  }

  return valor;
}

// =============================================
// CALCULAR DESCUENTO PORCENTUAL EXACTO
// =============================================

export function calcularDescuentoPorcentualCentimos(
  montoBaseCentimos: bigint,
  porcentaje: number,
): bigint {
  if (montoBaseCentimos < 0n) {
    throw new Error("MONTO_BASE_INVALIDO");
  }

  const porcentajeValidado = validarPorcentajeDescuento(porcentaje);

  const puntosBasicos = solesACentimos(porcentajeValidado);

  // 20.00 % equivale a 2000 puntos basicos.
  // Redondear al centimo mas cercano.

  return (montoBaseCentimos * puntosBasicos + 5000n) / 10000n;
}

// =============================================
// CALCULAR SALDO PENDIENTE
// =============================================

export function calcularSaldoPendienteRemuneracion(
  montoFinal: string,
  montoDesembolsado: string,
): string {
  const finalCentimos = validarMontoRemuneracion(montoFinal);

  const desembolsadoCentimos = validarMontoDesembolsado(montoDesembolsado);

  if (desembolsadoCentimos > finalCentimos) {
    throw new Error("MONTO_INFERIOR_A_DESEMBOLSADO");
  }

  return centimosASolesTexto(finalCentimos - desembolsadoCentimos);
}

// =============================================
// DETERMINAR ESTADO DE PAGO
// =============================================

export function obtenerEstadoPagoRemuneracion(
  montoFinal: string,
  montoDesembolsado: string,
): EstadoPagoRemuneracion {
  const finalCentimos = validarMontoRemuneracion(montoFinal);

  const desembolsadoCentimos = validarMontoDesembolsado(montoDesembolsado);

  if (desembolsadoCentimos > finalCentimos) {
    throw new Error("MONTO_INFERIOR_A_DESEMBOLSADO");
  }

  if (finalCentimos === 0n) {
    return "sin_importe";
  }

  if (desembolsadoCentimos === 0n) {
    return "sin_desembolso";
  }

  if (desembolsadoCentimos === finalCentimos) {
    return "pagado";
  }

  return "parcial";
}

// =============================================
// CALCULO PRINCIPAL DE REMUNERACION
// =============================================

export function calcularRemuneracion(
  datos: DatosCalculoRemuneracion,
): ResultadoCalculoRemuneracion {
  const modalidad = validarModalidadCalculo(datos.modalidad_calculo);

  const baseCentimos = validarMontoBase(datos.monto_base);

  const desembolsadoCentimos = validarMontoDesembolsado(
    datos.monto_desembolsado,
  );

  let finalCentimos = baseCentimos;

  let porcentaje: number | null = null;

  let justificacion = normalizarTextoRemuneracion(datos.justificacion_ajuste);

  // MODALIDAD 1: PAGO COMPLETO

  if (modalidad === "completo") {
    finalCentimos = baseCentimos;

    porcentaje = null;
    justificacion = null;
  }

  // MODALIDAD 2: DESCUENTO PORCENTUAL
  else if (modalidad === "porcentual") {
    porcentaje = validarPorcentajeDescuento(datos.porcentaje_descuento);

    const descuentoCentimos = calcularDescuentoPorcentualCentimos(
      baseCentimos,
      porcentaje,
    );

    finalCentimos = baseCentimos - descuentoCentimos;
  }

  // MODALIDAD 3: MONTO PERSONALIZADO
  else {
    finalCentimos = validarMontoRemuneracion(datos.monto_personalizado);

    porcentaje = null;
  }

  // VALIDAR MONTO FINAL

  if (
    finalCentimos < 0n ||
    finalCentimos > baseCentimos ||
    finalCentimos > MAXIMO_REMUNERACION_CENTIMOS
  ) {
    throw new Error("MONTO_REMUNERACION_INVALIDO");
  }

  // CALCULAR DESCUENTO DEFINITIVO

  const descuentoCentimos = baseCentimos - finalCentimos;

  // EXIGIR JUSTIFICACION

  if (descuentoCentimos > 0n && justificacion === null) {
    throw new Error("JUSTIFICACION_AJUSTE_REQUERIDA");
  }

  // PROTEGER IMPORTES DESEMBOLSADOS

  if (finalCentimos < desembolsadoCentimos) {
    throw new Error("MONTO_INFERIOR_A_DESEMBOLSADO");
  }

  // CALCULAR SALDO PENDIENTE

  const saldoCentimos = finalCentimos - desembolsadoCentimos;

  const montoFinal = centimosASolesTexto(finalCentimos);

  const montoDesembolsado = centimosASolesTexto(desembolsadoCentimos);

  // RESULTADO CONSOLIDADO

  return {
    monto_base: centimosASolesTexto(baseCentimos),

    monto_descuento: centimosASolesTexto(descuentoCentimos),

    monto_final: montoFinal,

    monto_desembolsado: montoDesembolsado,

    saldo_pendiente: centimosASolesTexto(saldoCentimos),

    modalidad_calculo: modalidad,

    porcentaje_descuento: porcentaje,

    justificacion_ajuste: justificacion,

    estado_pago: obtenerEstadoPagoRemuneracion(montoFinal, montoDesembolsado),
  };
}

// =============================================
// VALIDAR DATOS DE AJUSTE ECONOMICO
// =============================================

function validarDatosAjuste(
  datos: Record<string, unknown>,
): Pick<
  CrearRemuneracionInput,
  | "modalidad_calculo"
  | "porcentaje_descuento"
  | "monto_personalizado"
  | "justificacion_ajuste"
  | "observacion"
> {
  const modalidad = validarModalidadCalculo(datos.modalidad_calculo);

  let porcentaje: number | null = null;

  let montoPersonalizado: string | null = null;

  let justificacion = normalizarTextoRemuneracion(datos.justificacion_ajuste);

  if (modalidad === "completo") {
    justificacion = null;
  } else if (modalidad === "porcentual") {
    porcentaje = validarPorcentajeDescuento(datos.porcentaje_descuento);
  } else {
    montoPersonalizado = centimosASolesTexto(
      validarMontoRemuneracion(datos.monto_personalizado),
    );
  }

  return {
    modalidad_calculo: modalidad,

    porcentaje_descuento: porcentaje,

    monto_personalizado: montoPersonalizado,

    justificacion_ajuste: justificacion,

    observacion: normalizarTextoRemuneracion(datos.observacion),
  };
}

// =============================================
// VALIDAR CREACION
// =============================================

export function validarCrearRemuneracionInput(
  valor: unknown,
): CrearRemuneracionInput {
  const datos = validarObjeto(valor);

  return {
    trabajo_id: validarIdTrabajoRealizado(datos.trabajo_id),

    trabajo_updated_at_esperado: validarVersionTrabajo(
      datos.trabajo_updated_at_esperado,
    ),

    ...validarDatosAjuste(datos),
  };
}

// =============================================
// VALIDAR ACTUALIZACION ECONOMICA
// =============================================

export function validarActualizarRemuneracionInput(
  valor: unknown,
): ActualizarRemuneracionInput {
  const datos = validarObjeto(valor);

  return {
    id: validarIdTrabajoRealizado(datos.id),

    updated_at_esperado: validarVersionTrabajo(datos.updated_at_esperado),

    ...validarDatosAjuste(datos),
  };
}

// =============================================
// VALIDAR ESTADO ADMINISTRATIVO
// =============================================

export function validarActualizarEstadoRemuneracionInput(
  valor: unknown,
): ActualizarEstadoRemuneracionInput {
  const datos = validarObjeto(valor);

  return {
    id: validarIdTrabajoRealizado(datos.id),

    updated_at_esperado: validarVersionTrabajo(datos.updated_at_esperado),

    estado_administrativo: validarEstadoAdministrativo(
      datos.estado_administrativo,
    ),
  };
}
