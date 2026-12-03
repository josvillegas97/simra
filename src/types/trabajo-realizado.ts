// =============================================
// CONSTANTES
// =============================================

export const CANTIDAD_TRABAJO_MAXIMA = 99_999_999;

export const HORAS_TRABAJO_MAXIMAS = 99_999_999.99;

// =============================================
// ESTADOS DE CUMPLIMIENTO
// =============================================

export type EstadoCumplimientoTrabajo = "pendiente" | "parcial" | "completado";

export const ETIQUETAS_CUMPLIMIENTO_TRABAJO: Record<
  EstadoCumplimientoTrabajo,
  string
> = {
  pendiente: "Pendiente",
  parcial: "Parcial",
  completado: "Completado",
};

// =============================================
// REGISTRO DE BASE DE DATOS
// =============================================

export interface TrabajoRealizado {
  id: string;

  asignacion_id: string;

  componente_id: string;

  cantidad: number;

  horas: number;

  observacion: string | null;

  created_at: string;

  updated_at: string;
}

// =============================================
// REGISTRAR TRABAJO
// =============================================

export interface CrearTrabajoRealizadoInput {
  asignacion_id: string;

  componente_id: string;

  cantidad: number;

  horas: number;

  observacion: string | null;
}

// =============================================
// ACTUALIZAR TRABAJO
// =============================================

export interface ActualizarTrabajoRealizadoInput {
  id: string;

  updated_at_esperado: string;

  cantidad: number;

  horas: number;

  observacion: string | null;
}

// =============================================
// ELIMINAR TRABAJO
// =============================================

export interface EliminarTrabajoRealizadoInput {
  id: string;

  updated_at_esperado: string;
}

// =============================================
// DETALLE ECONOMICO DEL TRABAJO
// =============================================

export interface TrabajoRealizadoDetalle extends TrabajoRealizado {
  monto_unitario: string;

  remuneracion_base: string;

  tiene_remuneracion: boolean;

  remuneracion_id: string | null;

  protegido: boolean;
}

// =============================================
// RESUMEN DE TRABAJOS POR ASIGNACION
// =============================================

export interface AsignacionTrabajoResumen {
  asignacion_id: string;

  componente_id: string;

  semestre_id: string;

  semestre_codigo: string;

  facultad_id: string;

  facultad_nombre: string;

  escuela_id: string;

  escuela_nombre: string;

  curso_id: string;

  curso_semestre_id: string;

  curso_nombre: string;

  ciclo: number;

  creditos: number;

  docente_id: string;

  docente_nombre: string;

  responsabilidad_id: string;

  responsabilidad_nombre: string;

  tarifario_id: string;

  tarifario_nombre: string;

  cantidad_requerida: number;

  cantidad_realizada: number;

  cantidad_pendiente: number;

  horas_registradas: number;

  monto_unitario: string;

  costo_real: string;

  remuneracion_base: string;

  importe_pendiente_ejecucion: string;

  total_trabajos: number;

  total_trabajos_protegidos: number;

  estado_cumplimiento: EstadoCumplimientoTrabajo;
}

// =============================================
// DETALLE DE UNA ASIGNACION
// =============================================

export interface AsignacionTrabajoDetalle extends AsignacionTrabajoResumen {
  trabajos: TrabajoRealizadoDetalle[];
}

// =============================================
// FILTROS DEL MODULO
// =============================================

export interface FiltrosTrabajosRealizados {
  semestre_id?: string;

  facultad_id?: string;

  escuela_id?: string;

  curso_id?: string;

  ciclo?: number;

  docente_id?: string;

  responsabilidad_id?: string;

  estado_cumplimiento?: EstadoCumplimientoTrabajo;

  busqueda?: string;
}

// =============================================
// INDICADORES GENERALES
// =============================================

export interface IndicadoresTrabajosRealizados {
  total_asignaciones: number;

  total_docentes: number;

  total_cursos: number;

  total_trabajos: number;

  asignaciones_pendientes: number;

  asignaciones_parciales: number;

  asignaciones_completadas: number;

  cantidad_requerida: number;

  cantidad_realizada: number;

  cantidad_pendiente: number;

  horas_registradas: number;

  costo_real: string;

  remuneracion_base: string;

  importe_pendiente_ejecucion: string;
}

// =============================================
// RESPUESTA DE OPERACIONES API
// =============================================

export interface RespuestaTrabajoRealizado {
  ok: boolean;

  mensaje: string;

  trabajo?: TrabajoRealizado;

  detalle?: AsignacionTrabajoDetalle;
}
