import type { TramoCredito } from "./tarifario";

// ======================================================
// CONSTANTES DEL MODULO DE COSTOS ECONOMICOS
// ======================================================

export const CANTIDAD_COMPONENTE_MAXIMA = 99_999_999;

export const LIMITE_CURSOS_CONFIGURACION_MASIVA = 500;

// ======================================================
// TIPOS MONETARIOS
// ======================================================

/**
 * Importe monetario expresado como texto decimal.
 *
 * Ejemplos:
 * "240.00"
 * "3090.00"
 * "0.00"
 *
 * Se utiliza para preservar la precision monetaria.
 */
export type ImporteEconomico = string;

// ======================================================
// ESTADOS ECONOMICOS
// ======================================================

/**
 * El estado economico es independiente del estado
 * academico y administrativo del curso.
 */
export type EstadoEconomicoCurso = "sin_configurar" | "configurado";

export type FiltroEstadoEconomicoCurso = "todos" | EstadoEconomicoCurso;

// ======================================================
// ENTIDAD: COMPONENTE ECONOMICO DEL CURSO
// ======================================================

export interface ComponenteCurso {
  id: string;

  curso_semestre_id: string;

  tarifa_id: string;

  cantidad: number;

  monto_unitario: number;

  created_at: string;

  updated_at: string;
}

// ======================================================
// TARIFARIO ASOCIADO AL SEMESTRE
// ======================================================

export interface TarifarioCostoCurso {
  id: string;

  nombre: string;

  bloqueado_at: string | null;

  updated_at: string;
}

// ======================================================
// TARIFA ECONOMICA DISPONIBLE
// ======================================================

export interface TarifaDisponibleCostoCurso {
  tarifa_id: string;

  tarifario_id: string;

  responsabilidad_id: string;

  responsabilidad_nombre: string;

  tramo: TramoCredito;

  cantidad_referencia: number;

  monto_unitario: ImporteEconomico;
}

// ======================================================
// COMPONENTE ECONOMICO DETALLADO
// ======================================================

export interface ComponenteCursoDetalle {
  id: string;

  curso_semestre_id: string;

  tarifa_id: string;

  responsabilidad_id: string;

  responsabilidad_nombre: string;

  tramo: TramoCredito;

  cantidad: number;

  cantidad_referencia: number;

  monto_unitario: ImporteEconomico;

  subtotal: ImporteEconomico;

  tiene_trabajos_realizados: boolean;

  cantidad_trabajos_realizados: number;

  protegido: boolean;

  created_at: string;

  updated_at: string;
}

// ======================================================
// DATOS ACADEMICOS DEL CURSO
// ======================================================

export interface CursoCostoAcademico {
  curso_semestre_id: string;

  curso_id: string;

  curso_nombre: string;

  creditos: number;

  ciclo: number;

  semestre_id: string;

  semestre_codigo: string;

  facultad_id: string;

  facultad_nombre: string;

  escuela_id: string;

  escuela_nombre: string;
}

// ======================================================
// INFORMACION ECONOMICA DEL CURSO
// ======================================================

export interface CostoCursoResumen extends CursoCostoAcademico {
  tarifario_id: string | null;

  tarifario_nombre: string | null;

  tarifario_protegido: boolean;

  tramo: TramoCredito | null;

  estado_economico: EstadoEconomicoCurso;

  cantidad_componentes: number;

  cantidad_componentes_protegidos: number;

  costo_real: ImporteEconomico;
}

// ======================================================
// DETALLE ECONOMICO COMPLETO DEL CURSO
// ======================================================

export interface CostoCursoDetalle extends CostoCursoResumen {
  tarifario: TarifarioCostoCurso | null;

  componentes: ComponenteCursoDetalle[];

  tarifas_disponibles: TarifaDisponibleCostoCurso[];
}

// ======================================================
// MATERIAL DISPONIBLE PARA CONFIGURACION INDIVIDUAL
// ======================================================

export interface MaterialConfiguracionIndividual {
  responsabilidad_id: string;

  responsabilidad_nombre: string;

