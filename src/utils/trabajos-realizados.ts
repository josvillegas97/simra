import {
  CANTIDAD_TRABAJO_MAXIMA,
  HORAS_TRABAJO_MAXIMAS,
  type EstadoCumplimientoTrabajo,
  type CrearTrabajoRealizadoInput,
  type ActualizarTrabajoRealizadoInput,
  type EliminarTrabajoRealizadoInput,
} from "../types/trabajo-realizado.ts";

import {
  solesACentimos,
  centimosASolesTexto,
  calcularSubtotalCentimos,
} from "./moneda.ts";

// =============================================
// VALIDAR IDENTIFICADOR UUID
// =============================================

export function validarIdTrabajoRealizado(
  valor: unknown,
  campo = "Identificador",
): string {
  if (
    typeof valor !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      valor,
    )
  ) {
    throw new Error(`${campo} no válido.`);
  }

  return valor.toLowerCase();
}

// =============================================
// VALIDAR CANTIDAD REALIZADA
// =============================================

export function validarCantidadTrabajo(valor: unknown): number {
  if (
    typeof valor !== "number" ||
    !Number.isSafeInteger(valor) ||
    valor < 1 ||
    valor > CANTIDAD_TRABAJO_MAXIMA
  ) {
    throw new Error(
      `La cantidad realizada debe ser un entero entre 1 y ${CANTIDAD_TRABAJO_MAXIMA}.`,
    );
  }

  return valor;
}

// =============================================
// VALIDAR HORAS REGISTRADAS
// =============================================

export function validarHorasTrabajo(valor: unknown): number {
  if (
    typeof valor !== "number" ||
    !Number.isFinite(valor) ||
    valor < 0 ||
    valor > HORAS_TRABAJO_MAXIMAS ||
    !/^\d+(?:\.\d{1,2})?$/.test(String(valor))
  ) {
    throw new Error(
      "Las horas deben ser un número no negativo con un máximo de dos decimales.",
    );
  }

  return valor === 0 ? 0 : valor;
}

// =============================================
// NORMALIZAR OBSERVACION
// =============================================

export function normalizarObservacionTrabajo(valor: unknown): string | null {
  if (valor === null || valor === undefined) {
    return null;
  }

  if (typeof valor !== "string") {
    throw new Error("La observación debe ser un texto válido.");
  }

  const observacion = valor.trim();

  return observacion.length > 0 ? observacion : null;
}

// =============================================
// VALIDAR CANTIDAD ACUMULADA
// =============================================

export function validarCantidadAcumuladaTrabajo(valor: unknown): number {
  if (
    typeof valor !== "number" ||
    !Number.isSafeInteger(valor) ||
    valor < 0 ||
    valor > CANTIDAD_TRABAJO_MAXIMA
  ) {
    throw new Error("La cantidad acumulada no es válida.");
  }

  return valor;
}

// =============================================
// CALCULAR CANTIDAD PENDIENTE
// =============================================

export function calcularCantidadPendienteTrabajo(
  cantidadRequerida: number,
  cantidadRealizada: number,
): number {
  validarCantidadTrabajo(cantidadRequerida);

  validarCantidadAcumuladaTrabajo(cantidadRealizada);

  if (cantidadRealizada > cantidadRequerida) {
    throw new Error("La cantidad realizada supera la cantidad requerida.");
  }

  return cantidadRequerida - cantidadRealizada;
}

// =============================================
// VALIDAR DISPONIBILIDAD PARA NUEVO REGISTRO
// =============================================

export function validarDisponibilidadTrabajo(
  cantidadRequerida: number,
  cantidadRealizadaPrevia: number,
  nuevaCantidad: number,
): void {
  const cantidadDisponible = calcularCantidadPendienteTrabajo(
    cantidadRequerida,
    cantidadRealizadaPrevia,
  );

  validarCantidadTrabajo(nuevaCantidad);

  if (nuevaCantidad > cantidadDisponible) {
    throw new Error(
      `La cantidad realizada supera la cantidad disponible (${cantidadDisponible}).`,
    );
  }
}

// =============================================
// DETERMINAR ESTADO DE CUMPLIMIENTO
// =============================================

export function obtenerEstadoCumplimientoTrabajo(
  cantidadRequerida: number,
  cantidadRealizada: number,
): EstadoCumplimientoTrabajo {
  const cantidadPendiente = calcularCantidadPendienteTrabajo(
    cantidadRequerida,
    cantidadRealizada,
  );

  if (cantidadRealizada === 0) {
    return "pendiente";
  }

  if (cantidadPendiente === 0) {
    return "completado";
  }

  return "parcial";
}

