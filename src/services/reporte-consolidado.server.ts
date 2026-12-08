import type {
  FiltrosReporteConsolidado,
  ReporteConsolidado,
} from "../types/reporte-consolidado";

import { obtenerFuentesReporteCostosCiclo } from "./reportes-costos-ciclo.server";

import { generarReporteConsolidado } from "../utils/reporte-consolidado";

// =============================================
// SIMRA
// SERVICIO DEL CONSOLIDADO FINANCIERO
// Exclusivamente de lectura.
// =============================================

export async function obtenerReporteConsolidado(
  filtros: FiltrosReporteConsolidado = {},
): Promise<ReporteConsolidado> {
  const fuentes = await obtenerFuentesReporteCostosCiclo();

  return generarReporteConsolidado(fuentes, filtros);
}
