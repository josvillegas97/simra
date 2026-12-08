import type { EquiposDisenoSemestral } from "../types/monto-equipo-diseno.ts";

import type {
  FiltrosReporteDisenadores,
  CatalogosReporteDisenadores,
  IndicadoresReporteDisenadores,
  ReporteDisenadores,
} from "../types/reporte-disenadores.ts";

import { calcularMontosEquiposDiseno } from "./montos-equipos-diseno.ts";

import { solesACentimos, centimosASolesTexto } from "./moneda.ts";

// =============================================
// OBTENER ANIO ACADEMICO
// =============================================

export function obtenerAnioDiseno(codigo: string): number | null {
  const coincidencia = /^([1-9]\d{3})-/.exec(codigo);

  return coincidencia ? Number(coincidencia[1]) : null;
}

// =============================================
// VALIDAR FUENTES
// =============================================

export function validarSemestresReporteDisenadores(
  semestres: readonly EquiposDisenoSemestral[],
): void {
  const identificadores = new Set<string>();

  for (const semestre of semestres) {
    if (identificadores.has(semestre.semestre_id)) {
      throw new Error("SEMESTRE_REPORTE_DISENO_DUPLICADO");
    }

    identificadores.add(semestre.semestre_id);

    const calculado = calcularMontosEquiposDiseno({
      equipo_extras: semestre.equipo_extras,

      disenadores_externos: semestre.disenadores_externos,
    });

    if (
      calculado.equipo_extras !== semestre.equipo_extras ||
      calculado.disenadores_externos !== semestre.disenadores_externos ||
      calculado.monto_total !== semestre.monto_total ||
      calculado.monto_registrado !== semestre.monto_registrado ||
      calculado.estado !== semestre.estado ||
      calculado.configuracion_completa !== semestre.configuracion_completa
    ) {
      throw new Error("SEMESTRE_REPORTE_DISENO_INCONSISTENTE");
    }
  }
}

// =============================================
// GENERAR CATALOGOS
// =============================================

export function obtenerCatalogosReporteDisenadores(
  semestres: readonly EquiposDisenoSemestral[],
): CatalogosReporteDisenadores {
  const anios = new Set<number>();

  for (const semestre of semestres) {
    const anio = obtenerAnioDiseno(semestre.semestre_codigo);

    if (anio !== null) {
      anios.add(anio);
    }
  }

  return {
    anios: [...anios].sort((a, b) => b - a),

    semestres: semestres.map((semestre) => ({
      id: semestre.semestre_id,
      codigo: semestre.semestre_codigo,
    })),
  };
}

// =============================================
// FILTRAR SEMESTRES
// =============================================

export function filtrarSemestresReporteDisenadores(
  semestres: readonly EquiposDisenoSemestral[],

  filtros: FiltrosReporteDisenadores = {},
): EquiposDisenoSemestral[] {
  if (
    filtros.anio !== undefined &&
    (!Number.isInteger(filtros.anio) ||
      filtros.anio < 1000 ||
      filtros.anio > 9999)
  ) {
    throw new Error("ANIO_REPORTE_DISENO_INVALIDO");
  }

  return semestres.filter((semestre) => {
    if (
      filtros.anio !== undefined &&
      obtenerAnioDiseno(semestre.semestre_codigo) !== filtros.anio
    ) {
      return false;
    }

    if (filtros.semestre_id && semestre.semestre_id !== filtros.semestre_id) {
      return false;
    }

    return true;
  });
}

// =============================================
// CALCULAR INDICADORES
// =============================================

export function calcularIndicadoresReporteDisenadores(
  semestres: readonly EquiposDisenoSemestral[],
): IndicadoresReporteDisenadores {
  let extras = 0n;

  let externos = 0n;

  let extrasCompletos = semestres.length > 0;

  let externosCompletos = semestres.length > 0;

  let configurados = 0;

  let parciales = 0;

  let sinConfigurar = 0;

  for (const semestre of semestres) {
    if (semestre.equipo_extras === null) {
      extrasCompletos = false;
    } else {
      extras += solesACentimos(semestre.equipo_extras);
    }

    if (semestre.disenadores_externos === null) {
      externosCompletos = false;
    } else {
      externos += solesACentimos(semestre.disenadores_externos);
    }

    switch (semestre.estado) {
      case "configurado":
        configurados++;
        break;

      case "configuracion_parcial":
        parciales++;
        break;

      case "sin_configurar":
        sinConfigurar++;
        break;
    }
  }

  const registrado = extras + externos;

  const configuracionCompleta = extrasCompletos && externosCompletos;

  let porcentajeExtras: number | null = null;

  let porcentajeExternos: number | null = null;

  if (configuracionCompleta && registrado > 0n) {
    const porcentaje = (extras * 10000n + registrado / 2n) / registrado;

    porcentajeExtras = Number(porcentaje) / 100;

    porcentajeExternos = (10000 - Number(porcentaje)) / 100;
  }

  return {
    total_semestres: semestres.length,

    semestres_configurados: configurados,

    semestres_configuracion_parcial: parciales,

    semestres_sin_configurar: sinConfigurar,

    equipo_extras: extrasCompletos ? centimosASolesTexto(extras) : null,

    disenadores_externos: externosCompletos
      ? centimosASolesTexto(externos)
      : null,

    monto_registrado: centimosASolesTexto(registrado),

    monto_total: configuracionCompleta ? centimosASolesTexto(registrado) : null,

    configuracion_completa: configuracionCompleta,

    porcentaje_equipo_extras: porcentajeExtras,

    porcentaje_disenadores_externos: porcentajeExternos,
  };
}

// =============================================
// GENERAR REPORTE
// =============================================

export function generarReporteDisenadores(
  registros: readonly EquiposDisenoSemestral[],

  filtros: FiltrosReporteDisenadores = {},
): ReporteDisenadores {
  validarSemestresReporteDisenadores(registros);

  const catalogos = obtenerCatalogosReporteDisenadores(registros);

  const semestres = filtrarSemestresReporteDisenadores(registros, filtros);

  return {
    filtros: { ...filtros },

    catalogos,

    indicadores: calcularIndicadoresReporteDisenadores(semestres),

    semestres,

    generado_en: new Date().toISOString(),
  };
}
