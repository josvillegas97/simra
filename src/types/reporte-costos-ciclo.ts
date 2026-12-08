// =============================================
// SIMRA
// REPORTE ECONOMICO DE COSTOS POR CICLO
// =============================================

// =============================================
// FILTROS DEL REPORTE
// =============================================

export interface FiltrosReporteCostosCiclo {
  anio: number | null;

  semestre_id: string | null;

  facultad_id: string | null;

  escuela_id: string | null;

  ciclo: number | null;
}

// =============================================
// CATALOGOS ACADEMICOS
// =============================================

export interface SemestreReporteCostos {
  id: string;

  codigo: string;

  inicio: string | null;

  fin: string | null;
}

export interface FacultadReporteCostos {
  id: string;

  nombre: string;
}

export interface EscuelaReporteCostos {
  id: string;

  facultad_id: string;

  nombre: string;
}

export interface CatalogosReporteCostosCiclo {
  anios: number[];

  semestres: SemestreReporteCostos[];

  facultades: FacultadReporteCostos[];

  escuelas: EscuelaReporteCostos[];

  ciclos: number[];
}

// =============================================
// CURSO DEL SEMESTRE
// =============================================

export interface CursoReporteCostos {
  curso_semestre_id: string;

  curso_id: string;

  semestre_id: string;

  facultad_id: string;

  escuela_id: string;

  nombre: string;

  ciclo: number;
}

// =============================================
// COMPONENTES ECONOMICOS
// =============================================

export interface ComponenteReporteCostos {
  id: string;

  curso_semestre_id: string;

  cantidad: string;

  monto_unitario: string;
}

// =============================================
// ASIGNACIONES DOCENTES
// =============================================

export interface AsignacionReporteCostos {
  id: string;

  curso_semestre_id: string;
}

// =============================================
// TRABAJOS REALIZADOS
// =============================================

export interface TrabajoReporteCostos {
  id: string;

  asignacion_id: string;

  componente_id: string;
}

// =============================================
// REMUNERACIONES DOCENTES
// =============================================

export interface RemuneracionReporteCostos {
  id: string;

  trabajo_id: string;

  monto_base: string;

  monto_descuento: string | null;

  monto: string;

  monto_desembolsado: string;
}

// =============================================
// ASESORIAS
// =============================================

export interface AsesoriaReporteCostos {
  id: string;

  semestre_id: string;

  escuela_id: string;

  monto_total: string | null;

  monto_desembolsado: string;
}

// =============================================
// MONTOS ASIGNADOS A EQUIPOS DE DISENO
// =============================================

export type ConceptoDisenoReporteCostos =
  "equipo_extras" | "disenadores_externos";

export interface MontoDisenoReporteCostos {
  id: string;

  semestre_id: string;

  concepto: ConceptoDisenoReporteCostos;

  monto_asignado: string;
}

// =============================================
// PRESUPUESTO SEMESTRAL
// =============================================

export interface PresupuestoReporteCostos {
  id: string;

  semestre_id: string;

  monto_asignado: string;
}

// =============================================
// FUENTES COMPLETAS DEL REPORTE
// =============================================

export interface FuentesReporteCostosCiclo {
  semestres: SemestreReporteCostos[];

  facultades: FacultadReporteCostos[];

  escuelas: EscuelaReporteCostos[];

  cursos: CursoReporteCostos[];

  componentes: ComponenteReporteCostos[];

  asignaciones: AsignacionReporteCostos[];

  trabajos: TrabajoReporteCostos[];

  remuneraciones: RemuneracionReporteCostos[];

  asesorias: AsesoriaReporteCostos[];

  montos_diseno: MontoDisenoReporteCostos[];

  presupuestos: PresupuestoReporteCostos[];
}

// =============================================
// ESTADO DE VALORIZACION DE UN CURSO
// =============================================

export type EstadoValorizacionReporte = "sin_valorizar" | "valorizado";

// =============================================
// METODO DE DISTRIBUCION ECONOMICA
// =============================================

export type MetodoDistribucionReporte =
  "directo" | "proporcional_cursos" | "sin_distribuir";

// =============================================
// RESULTADO ECONOMICO POR CURSO
// =============================================

export interface CostoCursoReporte extends CursoReporteCostos {
  cantidad_componentes: number;

  estado_valorizacion: EstadoValorizacionReporte;

  costo_materiales: string | null;

  cantidad_trabajos: number;

  cantidad_remuneraciones: number;

  remuneracion_base: string;

  descuentos_docentes: string;

  pago_docentes: string;

  desembolsado_docentes: string;

  pendiente_docentes: string;

