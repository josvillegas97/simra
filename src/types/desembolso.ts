import type { RemuneracionResumen, Remuneracion } from "./remuneracion";

// =============================================
// MODALIDADES DE PAGO
// =============================================

export const MODALIDADES_PAGO = ["completo", "parcial"] as const;

export type ModalidadPago = (typeof MODALIDADES_PAGO)[number];

// =============================================
// DESEMBOLSO REGISTRADO
// =============================================

export interface Desembolso {
  id: string;

  remuneracion_id: string;

  operacion_id: string;

  fecha: string;

  monto: string;

  referencia: string | null;

  observacion: string | null;

  created_at: string;

  updated_at: string;
}

// =============================================
// REGISTRAR DESEMBOLSO
// =============================================

export interface RegistrarDesembolsoInput {
  remuneracion_id: string;

  updated_at_esperado: string;

  operacion_id: string;

  fecha: string;

  monto: string;

  referencia: string | null;

  observacion: string | null;
}

// =============================================
// PREVISUALIZACION DEL PAGO
// =============================================

export interface DatosCalculoDesembolso {
  monto_remuneracion: string;

  monto_desembolsado: string;

  modalidad_pago: ModalidadPago;

  monto_parcial: string | null;
}

export interface ResultadoCalculoDesembolso {
  monto_remuneracion: string;

  monto_desembolsado_anterior: string;

  saldo_pendiente_anterior: string;

  monto_desembolso: string;

  monto_desembolsado_final: string;

  saldo_pendiente_final: string;

  pago_completado: boolean;
}

// =============================================
// DETALLE DE PAGOS
// =============================================

export interface DetalleDesembolsos extends RemuneracionResumen {
  remuneracion: Remuneracion;

  desembolsos: Desembolso[];

  total_desembolsos: number;
}

// =============================================
// RESPUESTA API
// =============================================

export interface RespuestaDesembolso {
  ok: boolean;

  mensaje: string;

  desembolso?: Desembolso;

  detalle?: DetalleDesembolsos;
}
