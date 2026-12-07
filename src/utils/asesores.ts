import {
  TIPOS_ASESOR,
  MODALIDADES_ASESORIA,
  type TipoAsesor,
  type ModalidadAsesoria,
  type EstadoAdministrativoAsesor,
  type CrearAsesorInput,
  type ActualizarAsesorInput,
  type DatosServicioAsesor,
  type CrearServicioAsesorInput,
  type CrearServiciosAsesorMasivoInput,
  type ActualizarServicioAsesorInput,
  type RegistrarDesembolsoAsesorInput,
  type DatosCalculoAsesoria,
  type ResultadoCalculoAsesoria,
  type DatosCalculoDesembolsoAsesor,
  type ResultadoCalculoDesembolsoAsesor,
  type DistribucionDesembolsoAsesor,
  type RegistrarDesembolsoAsesorAgrupadoInput,
  type DatosDistribucionDesembolsoAsesor,
  type ResultadoDistribucionDesembolsoAsesor,
} from "../types/asesor.ts";

import { solesACentimos, centimosASolesTexto } from "./moneda.ts";

import {
  validarIdTrabajoRealizado,
  validarVersionTrabajo,
} from "./trabajos-realizados.ts";

import { validarFechaDesembolso } from "./desembolsos.ts";

import { validarEstadoAdministrativo } from "./remuneraciones.ts";

// =============================================
// CONSTANTES
// =============================================

export const TARIFA_REFERENCIAL_CURSO = "800.00";

export const TARIFA_ASESORIA_MAXIMA = "9999999999.99";

export const MONTO_ASESORIA_MAXIMO = "999999999999.99";

export const CANTIDAD_ASESORIA_MAXIMA = 2147483647;

export const MAXIMO_SERVICIOS_MASIVOS = 100;

export const MAXIMO_DESEMBOLSOS_AGRUPADOS = 100;

export const MONTO_DESEMBOLSO_AGRUPADO_MAXIMO = "99999999999999.00";

// =============================================
// VALIDACIONES GENERALES
// =============================================

function obtenerDatos(valor: unknown): Record<string, unknown> {
  if (typeof valor !== "object" || valor === null || Array.isArray(valor)) {
    throw new Error("DATOS_ASESOR_INVALIDOS");
  }

  return valor as Record<string, unknown>;
}

export function normalizarTextoAsesor(valor: unknown): string | null {
  if (valor === null || valor === undefined) {
    return null;
  }

  if (typeof valor !== "string") {
    throw new Error("TEXTO_ASESOR_INVALIDO");
  }

  return valor.trim() || null;
}

export function validarTipoAsesor(valor: unknown): TipoAsesor {
  if (
    typeof valor !== "string" ||
    !TIPOS_ASESOR.includes(valor as TipoAsesor)
  ) {
    throw new Error("TIPO_ASESOR_INVALIDO");
  }

  return valor as TipoAsesor;
}

export function validarModalidadAsesoria(valor: unknown): ModalidadAsesoria {
  if (
    typeof valor !== "string" ||
    !MODALIDADES_ASESORIA.includes(valor as ModalidadAsesoria)
  ) {
    throw new Error("MODALIDAD_ASESORIA_INVALIDA");
  }

  return valor as ModalidadAsesoria;
}

export function validarEstadoAsesor(valor: unknown): boolean {
  if (typeof valor !== "boolean") {
    throw new Error("ESTADO_ASESOR_INVALIDO");
  }

  return valor;
}

export function validarCantidadAsesoria(valor: unknown): number {
  if (
    typeof valor !== "number" ||
    !Number.isInteger(valor) ||
    valor <= 0 ||
    valor > CANTIDAD_ASESORIA_MAXIMA
  ) {
    throw new Error("CANTIDAD_ASESORIA_INVALIDA");
  }

  return valor;
}

// =============================================
// VALIDACIONES MONETARIAS
// =============================================

