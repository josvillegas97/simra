import type {
  FiltrosAsesores,
  ServicioAsesorResumen,
  IndicadoresAsesores,
  ConsolidadoAsesor,
  DesembolsoAsesor,
} from "./asesor";

// =============================================
// FILTROS DEL REPORTE
// =============================================

export interface FiltrosReporteAsesores extends FiltrosAsesores {
  anio?: number;
}

// =============================================
// CATALOGOS
// =============================================

export interface CatalogosReporteAsesores {
  anios: number[];

  semestres: {
    id: string;
    codigo: string;
  }[];

  facultades: {
    id: string;
    nombre: string;
  }[];

  escuelas: {
    id: string;
    nombre: string;
    facultad_id: string;
  }[];

  asesores: {
    id: string;
    nombre_completo: string;
    activo: boolean;
  }[];
}

// =============================================
// REPORTE PRINCIPAL
// =============================================

export interface ReporteAsesores {
  filtros: FiltrosReporteAsesores;

  catalogos: CatalogosReporteAsesores;

  indicadores: IndicadoresAsesores;

  consolidado_asesores: ConsolidadoAsesor[];

  servicios: ServicioAsesorResumen[];

  porcentaje_desembolsado: number | null;

  generado_en: string;
}

// =============================================
// DETALLE DEL ASESOR
// =============================================

export interface DesembolsoReporteAsesor extends DesembolsoAsesor {
  asesor_id: string;
  asesor_nombre: string;
  semestre_codigo: string;
  facultad_nombre: string;
  escuela_nombre: string;
}

export interface DetalleReporteAsesor {
  asesor: ConsolidadoAsesor;

  servicios: ServicioAsesorResumen[];

  desembolsos: DesembolsoReporteAsesor[];
}

// =============================================
// RESPUESTA API
// =============================================

export interface RespuestaReporteAsesores {
  ok: boolean;
  mensaje: string;
  codigo?: string;

  reporte?: ReporteAsesores;
  detalle?: DetalleReporteAsesor;
}
