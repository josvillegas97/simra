// =============================================
// PRESUPUESTO REGISTRADO
// =============================================

export interface Presupuesto {
  id: string;
  semestre_id: string;
  monto_asignado: string;
  observacion: string | null;
  created_at: string;
  updated_at: string;
}

// =============================================
// ESTADOS PRESUPUESTARIOS
// =============================================

export type EstadoPresupuesto =
  | "sin_presupuesto"
  | "pendiente_integracion"
  | "disponible"
  | "agotado"
  | "deficit";

export const ETIQUETAS_ESTADO_PRESUPUESTO: Record<EstadoPresupuesto, string> = {
  sin_presupuesto: "Sin presupuesto",
  pendiente_integracion: "Pendiente de integración",
  disponible: "Disponible",
  agotado: "Agotado",
  deficit: "Déficit",
};

// =============================================
// HISTORIAL
// =============================================

export interface PresupuestoHistorial {
  id: string;
  presupuesto_id: string;
  tipo_operacion: "creacion" | "ajuste";
  monto_anterior: string | null;
  monto_nuevo: string;
  observacion: string | null;
  created_at: string;
}

// =============================================
// OPERACIONES DE REGISTRO
// =============================================

export interface CrearPresupuestoInput {
  semestre_id: string;
  monto_asignado: string;
  observacion: string | null;
}

export interface ActualizarPresupuestoInput {
  id: string;
  updated_at_esperado: string;
  monto_asignado: string;
  observacion: string | null;
}

// =============================================
// COMPONENTES ECONOMICOS
// =============================================

export interface ComponentesGastoPresupuestario {
  pago_docentes: string;

  pago_asesores: string | null;

  trabajos_extras: string | null;

  disenadores_externos: string | null;
}

export interface DatosCalculoPresupuesto extends ComponentesGastoPresupuestario {
  monto_asignado: string | null;

  monto_equipo_extras?: string | null;

  monto_disenadores_externos?: string | null;
}

// =============================================
// RESULTADOS PRESUPUESTARIOS
// =============================================

export interface ResultadoCalculoPresupuesto {
  monto_asignado: string | null;

  gasto_conocido: string;

  gasto_proyecto: string | null;

  saldo_presupuestario: string | null;

  porcentaje_ejecucion: string | null;

  // Montos asignados a equipos de diseño.

  monto_equipo_extras: string | null;

  monto_disenadores_externos: string | null;

  total_asignado_diseno: string | null;

  // Resultados económicos proyectados.

  gasto_proyectado: string | null;

  saldo_proyectado: string | null;

  porcentaje_proyectado: string | null;

  proyeccion_completa: boolean;

  // Integración económica definitiva.

  integracion_completa: boolean;

  estado: EstadoPresupuesto;
}

// =============================================
// RESUMEN SEMESTRAL
// =============================================

export interface PresupuestoSemestral
  extends ComponentesGastoPresupuestario, ResultadoCalculoPresupuesto {
  semestre_id: string;

  semestre_codigo: string;

  anio: number;

  inicio: string;

  fin: string;

  presupuesto_id: string | null;

  presupuesto_updated_at: string | null;

  costo_materiales: string;

  desembolsado_docentes: string;

  pendiente_docentes: string;

  desembolsado_asesores: string;
  pendiente_asesores: string;

  observacion: string | null;
}

// =============================================
// RESUMEN ANUAL
// =============================================

export interface PresupuestoAnual
  extends ComponentesGastoPresupuestario, ResultadoCalculoPresupuesto {
  anio: number;

  total_semestres: number;

  semestres_con_presupuesto: number;

  semestres_sin_presupuesto: number;

  presupuesto_registrado: string;

  presupuesto_completo: boolean;

  costo_materiales: string;

  desembolsado_docentes: string;

  pendiente_docentes: string;

  desembolsado_asesores: string;
  pendiente_asesores: string;

  semestres: PresupuestoSemestral[];
}

// =============================================
// DETALLE DEL PRESUPUESTO
// =============================================

export interface PresupuestoDetalle extends PresupuestoSemestral {
  presupuesto: Presupuesto | null;

  historial: PresupuestoHistorial[];
}

// =============================================
// RESPUESTA API
// =============================================

export interface RespuestaPresupuesto {
  ok: boolean;

  mensaje: string;

  presupuesto?: Presupuesto;

  detalle?: PresupuestoDetalle;
}