function validarImporteLimitado(
  valor: unknown,
  maximo: string,
  codigoError: string,
): bigint {
  if (typeof valor !== "string" && typeof valor !== "number") {
    throw new Error(codigoError);
  }

  let centimos: bigint;

  try {
    centimos = solesACentimos(valor);
  } catch {
    throw new Error(codigoError);
  }

  if (centimos < 0n || centimos > solesACentimos(maximo)) {
    throw new Error(codigoError);
  }

  return centimos;
}

export function validarTarifaAsesoria(valor: unknown): bigint {
  return validarImporteLimitado(
    valor,
    TARIFA_ASESORIA_MAXIMA,
    "TARIFA_ASESORIA_INVALIDA",
  );
}

export function validarMontoAsesoria(valor: unknown): bigint {
  return validarImporteLimitado(
    valor,
    MONTO_ASESORIA_MAXIMO,
    "TOTAL_ASESORIA_INVALIDO",
  );
}

export function validarMontoDesembolsadoAsesor(valor: unknown): bigint {
  return validarImporteLimitado(
    valor,
    MONTO_ASESORIA_MAXIMO,
    "SALDO_ASESORIA_INVALIDO",
  );
}

export function validarMontoDesembolsoAsesor(valor: unknown): bigint {
  const monto = validarImporteLimitado(
    valor,
    MONTO_ASESORIA_MAXIMO,
    "MONTO_DESEMBOLSO_ASESOR_INVALIDO",
  );

  if (monto <= 0n) {
    throw new Error("MONTO_DESEMBOLSO_ASESOR_INVALIDO");
  }

  return monto;
}

// =============================================
// TARIFAS REFERENCIALES
// =============================================

export function obtenerTarifaReferencialAsesoria(
  modalidad: ModalidadAsesoria,
): string | null {
  validarModalidadAsesoria(modalidad);

  return modalidad === "curso" ? TARIFA_REFERENCIAL_CURSO : null;
}

// =============================================
// IDENTIDAD DEL ASESOR
// =============================================

export function validarCrearAsesorInput(valor: unknown): CrearAsesorInput {
  const datos = obtenerDatos(valor);

  const tipo = validarTipoAsesor(datos.tipo_asesor);

  if (tipo === "docente") {
    if (!datos.docente_id) {
      throw new Error("DOCENTE_ASESOR_REQUERIDO");
    }

    return {
      tipo_asesor: tipo,
      docente_id: validarIdTrabajoRealizado(datos.docente_id),
      nombres: null,
      apellidos: null,
      razon_social: null,
    };
  }

  if (tipo === "persona_externa") {
    const nombres = normalizarTextoAsesor(datos.nombres);

    const apellidos = normalizarTextoAsesor(datos.apellidos);

    if (!nombres || !apellidos) {
      throw new Error("NOMBRE_ASESOR_REQUERIDO");
    }

    return {
      tipo_asesor: tipo,
      docente_id: null,
      nombres,
      apellidos,
      razon_social: null,
    };
  }

  const razonSocial = normalizarTextoAsesor(datos.razon_social);

  if (!razonSocial) {
    throw new Error("RAZON_SOCIAL_REQUERIDA");
  }

  return {
    tipo_asesor: tipo,
    docente_id: null,
    nombres: null,
    apellidos: null,
    razon_social: razonSocial,
  };
}

export function validarActualizarAsesorInput(
  valor: unknown,
): ActualizarAsesorInput {
  const datos = obtenerDatos(valor);

  return {
    id: validarIdTrabajoRealizado(datos.id),

    updated_at_esperado: validarVersionTrabajo(datos.updated_at_esperado),

    nombres: normalizarTextoAsesor(datos.nombres),

    apellidos: normalizarTextoAsesor(datos.apellidos),

    razon_social: normalizarTextoAsesor(datos.razon_social),

    activo: validarEstadoAsesor(datos.activo),
  };
}

// =============================================
// CALCULAR IMPORTE DEL SERVICIO
// =============================================

export function calcularTotalAsesoria(
  cantidad: number,
  montoUnitario: string,
): string {
  const unidades = validarCantidadAsesoria(cantidad);

  const tarifa = validarTarifaAsesoria(montoUnitario);

  const total = BigInt(unidades) * tarifa;

  if (total > solesACentimos(MONTO_ASESORIA_MAXIMO)) {
    throw new Error("TOTAL_ASESORIA_INVALIDO");
  }

  return centimosASolesTexto(total);
}

