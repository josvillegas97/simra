import type {
  FuentesReporteCostosCiclo,
  ReporteCostosCiclo,
} from "../types/reporte-costos-ciclo.ts";

import type {
  FiltrosReporteConsolidado,
  IndicadoresReporteConsolidado,
  EstadoPresupuestarioConsolidado,
  ReporteConsolidado,
} from "../types/reporte-consolidado.ts";

import {
  generarReporteCostosCiclo,
  obtenerPresupuestoPeriodoReporte,
  FILTROS_REPORTE_COSTOS_INICIALES,
} from "./reportes-costos-ciclo.ts";

import { solesACentimos, centimosASolesTexto } from "./moneda.ts";

// =============================================
// SUMAR IMPORTES OPCIONALES
// =============================================

export function sumarImportesConsolidado(
  importes: readonly (string | null)[],
): string | null {
  if (importes.length === 0) {
    return null;
  }

  let total = 0n;

  for (const importe of importes) {
    if (importe === null) {
      return null;
    }

    const centimos = solesACentimos(importe);

    if (centimos < 0n) {
      throw new Error("IMPORTE_CONSOLIDADO_NEGATIVO");
    }

    total += centimos;
  }

  return centimosASolesTexto(total);
}

// =============================================
// RESTAR IMPORTES OPCIONALES
// =============================================

export function restarImportesConsolidado(
  primero: string | null,
  segundo: string | null,
): string | null {
  if (primero === null || segundo === null) {
    return null;
  }

  return centimosASolesTexto(solesACentimos(primero) - solesACentimos(segundo));
}

// =============================================
// CALCULAR PORCENTAJES
// =============================================

export function calcularPorcentajeConsolidado(
  numerador: string | null,
  denominador: string | null,
): number | null {
  if (numerador === null || denominador === null) {
    return null;
  }

  const parte = solesACentimos(numerador);

  const total = solesACentimos(denominador);

  if (parte < 0n || total < 0n) {
    throw new Error("PORCENTAJE_CONSOLIDADO_INVALIDO");
  }

  if (total === 0n) {
    return null;
  }

  const porcentaje = (parte * 10000n + total / 2n) / total;

  if (porcentaje > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error("PORCENTAJE_CONSOLIDADO_FUERA_DE_RANGO");
  }

  return Number(porcentaje) / 100;
}

// =============================================
// ESTADO PRESUPUESTARIO
// =============================================

export function obtenerEstadoPresupuestario(
  saldo: string | null,
  cantidadSemestres: number,
): EstadoPresupuestarioConsolidado {
  if (cantidadSemestres === 0) {
    return "sin_resultados";
  }

  if (saldo === null) {
    return "incompleto";
  }

  const centimos = solesACentimos(saldo);

  if (centimos < 0n) {
    return "deficit";
  }

  if (centimos > 0n) {
    return "superavit";
  }

  return "equilibrado";
}

// =============================================
// CALCULAR INDICADORES FINANCIEROS
// =============================================

export function calcularIndicadoresConsolidado(
  reporte: ReporteCostosCiclo,
  presupuesto: string | null,
): IndicadoresReporteConsolidado {
  const totales = reporte.totales;

  const cantidadSemestres = reporte.semestres.length;

  const totalReconocido =
    cantidadSemestres === 0 ? null : totales.gasto_conocido;

  const totalDesembolsado =
    cantidadSemestres === 0
      ? null
      : sumarImportesConsolidado([
          totales.desembolsado_docentes,
          totales.desembolsado_asesores,
        ]);

  const totalPendiente =
    cantidadSemestres === 0
      ? null
      : sumarImportesConsolidado([
          totales.pendiente_docentes,
          totales.pendiente_asesores,
        ]);

  // Verificar obligaciones reconocidas.

  if (
    totalReconocido !== null &&
    totalDesembolsado !== null &&
    totalPendiente !== null
  ) {
    const reconocido = solesACentimos(totalReconocido);

    const desembolsado = solesACentimos(totalDesembolsado);

    const pendiente = solesACentimos(totalPendiente);

    if (reconocido !== desembolsado + pendiente) {
      throw new Error("OBLIGACIONES_CONSOLIDADO_INCONSISTENTES");
    }
  }

  // Reutilizar el gasto proyectado del motor original.

  const gastoProyectado =
    cantidadSemestres === 0 ? null : totales.gasto_proyectado;

  const saldoPresupuestario = restarImportesConsolidado(
    presupuesto,
    gastoProyectado,
  );

  return {
    cantidad_semestres: cantidadSemestres,

    cantidad_cursos: totales.cantidad_cursos,

    cursos_valorizados: totales.cursos_valorizados,

    cursos_sin_valorizar: totales.cursos_sin_valorizar,

    costo_materiales_conocido: totales.costo_materiales_conocido,

    costo_materiales: totales.costo_materiales,

    valorizacion_completa: totales.valorizacion_completa,

    presupuesto_asignado: presupuesto,

    remuneracion_base: totales.remuneracion_base,

    descuentos_docentes: totales.descuentos_docentes,

    pago_docentes: totales.pago_docentes,

    desembolsado_docentes: totales.desembolsado_docentes,

    pendiente_docentes: totales.pendiente_docentes,

    pago_asesores: totales.pago_asesores,

    desembolsado_asesores: totales.desembolsado_asesores,

    pendiente_asesores: totales.pendiente_asesores,

    equipo_extras: totales.equipo_extras,

    disenadores_externos: totales.disenadores_externos,

    total_diseno: totales.total_diseno,

    total_reconocido: totalReconocido,

    total_desembolsado: totalDesembolsado,

    total_pendiente: totalPendiente,

    gasto_proyectado: gastoProyectado,

    saldo_a_favor: totales.saldo_a_favor,

    saldo_final_academico: totales.saldo_final_proyectado,

    saldo_presupuestario: saldoPresupuestario,

    porcentaje_comprometido: calcularPorcentajeConsolidado(
      gastoProyectado,
      presupuesto,
    ),

    porcentaje_desembolsado: calcularPorcentajeConsolidado(
      totalDesembolsado,
      totalReconocido,
    ),

    estado_presupuestario: obtenerEstadoPresupuestario(
      saldoPresupuestario,
      cantidadSemestres,
    ),

    informacion_financiera_completa:
      cantidadSemestres > 0 &&
      presupuesto !== null &&
      totalReconocido !== null &&
      totalDesembolsado !== null &&
      totalPendiente !== null &&
      gastoProyectado !== null,
  };
}

// =============================================
// GENERAR REPORTE CONSOLIDADO
// =============================================

export function generarReporteConsolidado(
  fuentes: FuentesReporteCostosCiclo,
  filtros: FiltrosReporteConsolidado = {},
): ReporteConsolidado {
  const reporte = generarReporteCostosCiclo(fuentes, {
    ...FILTROS_REPORTE_COSTOS_INICIALES,

    anio: filtros.anio ?? null,

    semestre_id: filtros.semestre_id ?? null,
  });

  const presupuesto = obtenerPresupuestoPeriodoReporte(
    fuentes,
    reporte.filtros,
  );

  return {
    filtros: { ...filtros },

    catalogos: {
      anios: reporte.catalogos.anios,

      semestres: reporte.catalogos.semestres,
    },

    indicadores: calcularIndicadoresConsolidado(reporte, presupuesto),

    semestres: reporte.semestres,

    ciclos: reporte.filas,

    importes_no_distribuidos: reporte.importes_no_distribuidos,

    advertencias: reporte.advertencias,

    generado_en: reporte.generado_en,
  };
}
