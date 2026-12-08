import type { ServicioAsesorResumen } from "../types/asesor.ts";

import type {
  FiltrosReporteAsesores,
  CatalogosReporteAsesores,
  ReporteAsesores,
} from "../types/reporte-asesores.ts";

import { obtenerResumenAsesores } from "./indicadores-asesores.ts";

import { solesACentimos } from "./moneda.ts";

// =============================================
// OBTENER ANIO ACADEMICO
// =============================================

export function obtenerAnioAsesoria(codigo: string): number | null {
  const coincidencia = /^(\d{4})-/.exec(codigo);

  return coincidencia ? Number(coincidencia[1]) : null;
}

// =============================================
// OBTENER ANIOS DISPONIBLES
// =============================================

export function obtenerAniosReporteAsesores(
  semestres: readonly { codigo: string }[],
): number[] {
  const anios = new Set<number>();

  for (const semestre of semestres) {
    const anio = obtenerAnioAsesoria(semestre.codigo);

    if (anio !== null) {
      anios.add(anio);
    }
  }

  return [...anios].sort((a, b) => b - a);
}

// =============================================
// FILTRAR POR ANIO
// =============================================

export function filtrarAsesoriasPorAnio<T extends ServicioAsesorResumen>(
  servicios: readonly T[],
  anio?: number,
): T[] {
  if (anio === undefined) {
    return [...servicios];
  }

  if (!Number.isInteger(anio) || anio < 1000 || anio > 9999) {
    throw new Error("ANIO_REPORTE_ASESOR_INVALIDO");
  }

  return servicios.filter(
    (servicio) => obtenerAnioAsesoria(servicio.semestre_codigo) === anio,
  );
}

// =============================================
// CALCULAR AVANCE DE PAGOS
// =============================================

export function calcularAvancePagoAsesores(
  reconocido: string,
  desembolsado: string,
): number | null {
  const total = solesACentimos(reconocido);

  const pagado = solesACentimos(desembolsado);

  if (total < 0n || pagado < 0n || pagado > total) {
    throw new Error("AVANCE_PAGO_ASESOR_INCONSISTENTE");
  }

  if (total === 0n) {
    return null;
  }

  const porcentaje = (pagado * 10000n + total / 2n) / total;

  return Number(porcentaje) / 100;
}

// =============================================
// GENERAR REPORTE
// =============================================

export function generarReporteAsesores(
  registros: readonly ServicioAsesorResumen[],

  catalogos: CatalogosReporteAsesores,

  filtros: FiltrosReporteAsesores = {},
): ReporteAsesores {
  const serviciosPorAnio = filtrarAsesoriasPorAnio(registros, filtros.anio);

  const resumen = obtenerResumenAsesores(serviciosPorAnio, filtros);

  return {
    filtros: { ...filtros },

    catalogos: {
      ...catalogos,

      anios: obtenerAniosReporteAsesores(catalogos.semestres),
    },

    indicadores: resumen.indicadores,

    consolidado_asesores: resumen.consolidado_asesores,

    servicios: resumen.servicios,

    porcentaje_desembolsado: calcularAvancePagoAsesores(
      resumen.indicadores.monto_total,
      resumen.indicadores.monto_desembolsado,
    ),

    generado_en: new Date().toISOString(),
  };
}
