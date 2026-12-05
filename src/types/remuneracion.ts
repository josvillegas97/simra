export const MODALIDADES_CALCULO = [
  "completo",
  "porcentual",
  "personalizado",
] as const;

export type ModalidadCalculo = (typeof MODALIDADES_CALCULO)[number];

export const ETIQUETAS_MODALIDAD: Record<ModalidadCalculo, string> = {
  completo: "Pago completo",
  porcentual: "Descuento porcentual",
  personalizado: "Monto personalizado",
};

export const ESTADOS_ADMINISTRATIVOS = [
  "Pendiente",
  "En proceso",
  "Aprobado",
] as const;

export type EstadoAdministrativo = (typeof ESTADOS_ADMINISTRATIVOS)[number];

export type EstadoRegistroRemuneracion = "sin_remuneracion" | "registrada";

export type EstadoPagoRemuneracion =
  "sin_desembolso" | "parcial" | "pagado" | "sin_importe";

export const ETIQUETAS_ESTADO_PAGO: Record<EstadoPagoRemuneracion, string> = {
  sin_desembolso: "Sin desembolso",
  parcial: "Pago parcial",
  pagado: "Pagado",
  sin_importe: "Sin importe por pagar",
};

export interface Remuneracion {
  id: string;
  trabajo_id: string;

  monto_base: string;
  monto: string;
  monto_descuento: string;
  monto_desembolsado: string;

  modalidad_calculo: ModalidadCalculo;
  porcentaje_descuento: number | null;
  justificacion_ajuste: string | null;

  estado_administrativo: EstadoAdministrativo;
  observacion: string | null;

  created_at: string;
  updated_at: string;
}

export interface DatosCalculoRemuneracion {
  monto_base: string;
  modalidad_calculo: ModalidadCalculo;
  porcentaje_descuento: number | null;
  monto_personalizado: string | null;
  justificacion_ajuste: string | null;
  monto_desembolsado: string;
}

export interface ResultadoCalculoRemuneracion {
  monto_base: string;
  monto_descuento: string;
  monto_final: string;
  monto_desembolsado: string;
  saldo_pendiente: string;

  modalidad_calculo: ModalidadCalculo;
  porcentaje_descuento: number | null;
  justificacion_ajuste: string | null;

  estado_pago: EstadoPagoRemuneracion;
}

export interface CrearRemuneracionInput {
  trabajo_id: string;
  trabajo_updated_at_esperado: string;

  modalidad_calculo: ModalidadCalculo;
  porcentaje_descuento: number | null;
  monto_personalizado: string | null;
  justificacion_ajuste: string | null;

  observacion: string | null;
}

export interface ActualizarRemuneracionInput {
  id: string;
  updated_at_esperado: string;

  modalidad_calculo: ModalidadCalculo;
  porcentaje_descuento: number | null;
  monto_personalizado: string | null;
  justificacion_ajuste: string | null;

  observacion: string | null;
}

export interface ActualizarEstadoRemuneracionInput {
  id: string;
  updated_at_esperado: string;
  estado_administrativo: EstadoAdministrativo;
}

export interface DatosHistorialRemuneracion {
  monto_base: string;
  monto: string;
  monto_descuento: string;

  modalidad_calculo: ModalidadCalculo;
  porcentaje_descuento: number | null;
  justificacion_ajuste: string | null;
}

export interface HistorialRemuneracion {
  id: string;
  remuneracion_id: string;

  tipo_operacion: "creacion" | "ajuste";

  datos_anteriores: DatosHistorialRemuneracion | null;

  datos_nuevos: DatosHistorialRemuneracion;

  created_at: string;
}

export interface RemuneracionResumen {
  trabajo_id: string;
  trabajo_updated_at: string;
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

  cantidad_realizada: number;
  horas_registradas: number;

  monto_unitario: string;
  monto_base: string;

  remuneracion_id: string | null;
  monto_descuento: string | null;
  monto_final: string | null;

  monto_desembolsado: string;
  saldo_pendiente: string | null;

  modalidad_calculo: ModalidadCalculo | null;

  estado_administrativo: EstadoAdministrativo | null;

  estado_registro: EstadoRegistroRemuneracion;
  estado_pago: EstadoPagoRemuneracion | null;
}

export interface RemuneracionDetalle extends RemuneracionResumen {
  remuneracion: Remuneracion | null;
  historial: HistorialRemuneracion[];
}

export interface FiltrosRemuneraciones {
  semestre_id?: string;
  facultad_id?: string;
  escuela_id?: string;
  curso_id?: string;
  ciclo?: string;
  docente_id?: string;
  responsabilidad_id?: string;

  estado_registro?: string;
  estado_administrativo?: string;
  estado_pago?: string;
  modalidad_calculo?: string;

  busqueda?: string;
}

export interface IndicadoresRemuneraciones {
  total_trabajos: number;
  total_docentes: number;
  total_cursos: number;

  trabajos_sin_remuneracion: number;
  remuneraciones_registradas: number;

  remuneraciones_pendientes: number;
  remuneraciones_en_proceso: number;
  remuneraciones_aprobadas: number;

  remuneraciones_con_descuento: number;

  monto_base_total: string;
  monto_base_sin_remuneracion: string;
  monto_base_registrado: string;

  monto_descuento_total: string;
  monto_remuneracion_total: string;
  monto_desembolsado_total: string;
  saldo_pendiente_total: string;
}

export interface RespuestaRemuneracion {
  ok: boolean;
  mensaje: string;
  remuneracion?: Remuneracion;
  detalle?: RemuneracionDetalle;
}