  tarifa_id: string;

  seleccionado: boolean;

  cantidad_referencia: number;

  cantidad: number;

  monto_unitario: ImporteEconomico;

  subtotal: ImporteEconomico;

  componente_id: string | null;

  protegido: boolean;

  cantidad_trabajos_realizados: number;
}

// ======================================================
// ENTRADA: COMPONENTE ECONOMICO INDIVIDUAL
// ======================================================

export interface GuardarComponenteCostoInput {
  responsabilidad_id: string;

  cantidad: number;
}

// ======================================================
// ENTRADA: CONFIGURACION INDIVIDUAL
// ======================================================

/**
 * Los componentes representan la configuracion
 * completa que se desea conservar en el curso.
 *
 * No se envian precios desde el navegador.
 */
export interface GuardarCostoCursoInput {
  curso_semestre_id: string;

  tarifario_esperado_id: string;

  componentes: GuardarComponenteCostoInput[];
}

// ======================================================
// RESULTADO: RPC INDIVIDUAL
// ======================================================

/**
 * Estructura devuelta por:
 *
 * guardar_costos_curso_transaccional()
 */
export interface ResultadoGuardarCostoCurso {
  curso_semestre_id: string;

  semestre_id: string;

  tarifario_id: string;

  creditos: number;

  tramo: TramoCredito;

  componentes_insertados: number;

  componentes_actualizados: number;

  componentes_eliminados: number;

  componentes_conservados: number;

  total_componentes: number;

  costo_total: ImporteEconomico;
}

// ======================================================
// MODALIDADES DE CANTIDAD
// ======================================================

export type ModoCantidadMaterial = "referencial" | "personalizada";

// ======================================================
// MATERIAL PARA CONFIGURACION MASIVA
// ======================================================

export interface MaterialConfiguracionMasiva {
  responsabilidad_id: string;

  responsabilidad_nombre: string;

  seleccionado: boolean;

  modo_cantidad: ModoCantidadMaterial;

  cantidad_personalizada: number | null;

  tarifas: Partial<Record<TramoCredito, TarifaDisponibleCostoCurso>>;
}

// ======================================================
// ENTRADA: MATERIAL DE CONFIGURACION MASIVA
// ======================================================

/**
 * cantidad = null:
 * Utilizar cantidad_referencia del tarifario.
 *
 * cantidad = numero:
 * Aplicar la cantidad personalizada.
 */
export interface ConfigurarMaterialMasivoInput {
  responsabilidad_id: string;

  cantidad: number | null;
}

// ======================================================
// ENTRADA: CONFIGURACION MASIVA
// ======================================================

export interface ConfigurarCostosCursosMasivoInput {
  semestre_id: string;

  tarifario_esperado_id: string;

  cursos_semestre_ids: string[];

  materiales: ConfigurarMaterialMasivoInput[];
}

// ======================================================
// CURSO OMITIDO EN CONFIGURACION MASIVA
// ======================================================

export interface CursoOmitidoConfiguracionMasiva {
  curso_semestre_id: string;

  motivo: "CURSO_YA_CONFIGURADO";
}

// ======================================================
// RESULTADO: RPC MASIVA
// ======================================================

/**
 * Estructura devuelta por:
 *
 * configurar_costos_cursos_masivo()
 *
 * El costo_total corresponde exclusivamente
 * a los cursos configurados en la operacion.
 */
export interface ResultadoConfigurarCostosCursosMasivo {
  semestre_id: string;

  tarifario_id: string;

  cursos_solicitados: number;

  cursos_configurados: number;

  cursos_omitidos: number;

  total_componentes: number;

  costo_total: ImporteEconomico;

  detalles: ResultadoGuardarCostoCurso[];

  omitidos: CursoOmitidoConfiguracionMasiva[];
}

// ======================================================
// FILTROS DE CONSULTA
// ======================================================

export interface FiltrosCostosCursos {
  semestre_id?: string;

  facultad_id?: string;

  escuela_id?: string;

  ciclo?: number;

  tramo?: TramoCredito;

