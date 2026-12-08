import type {
  FiltrosReporteAsesores,
  CatalogosReporteAsesores,
  ReporteAsesores,
  DetalleReporteAsesor,
  DesembolsoReporteAsesor,
} from "../types/reporte-asesores";

import {
  listarCatalogosAsesores,
  listarServiciosAsesores,
  obtenerDetalleServicioAsesor,
} from "./asesores.server";

import { generarReporteAsesores } from "../utils/reporte-asesores";

// =============================================
// OBTENER REPORTE GENERAL
// =============================================

export async function obtenerReporteAsesores(
  filtros: FiltrosReporteAsesores = {},
): Promise<ReporteAsesores> {
  const [catalogosOriginales, servicios] = await Promise.all([
    listarCatalogosAsesores(),
    listarServiciosAsesores(),
  ]);

  const catalogos: CatalogosReporteAsesores = {
    anios: [],

    semestres: catalogosOriginales.semestres,

    facultades: catalogosOriginales.facultades,

    escuelas: catalogosOriginales.escuelas,

    asesores: catalogosOriginales.asesores.map((asesor) => ({
      id: asesor.id,
      nombre_completo: asesor.nombre_completo,
      activo: asesor.activo,
    })),
  };

  return generarReporteAsesores(servicios, catalogos, filtros);
}

// =============================================
// OBTENER DETALLE POR ASESOR
// =============================================

export async function obtenerDetalleReporteAsesor(
  asesorId: string,
  filtros: FiltrosReporteAsesores = {},
): Promise<DetalleReporteAsesor | null> {
  const reporte = await obtenerReporteAsesores({
    ...filtros,
    asesor_id: asesorId,
  });

  const asesor = reporte.consolidado_asesores[0];

  if (!asesor) {
    return null;
  }

  const desembolsos: DesembolsoReporteAsesor[] = [];

  const identificadores = new Set<string>();

  for (const servicio of reporte.servicios) {
    const detalle = await obtenerDetalleServicioAsesor(servicio.id);

    if (
      !detalle ||
      detalle.updated_at !== servicio.updated_at ||
      detalle.asesor_id !== asesorId
    ) {
      throw new Error("DETALLE_REPORTE_ASESOR_DESACTUALIZADO");
    }

    for (const desembolso of detalle.desembolsos) {
      if (identificadores.has(desembolso.id)) {
        throw new Error("DESEMBOLSO_REPORTE_ASESOR_DUPLICADO");
      }

      if (desembolso.pago_asesor_id !== servicio.id) {
        throw new Error("RELACION_DESEMBOLSO_ASESOR_INVALIDA");
      }

      identificadores.add(desembolso.id);

      desembolsos.push({
        ...desembolso,

        asesor_id: servicio.asesor_id,

        asesor_nombre: servicio.asesor_nombre,

        semestre_codigo: servicio.semestre_codigo,

        facultad_nombre: servicio.facultad_nombre,

        escuela_nombre: servicio.escuela_nombre,
      });
    }
  }

  desembolsos.sort(
    (a, b) =>
      b.fecha.localeCompare(a.fecha) ||
      b.created_at.localeCompare(a.created_at) ||
      a.id.localeCompare(b.id),
  );

  return {
    asesor,

    servicios: reporte.servicios,

    desembolsos,
  };
}