// =============================================
// ESTADO FINANCIERO DEL SERVICIO
// =============================================

export function calcularAsesoria(
  datos: DatosCalculoAsesoria,
): ResultadoCalculoAsesoria {
  const cantidad = validarCantidadAsesoria(datos.cantidad);

  const tarifa = validarTarifaAsesoria(datos.monto_unitario);

  const total = solesACentimos(
    calcularTotalAsesoria(cantidad, datos.monto_unitario),
  );

  const desembolsado = validarMontoDesembolsadoAsesor(datos.monto_desembolsado);

  if (desembolsado > total) {
    throw new Error("TOTAL_ASESORIA_INFERIOR_A_DESEMBOLSADO");
  }

  const saldo = total - desembolsado;

  let estadoPago: ResultadoCalculoAsesoria["estado_pago"];

  if (total === 0n) {
    estadoPago = "sin_importe";
  } else if (saldo === 0n) {
    estadoPago = "pagado";
  } else if (desembolsado > 0n) {
    estadoPago = "parcial";
  } else {
    estadoPago = "sin_desembolso";
  }

  return {
    cantidad,

    monto_unitario: centimosASolesTexto(tarifa),

    monto_total: centimosASolesTexto(total),

    monto_desembolsado: centimosASolesTexto(desembolsado),

    saldo_pendiente: centimosASolesTexto(saldo),

    estado_pago: estadoPago,
  };
}

// =============================================
// VALIDAR SERVICIOS
// =============================================

export function validarDatosServicioAsesor(
  valor: unknown,
): DatosServicioAsesor {
  const datos = obtenerDatos(valor);

  const cantidad = validarCantidadAsesoria(datos.cantidad);

  const tarifa = centimosASolesTexto(
    validarTarifaAsesoria(datos.monto_unitario),
  );

  calcularTotalAsesoria(cantidad, tarifa);

  return {
    escuela_id: validarIdTrabajoRealizado(datos.escuela_id),

    modalidad: validarModalidadAsesoria(datos.modalidad),

    cantidad,

    monto_unitario: tarifa,

    descripcion: normalizarTextoAsesor(datos.descripcion),

    observacion: normalizarTextoAsesor(datos.observacion),
  };
}

export function validarCrearServicioAsesorInput(
  valor: unknown,
): CrearServicioAsesorInput {
  const datos = obtenerDatos(valor);

  return {
    asesor_id: validarIdTrabajoRealizado(datos.asesor_id),

    semestre_id: validarIdTrabajoRealizado(datos.semestre_id),

    ...validarDatosServicioAsesor(datos),
  };
}

// =============================================
// VALIDAR REGISTRO MASIVO
// =============================================

export function validarCrearServiciosAsesorMasivoInput(
  valor: unknown,
): CrearServiciosAsesorMasivoInput {
  const datos = obtenerDatos(valor);

  if (!Array.isArray(datos.servicios)) {
    throw new Error("SERVICIOS_ASESOR_INVALIDOS");
  }

  if (
    datos.servicios.length === 0 ||
    datos.servicios.length > MAXIMO_SERVICIOS_MASIVOS
  ) {
    throw new Error("CANTIDAD_SERVICIOS_ASESOR_INVALIDA");
  }

  return {
    operacion_id: validarIdTrabajoRealizado(datos.operacion_id),
    asesor_id: validarIdTrabajoRealizado(datos.asesor_id),
    semestre_id: validarIdTrabajoRealizado(datos.semestre_id),
    servicios: datos.servicios.map(validarDatosServicioAsesor),
  };
}

export function calcularTotalServiciosAsesor(
  servicios: readonly {
    cantidad: number;
    monto_unitario: string;
  }[],
): string {
  let total = 0n;

  for (const servicio of servicios) {
    total += solesACentimos(
      calcularTotalAsesoria(servicio.cantidad, servicio.monto_unitario),
    );
  }

  return centimosASolesTexto(total);
}