  estado_economico?: FiltroEstadoEconomicoCurso;

  busqueda?: string;
}

// ======================================================
// INDICADORES ECONOMICOS
// ======================================================

export interface IndicadoresCostosCursos {
  total_cursos: number;

  cursos_configurados: number;

  cursos_sin_configurar: number;

  total_componentes: number;

  total_componentes_protegidos: number;

  costo_total: ImporteEconomico;
}

// ======================================================
// RESUMEN ECONOMICO POR TRAMO
// ======================================================

export interface ResumenCostosPorTramo {
  tramo: TramoCredito;

  total_cursos: number;

  cursos_configurados: number;

  cursos_sin_configurar: number;

  total_componentes: number;

  costo_total: ImporteEconomico;
}

// ======================================================
// PREVISUALIZACION DE CONFIGURACION MASIVA
// ======================================================

export interface CursoPrevisualizacionMasiva {
  curso_semestre_id: string;

  curso_nombre: string;

  creditos: number;

  tramo: TramoCredito;

  cantidad_componentes: number;

  costo_estimado: ImporteEconomico;
}

export interface PrevisualizacionCostosPorTramo {
  tramo: TramoCredito;

  cantidad_cursos: number;

  cantidad_componentes: number;

  costo_estimado: ImporteEconomico;
}

export interface PrevisualizacionConfiguracionMasiva {
  semestre_id: string;

  tarifario_id: string;

  cursos_solicitados: number;

  cursos_por_configurar: number;

  cursos_por_omitir: number;

  total_componentes_estimados: number;

  costo_total_estimado: ImporteEconomico;

  cursos: CursoPrevisualizacionMasiva[];

  resumen_por_tramo: PrevisualizacionCostosPorTramo[];

  omitidos: CursoOmitidoConfiguracionMasiva[];
}

// ======================================================
// CONSULTA ECONOMICA DESDE ASIGNACIONES
// ======================================================

export type EstadoValorizacionCurso =
  "valorizado" | "sin_asignaciones" | "pendiente_tarifario" | "inconsistente";

export const ETIQUETAS_VALORIZACION: Record<EstadoValorizacionCurso, string> = {
  valorizado: "Valorizado",
  sin_asignaciones: "Sin asignaciones",
  pendiente_tarifario: "Pendiente de valorización",
  inconsistente: "Revisar sincronización",
};

export interface MaterialCostoAsignado {
  asignacion_id: string;
  responsabilidad_id: string;
  responsabilidad_nombre: string;

  docente_id: string;
  docente_nombre: string;

  estado_informacion: string;

  cantidad_referencia: number | null;
  cantidad_personalizada: number | null;
  cantidad_efectiva: number | null;

  monto_unitario: ImporteEconomico | null;
  subtotal: ImporteEconomico | null;

  protegido: boolean;
}

export interface CursoCostoConsulta extends CursoCostoAcademico {
  tarifario_id: string | null;
  tarifario_nombre: string | null;

  tramo: TramoCredito | null;

  estado_valorizacion: EstadoValorizacionCurso;

  cantidad_docentes: number;
  cantidad_materiales: number;

  costo_real: ImporteEconomico | null;

  materiales: MaterialCostoAsignado[];
}

export interface FiltrosConsultaCostos {
  semestre_id?: string;
  facultad_id?: string;
  escuela_id?: string;

  ciclo?: number;
  tramo?: TramoCredito;

  docente_id?: string;
  responsabilidad_id?: string;

  estado?: EstadoValorizacionCurso;

  busqueda?: string;
}

export interface CursoCostoFiltrado {
  curso: CursoCostoConsulta;
  materiales: MaterialCostoAsignado[];
  costo_filtrado: ImporteEconomico | null;
}

export interface IndicadoresConsultaCostos {
  total_cursos: number;
  cursos_valorizados: number;
  cursos_sin_asignaciones: number;
  cursos_pendientes: number;
  cursos_inconsistentes: number;
  total_materiales: number;
  total_docentes: number;
  costo_total: ImporteEconomico;
}