// =============================================
// CALCULAR REMUNERACION BASE
// =============================================

export function calcularRemuneracionBaseTrabajo(
  montoUnitario: string | number,
  cantidadRealizada: number,
): string {
  validarCantidadAcumuladaTrabajo(cantidadRealizada);

  const montoCentimos = solesACentimos(montoUnitario);

  if (montoCentimos < 0n) {
    throw new Error("La tarifa unitaria no puede ser negativa.");
  }

  if (cantidadRealizada === 0) {
    return "0.00";
  }

  const subtotalCentimos = calcularSubtotalCentimos(
    montoUnitario,
    cantidadRealizada,
  );

  return centimosASolesTexto(subtotalCentimos);
}

// =============================================
// CALCULAR RESUMEN ECONOMICO
// =============================================

export function calcularResumenEconomicoTrabajo(
  cantidadRequerida: number,
  cantidadRealizada: number,
  montoUnitario: string | number,
) {
  const cantidadPendiente = calcularCantidadPendienteTrabajo(
    cantidadRequerida,
    cantidadRealizada,
  );

  const costoReal = calcularRemuneracionBaseTrabajo(
    montoUnitario,
    cantidadRequerida,
  );

  const remuneracionBase = calcularRemuneracionBaseTrabajo(
    montoUnitario,
    cantidadRealizada,
  );

  const importePendienteEjecucion = centimosASolesTexto(
    solesACentimos(costoReal) - solesACentimos(remuneracionBase),
  );

  return {
    cantidad_requerida: cantidadRequerida,

    cantidad_realizada: cantidadRealizada,

    cantidad_pendiente: cantidadPendiente,

    monto_unitario: centimosASolesTexto(solesACentimos(montoUnitario)),

    costo_real: costoReal,

    remuneracion_base: remuneracionBase,

    importe_pendiente_ejecucion: importePendienteEjecucion,

    estado_cumplimiento: obtenerEstadoCumplimientoTrabajo(
      cantidadRequerida,
      cantidadRealizada,
    ),
  };
}

// =============================================
// VALIDAR OBJETO DE ENTRADA
// =============================================

function validarObjetoTrabajo(datos: unknown): Record<string, unknown> {
  if (datos === null || typeof datos !== "object" || Array.isArray(datos)) {
    throw new Error("Los datos del trabajo realizado no son válidos.");
  }

  return datos as Record<string, unknown>;
}

// =============================================
// VALIDAR CREACION DE TRABAJO
// =============================================

export function validarCrearTrabajoRealizado(
  datos: unknown,
): CrearTrabajoRealizadoInput {
  const entrada = validarObjetoTrabajo(datos);

  return {
    asignacion_id: validarIdTrabajoRealizado(
      entrada.asignacion_id,
      "Asignación",
    ),

    componente_id: validarIdTrabajoRealizado(
      entrada.componente_id,
      "Componente económico",
    ),

    cantidad: validarCantidadTrabajo(entrada.cantidad),

    horas: validarHorasTrabajo(entrada.horas),

    observacion: normalizarObservacionTrabajo(entrada.observacion),
  };
}

// =============================================
// VALIDAR ACTUALIZACION DE TRABAJO
// =============================================

export function validarActualizarTrabajoRealizado(
  datos: unknown,
): ActualizarTrabajoRealizadoInput {
  const entrada = validarObjetoTrabajo(datos);

  return {
    id: validarIdTrabajoRealizado(entrada.id, "Trabajo realizado"),

    updated_at_esperado: validarVersionTrabajo(entrada.updated_at_esperado),

    cantidad: validarCantidadTrabajo(entrada.cantidad),

    horas: validarHorasTrabajo(entrada.horas),

    observacion: normalizarObservacionTrabajo(entrada.observacion),
  };
}

// =============================================
// VALIDAR VERSION DEL TRABAJO
// =============================================

export function validarVersionTrabajo(valor: unknown): string {
  if (
    typeof valor !== "string" ||
    valor.trim() === "" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(
      valor,
    ) ||
    !Number.isFinite(Date.parse(valor))
  ) {
    throw new Error(
      "La versión del trabajo no es válida. Actualice la información.",
    );
  }

  return valor;
}

// =============================================
// VALIDAR ELIMINACION DE TRABAJO
// =============================================

export function validarEliminarTrabajoRealizado(
  datos: unknown,
): EliminarTrabajoRealizadoInput {
  const entrada = validarObjetoTrabajo(datos);

  return {
    id: validarIdTrabajoRealizado(entrada.id, "Trabajo realizado"),
    updated_at_esperado: validarVersionTrabajo(entrada.updated_at_esperado),
  };
}