  saldo_a_favor: string | null;

  // Distribuciones referenciales.

  equipo_extras: string | null;

  disenadores_externos: string | null;

  total_diseno: string | null;
}

// =============================================
// INDICADORES ECONOMICOS COMUNES
// =============================================

export interface IndicadoresReporteCostos {
  // Indicadores academicos.

  cantidad_cursos: number;

  cursos_valorizados: number;

  cursos_sin_valorizar: number;

  cantidad_componentes: number;

  cantidad_trabajos: number;

  cantidad_remuneraciones: number;

  // Costos de materiales.

  costo_materiales_conocido: string;

  costo_materiales: string | null;

  valorizacion_completa: boolean;

  // Remuneraciones docentes.

  remuneracion_base: string;

  descuentos_docentes: string;

  pago_docentes: string;

  desembolsado_docentes: string;

  pendiente_docentes: string;

  // Saldo academico.

  saldo_a_favor: string | null;

  // Asesorias.

  pago_asesores: string | null;

  desembolsado_asesores: string | null;

  pendiente_asesores: string | null;

  metodo_distribucion_asesores: MetodoDistribucionReporte;

  // Montos asignados a diseno.

  equipo_extras: string | null;

  disenadores_externos: string | null;

  total_diseno: string | null;

  metodo_distribucion_diseno: MetodoDistribucionReporte;

  // Resultados economicos.

  gasto_conocido: string | null;

  gasto_proyectado: string | null;

  saldo_final_proyectado: string | null;

  proyeccion_completa: boolean;
}

// =============================================
// FILA AGRUPADA POR CICLO
// =============================================

export interface FilaReporteCostosCiclo extends IndicadoresReporteCostos {
  ciclo: number;

  etiqueta_ciclo: string;
}

// =============================================
// RESUMEN SEMESTRAL
// =============================================

export interface ResumenSemestralReporteCostos extends IndicadoresReporteCostos {
  semestre_id: string;

  semestre_codigo: string;

  presupuesto_asignado: string | null;

  saldo_presupuestario_proyectado: string | null;

  filas: FilaReporteCostosCiclo[];
}

// =============================================
// IMPORTES NO DISTRIBUIDOS
// =============================================

export type MotivoImporteNoDistribuido =
  "asesoria_sin_ciclo" | "semestre_sin_cursos" | "escuela_sin_cursos";

export interface ImporteNoDistribuidoReporte {
  semestre_id: string;

  escuela_id: string | null;

  concepto: "asesores" | "equipo_extras" | "disenadores_externos";

  monto: string;

  motivo: MotivoImporteNoDistribuido;
}

// =============================================
// ADVERTENCIAS DEL REPORTE
// =============================================

export type CodigoAdvertenciaReporteCostos =
  | "CURSOS_SIN_VALORIZAR"
  | "ASESORIAS_SIN_DISTRIBUCION_CICLO"
  | "ASESORIAS_CON_IMPORTE_DESCONOCIDO"
  | "DISENO_SIN_CONFIGURAR"
  | "DISTRIBUCION_DISENO_REFERENCIAL"
  | "SEMESTRE_SIN_CURSOS"
  | "ESCUELA_SIN_CURSOS"
  | "PRESUPUESTO_SIN_REGISTRAR"
  | "PROYECCION_INCOMPLETA"
  | "SIN_RESULTADOS";

export interface AdvertenciaReporteCostos {
  codigo: CodigoAdvertenciaReporteCostos;

  mensaje: string;

  cantidad?: number;

  semestre_id?: string;
}

// =============================================
// TOTALES DEL REPORTE
// =============================================

export interface TotalesReporteCostosCiclo extends IndicadoresReporteCostos {
  cantidad_semestres: number;

  cantidad_facultades: number;

  cantidad_escuelas: number;

  cantidad_ciclos: number;
}

// =============================================
// RESULTADO COMPLETO
// =============================================

export interface ReporteCostosCiclo {
  filtros: FiltrosReporteCostosCiclo;

  catalogos: CatalogosReporteCostosCiclo;

  filas: FilaReporteCostosCiclo[];

  totales: TotalesReporteCostosCiclo;

  semestres: ResumenSemestralReporteCostos[];

  importes_no_distribuidos: ImporteNoDistribuidoReporte[];

  advertencias: AdvertenciaReporteCostos[];

  generado_en: string;
}

// =============================================
// RESPUESTA API
// =============================================

export interface RespuestaReporteCostosCiclo {
  ok: boolean;

  mensaje: string;

  codigo?: string;

  reporte?: ReporteCostosCiclo;
}
