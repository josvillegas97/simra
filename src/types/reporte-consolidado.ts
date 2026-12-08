import type {
  SemestreReporteCostos,
  ResumenSemestralReporteCostos,
  FilaReporteCostosCiclo,
  ImporteNoDistribuidoReporte,
  AdvertenciaReporteCostos,
} from "./reporte-costos-ciclo";

// =============================================
// FILTROS
// =============================================

export interface FiltrosReporteConsolidado {
  anio?: number;
  semestre_id?: string;
}

// =============================================
// CATALOGOS
// =============================================

export interface CatalogosReporteConsolidado {
  anios: number[];

  semestres: SemestreReporteCostos[];
}

// =============================================
// ESTADO PRESUPUESTARIO
// =============================================

export type EstadoPresupuestarioConsolidado =
  "superavit" | "equilibrado" | "deficit" | "incompleto" | "sin_resultados";

// =============================================
// INDICADORES FINANCIEROS
// =============================================

export interface IndicadoresReporteConsolidado {
  cantidad_semestres: number;

  cantidad_cursos: number;

  cursos_valorizados: number;

  cursos_sin_valorizar: number;

  costo_materiales_conocido: string;

  costo_materiales: string | null;

  valorizacion_completa: boolean;

  presupuesto_asignado: string | null;

  remuneracion_base: string;

  descuentos_docentes: string;

  pago_docentes: string;

  desembolsado_docentes: string;

  pendiente_docentes: string;

  pago_asesores: string | null;

  desembolsado_asesores: string | null;

  pendiente_asesores: string | null;

  equipo_extras: string | null;

  disenadores_externos: string | null;

  total_diseno: string | null;

  total_reconocido: string | null;

  total_desembolsado: string | null;

  total_pendiente: string | null;

  gasto_proyectado: string | null;

  saldo_a_favor: string | null;

  saldo_final_academico: string | null;

  saldo_presupuestario: string | null;

  porcentaje_comprometido: number | null;

  porcentaje_desembolsado: number | null;

  estado_presupuestario: EstadoPresupuestarioConsolidado;

  informacion_financiera_completa: boolean;
}

// =============================================
// REPORTE PRINCIPAL
// =============================================

export interface ReporteConsolidado {
  filtros: FiltrosReporteConsolidado;

  catalogos: CatalogosReporteConsolidado;

  indicadores: IndicadoresReporteConsolidado;

  semestres: ResumenSemestralReporteCostos[];

  ciclos: FilaReporteCostosCiclo[];

  importes_no_distribuidos: ImporteNoDistribuidoReporte[];

  advertencias: AdvertenciaReporteCostos[];

  generado_en: string;
}

// =============================================
// RESPUESTA API
// =============================================

export interface RespuestaReporteConsolidado {
  ok: boolean;

  mensaje: string;

  codigo?: string;

  reporte?: ReporteConsolidado;
}