// =============================================
// VALIDAR ACTUALIZACION DE SERVICIO
// =============================================

export function validarActualizarServicioAsesorInput(
  valor: unknown,
): ActualizarServicioAsesorInput {
  const datos = obtenerDatos(valor);

  const cantidad = validarCantidadAsesoria(datos.cantidad);

  const tarifa = centimosASolesTexto(
    validarTarifaAsesoria(datos.monto_unitario),
  );

  calcularTotalAsesoria(cantidad, tarifa);

  return {
    id: validarIdTrabajoRealizado(datos.id),

    updated_at_esperado: validarVersionTrabajo(datos.updated_at_esperado),

    modalidad: validarModalidadAsesoria(datos.modalidad),

    cantidad,

    monto_unitario: tarifa,

    descripcion: normalizarTextoAsesor(datos.descripcion),

    observacion: normalizarTextoAsesor(datos.observacion),

    estado_administrativo: validarEstadoAdministrativo(
      datos.estado_administrativo,
    ) as EstadoAdministrativoAsesor,
  };
}

// =============================================
// VALIDAR AJUSTES ECONOMICOS
// =============================================

export function validarAjusteServicioAsesor(
  anterior: {
    modalidad: ModalidadAsesoria;
    cantidad: number;
    monto_unitario: string;
    monto_desembolsado: string;
  },

  nuevo: {
    modalidad: ModalidadAsesoria;
    cantidad: number;
    monto_unitario: string;
    observacion: string | null;
  },
): void {
  validarModalidadAsesoria(anterior.modalidad);
  validarModalidadAsesoria(nuevo.modalidad);

  validarCantidadAsesoria(anterior.cantidad);
  validarCantidadAsesoria(nuevo.cantidad);

  const tarifaAnterior = validarTarifaAsesoria(anterior.monto_unitario);

  const tarifaNueva = validarTarifaAsesoria(nuevo.monto_unitario);

  const desembolsado = validarMontoDesembolsadoAsesor(
    anterior.monto_desembolsado,
  );

  if (desembolsado > 0n && nuevo.modalidad !== anterior.modalidad) {
    throw new Error("MODALIDAD_ASESORIA_PROTEGIDA");
  }

  const totalNuevo = solesACentimos(
    calcularTotalAsesoria(nuevo.cantidad, nuevo.monto_unitario),
  );

  if (totalNuevo < desembolsado) {
    throw new Error("TOTAL_ASESORIA_INFERIOR_A_DESEMBOLSADO");
  }

  const cambioEconomico =
    anterior.modalidad !== nuevo.modalidad ||
    anterior.cantidad !== nuevo.cantidad ||
    tarifaAnterior !== tarifaNueva;

  if (cambioEconomico && !normalizarTextoAsesor(nuevo.observacion)) {
    throw new Error("JUSTIFICACION_ASESORIA_REQUERIDA");
  }
}

// =============================================
// CALCULAR DESEMBOLSO
// =============================================

export function calcularDesembolsoAsesor(
  datos: DatosCalculoDesembolsoAsesor,
): ResultadoCalculoDesembolsoAsesor {
  const total = validarMontoAsesoria(datos.monto_total);

  const anterior = validarMontoDesembolsadoAsesor(datos.monto_desembolsado);

  if (anterior > total) {
    throw new Error("SALDO_ASESORIA_INVALIDO");
  }

  const saldoAnterior = total - anterior;

  if (saldoAnterior === 0n) {
    throw new Error("ASESORIA_SIN_SALDO_PENDIENTE");
  }

  let nuevoPago: bigint;

  if (datos.modalidad_pago === "completo") {
    nuevoPago = saldoAnterior;
  } else if (datos.modalidad_pago === "parcial") {
    nuevoPago = validarMontoDesembolsoAsesor(datos.monto_parcial);
  } else {
    throw new Error("MODALIDAD_PAGO_INVALIDA");
  }

  if (nuevoPago > saldoAnterior) {
    throw new Error("DESEMBOLSO_ASESOR_SUPERA_SALDO");
  }

  const desembolsadoFinal = anterior + nuevoPago;

  const saldoFinal = total - desembolsadoFinal;

  return {
    monto_total: centimosASolesTexto(total),

    monto_desembolsado_anterior: centimosASolesTexto(anterior),

    saldo_pendiente_anterior: centimosASolesTexto(saldoAnterior),

    monto_desembolso: centimosASolesTexto(nuevoPago),

    monto_desembolsado_final: centimosASolesTexto(desembolsadoFinal),

    saldo_pendiente_final: centimosASolesTexto(saldoFinal),

    pago_completado: saldoFinal === 0n,
  };
}

