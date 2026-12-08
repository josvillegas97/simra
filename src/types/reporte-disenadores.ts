import type {
  EquiposDisenoSemestral,
  DetalleMontoEquipoDiseno,
} from "./monto-equipo-diseno";

// =============================================
// FILTROS
// =============================================

export interface FiltrosReporteDisenadores {
  anio?: number;
  semestre_id?: string;
}

// =============================================
// CATALOGOS
// =============================================

export interface CatalogosReporteDisenadores {
  anios: number[];

  semestres: {
    id: string;
    codigo: string;
  }[];
}

// =============================================
// INDICADORES
// =============================================

export interface IndicadoresReporteDisenadores {
  total_semestres: number;

  semestres_configurados: number;

  semestres_configuracion_parcial: number;

  semestres_sin_configurar: number;

  equipo_extras: string | null;

  disenadores_externos: string | null;

  monto_registrado: string;

  monto_total: string | null;

  configuracion_completa: boolean;

  porcentaje_equipo_extras: number | null;

  porcentaje_disenadores_externos: number | null;
}

// =============================================
// REPORTE PRINCIPAL
// =============================================

export interface ReporteDisenadores {
  filtros: FiltrosReporteDisenadores;

  catalogos: CatalogosReporteDisenadores;

  indicadores: IndicadoresReporteDisenadores;

  semestres: EquiposDisenoSemestral[];

  generado_en: string;
}

// =============================================
// DETALLE SEMESTRAL
// =============================================

export interface DetalleReporteDisenadores {
  semestre: EquiposDisenoSemestral;

  equipo_extras: DetalleMontoEquipoDiseno | null;

  disenadores_externos: DetalleMontoEquipoDiseno | null;
}

// =============================================
// RESPUESTA API
// =============================================

export interface RespuestaReporteDisenadores {
  ok: boolean;

  mensaje: string;

  codigo?: string;

  reporte?: ReporteDisenadores;

  detalle?: DetalleReporteDisenadores;
}
