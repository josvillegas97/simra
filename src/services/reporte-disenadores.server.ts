import type {
  FiltrosReporteDisenadores,
  ReporteDisenadores,
  DetalleReporteDisenadores,
} from "../types/reporte-disenadores";

import type {
  MontoEquipoDiseno,
  DetalleMontoEquipoDiseno,
} from "../types/monto-equipo-diseno";

import {
  listarEquiposDisenoSemestrales,
  obtenerDetalleMontoEquipoDiseno,
} from "./montos-equipos-diseno.server";

import { generarReporteDisenadores } from "../utils/reporte-disenadores";

// =============================================
// OBTENER REPORTE GENERAL
// =============================================

export async function obtenerReporteDisenadores(
  filtros: FiltrosReporteDisenadores = {},
): Promise<ReporteDisenadores> {
  const semestres = await listarEquiposDisenoSemestrales();

  return generarReporteDisenadores(semestres, filtros);
}

// =============================================
// VERIFICAR DETALLE ECONOMICO
// =============================================

async function consultarDetalleMonto(
  registro: MontoEquipoDiseno | null,
): Promise<DetalleMontoEquipoDiseno | null> {
  if (!registro) {
    return null;
  }

  const detalle = await obtenerDetalleMontoEquipoDiseno(registro.id);

  if (
    !detalle ||
    detalle.id !== registro.id ||
    detalle.semestre_id !== registro.semestre_id ||
    detalle.concepto !== registro.concepto ||
    detalle.updated_at !== registro.updated_at ||
    detalle.monto_asignado !== registro.monto_asignado
  ) {
    throw new Error("DETALLE_REPORTE_DISENO_DESACTUALIZADO");
  }

  return detalle;
}

// =============================================
// OBTENER DETALLE SEMESTRAL
// =============================================

export async function obtenerDetalleReporteDisenadores(
  semestreId: string,
  filtros: FiltrosReporteDisenadores = {},
): Promise<DetalleReporteDisenadores | null> {
  const reporte = await obtenerReporteDisenadores({
    ...filtros,
    semestre_id: semestreId,
  });

  const semestre = reporte.semestres[0];

  if (!semestre) {
    return null;
  }

  const [extras, externos] = await Promise.all([
    consultarDetalleMonto(semestre.registro_equipo_extras),

    consultarDetalleMonto(semestre.registro_disenadores_externos),
  ]);

  return {
    semestre,

    equipo_extras: extras,

    disenadores_externos: externos,
  };
}