// =============================================
// VALIDAR REGISTRO DE DESEMBOLSO
// =============================================

export function validarRegistrarDesembolsoAsesorInput(
  valor: unknown,
): RegistrarDesembolsoAsesorInput {
  const datos = obtenerDatos(valor);

  let fecha: string;

  try {
    fecha = validarFechaDesembolso(datos.fecha);
  } catch {
    throw new Error("FECHA_DESEMBOLSO_ASESOR_INVALIDA");
  }

  return {
    pago_asesor_id: validarIdTrabajoRealizado(datos.pago_asesor_id),

    updated_at_esperado: validarVersionTrabajo(datos.updated_at_esperado),

    operacion_id: validarIdTrabajoRealizado(datos.operacion_id),

    fecha,

    monto: centimosASolesTexto(validarMontoDesembolsoAsesor(datos.monto)),

    referencia: normalizarTextoAsesor(datos.referencia),

    observacion: normalizarTextoAsesor(datos.observacion),
  };
}

// =============================================
// HISTORIAL DE DESEMBOLSOS
// =============================================

export function sumarDesembolsosAsesor(
  desembolsos: readonly { monto: string }[],
): string {
  let total = 0n;

  for (const desembolso of desembolsos) {
    total += validarMontoDesembolsoAsesor(desembolso.monto);
  }

  return centimosASolesTexto(total);
}

export function verificarHistorialDesembolsosAsesor(
  desembolsos: readonly { monto: string }[],
  montoDesembolsado: string,
): void {
  const totalHistorial = solesACentimos(sumarDesembolsosAsesor(desembolsos));

  const totalRegistrado = validarMontoDesembolsadoAsesor(montoDesembolsado);

  if (totalHistorial !== totalRegistrado) {
    throw new Error("HISTORIAL_DESEMBOLSOS_ASESOR_INCONSISTENTE");
  }
}

// =============================================
// IMPORTE DE DESEMBOLSO AGRUPADO
// =============================================

export function validarMontoDesembolsoAgrupadoAsesor(valor: unknown): bigint {
  const monto = validarImporteLimitado(
    valor,
    MONTO_DESEMBOLSO_AGRUPADO_MAXIMO,
    "MONTO_GRUPO_DESEMBOLSO_INVALIDO",
  );

  if (monto <= 0n) {
    throw new Error("MONTO_GRUPO_DESEMBOLSO_INVALIDO");
  }

  return monto;
}

// =============================================
// VALIDAR DETALLE DE DISTRIBUCION
// =============================================

export function validarDistribucionDesembolsoAsesor(
  valor: unknown,
): DistribucionDesembolsoAsesor {
  const datos = obtenerDatos(valor);

  return {
    pago_asesor_id: validarIdTrabajoRealizado(datos.pago_asesor_id),
    operacion_id: validarIdTrabajoRealizado(datos.operacion_id),
    updated_at_esperado: validarVersionTrabajo(datos.updated_at_esperado),
    monto: centimosASolesTexto(validarMontoDesembolsoAsesor(datos.monto)),
  };
}

// =============================================
// VALIDAR DESEMBOLSO AGRUPADO
// =============================================

export function validarRegistrarDesembolsoAsesorAgrupadoInput(
  valor: unknown,
): RegistrarDesembolsoAsesorAgrupadoInput {
  const datos = obtenerDatos(valor);

  if (!Array.isArray(datos.distribucion)) {
    throw new Error("DISTRIBUCION_DESEMBOLSO_INVALIDA");
  }

  if (
    datos.distribucion.length < 1 ||
    datos.distribucion.length > MAXIMO_DESEMBOLSOS_AGRUPADOS
  ) {
    throw new Error("CANTIDAD_DESEMBOLSOS_GRUPO_INVALIDA");
  }

  const distribucion = datos.distribucion.map(
    validarDistribucionDesembolsoAsesor,
  );

  const serviciosIds = new Set<string>();
  const operacionesIds = new Set<string>();

  let totalDistribuido = 0n;

  for (const registro of distribucion) {
    if (serviciosIds.has(registro.pago_asesor_id)) {
      throw new Error("SERVICIO_DUPLICADO_GRUPO_DESEMBOLSO");
    }

    if (operacionesIds.has(registro.operacion_id)) {
      throw new Error("OPERACION_DUPLICADA_GRUPO_DESEMBOLSO");
    }

    serviciosIds.add(registro.pago_asesor_id);
    operacionesIds.add(registro.operacion_id);

    totalDistribuido += validarMontoDesembolsoAsesor(registro.monto);
  }

  const total = validarMontoDesembolsoAgrupadoAsesor(datos.monto_total);

  if (total !== totalDistribuido) {
    throw new Error("DISTRIBUCION_NO_COINCIDE_MONTO_TOTAL");
  }

  let fecha: string;

  try {
    fecha = validarFechaDesembolso(datos.fecha);
  } catch {
    throw new Error("FECHA_DESEMBOLSO_ASESOR_INVALIDA");
  }

  return {
    operacion_id: validarIdTrabajoRealizado(datos.operacion_id),
    asesor_id: validarIdTrabajoRealizado(datos.asesor_id),
    semestre_id: validarIdTrabajoRealizado(datos.semestre_id),
    fecha,
    monto_total: centimosASolesTexto(total),
    referencia: normalizarTextoAsesor(datos.referencia),
    observacion: normalizarTextoAsesor(datos.observacion),
    distribucion: distribucion.sort((a, b) =>
      a.pago_asesor_id.localeCompare(b.pago_asesor_id),
    ),
  };
}

// =============================================
// CALCULAR DISTRIBUCION DEL DESEMBOLSO
// =============================================

export function calcularDistribucionDesembolsoAsesor(
  montoTotal: string,
  servicios: readonly DatosDistribucionDesembolsoAsesor[],
): ResultadoDistribucionDesembolsoAsesor {
  const total = validarMontoDesembolsoAgrupadoAsesor(montoTotal);

  if (servicios.length < 1 || servicios.length > MAXIMO_DESEMBOLSOS_AGRUPADOS) {
    throw new Error("CANTIDAD_DESEMBOLSOS_GRUPO_INVALIDA");
  }

  const identificadores = new Set<string>();

  let disponible = 0n;
  let distribuido = 0n;

  for (const servicio of servicios) {
    const id = validarIdTrabajoRealizado(servicio.pago_asesor_id);

    if (identificadores.has(id)) {
      throw new Error("SERVICIO_DUPLICADO_GRUPO_DESEMBOLSO");
    }

    identificadores.add(id);

    const saldo = validarMontoAsesoria(servicio.saldo_pendiente);

    // Durante la previsualizacion se permite cero.
    const monto = validarMontoAsesoria(servicio.monto);

    if (monto > saldo) {
      throw new Error("DESEMBOLSO_ASESOR_SUPERA_SALDO");
    }

    disponible += saldo;
    distribuido += monto;
  }

  if (total > disponible) {
    throw new Error("MONTO_GRUPO_SUPERA_SALDO_DISPONIBLE");
  }

  if (distribuido > total) {
    throw new Error("DISTRIBUCION_SUPERA_MONTO_TOTAL");
  }

  return {
    total_disponible: centimosASolesTexto(disponible),

    monto_distribuido: centimosASolesTexto(distribuido),

    monto_sin_distribuir: centimosASolesTexto(total - distribuido),

    saldo_pendiente_final: centimosASolesTexto(disponible - distribuido),

    distribucion_completa: distribuido === total,
  };
}
