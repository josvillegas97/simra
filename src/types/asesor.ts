import type { EstadoPagoRemuneracion } from "./remuneracion";

export const TIPOS_ASESOR = [
  "docente",
  "persona_externa",
  "empresa_externa",
] as const;

export type TipoAsesor = (typeof TIPOS_ASESOR)[number];

export const ETIQUETAS_TIPO_ASESOR: Record<TipoAsesor, string> = {
  docente: "Docente registrado",
  persona_externa: "Persona externa",
  empresa_externa: "Empresa externa",
};

export const MODALIDADES_ASESORIA = ["curso", "sesion"] as const;

export type ModalidadAsesoria = (typeof MODALIDADES_ASESORIA)[number];

export const ETIQUETAS_MODALIDAD_ASESORIA: Record<ModalidadAsesoria, string> = {
  curso: "Curso",
  sesion: "Sesión",
};

export type EstadoAdministrativoAsesor =
  "Pendiente" | "En proceso" | "Aprobado";

// =============================================
// CATALOGO DE ASESORES
// =============================================

export interface Asesor {
  id: string;
  tipo_asesor: TipoAsesor;
  docente_id: string | null;
  nombres: string | null;
  apellidos: string | null;
  razon_social: string | null;
  nombre_completo: string;
  activo: boolean;
  created_at: string;
  updated_at: string;
}

export interface CrearAsesorInput {
  tipo_asesor: TipoAsesor;
  docente_id: string | null;
  nombres: string | null;
  apellidos: string | null;
  razon_social: string | null;
}

export interface ActualizarAsesorInput {
  id: string;
  updated_at_esperado: string;
  nombres: string | null;
  apellidos: string | null;
  razon_social: string | null;
  activo: boolean;
}

// =============================================
// SERVICIOS DE ASESORIA
// =============================================

export interface ServicioAsesor {
  id: string;
  asesor_id: string;
  grupo_id: string | null;
  semestre_id: string;
  escuela_id: string;
  modalidad: ModalidadAsesoria;
  cantidad: number;
  monto_unitario: string;
  monto_total: string;
  monto_desembolsado: string;
  estado_administrativo: EstadoAdministrativoAsesor;
  descripcion: string | null;
  observacion: string | null;
  created_at: string;
  updated_at: string;
}

export interface DatosServicioAsesor {
  escuela_id: string;
  modalidad: ModalidadAsesoria;
  cantidad: number;
  monto_unitario: string;
  descripcion: string | null;
  observacion: string | null;
}

export interface CrearServicioAsesorInput extends DatosServicioAsesor {
  asesor_id: string;
  semestre_id: string;
}

export interface CrearServiciosAsesorMasivoInput {
  operacion_id: string;
  asesor_id: string;
  semestre_id: string;
  servicios: DatosServicioAsesor[];
}

export interface ActualizarServicioAsesorInput extends Omit<
  DatosServicioAsesor,
  "escuela_id"
> {
  id: string;
  updated_at_esperado: string;
  estado_administrativo: EstadoAdministrativoAsesor;
}

// =============================================
// HISTORIAL ECONOMICO
// =============================================

export interface DatosHistorialServicioAsesor {
  modalidad: ModalidadAsesoria;
  cantidad: number;
  monto_unitario: string;
  monto_total: string;
  observacion: string | null;
}

export interface HistorialServicioAsesor {
  id: string;
  pago_asesor_id: string;
  tipo_operacion: "creacion" | "ajuste";
  datos_anteriores: DatosHistorialServicioAsesor | null;
  datos_nuevos: DatosHistorialServicioAsesor;
  created_at: string;
}

// =============================================
// DESEMBOLSOS
// =============================================

export interface DesembolsoAsesor {
  id: string;
  pago_asesor_id: string;
  operacion_id: string;
  grupo_id: string | null;
  fecha: string;
  monto: string;
  referencia: string | null;
  observacion: string | null;
  created_at: string;
  updated_at: string;
}

export interface RegistrarDesembolsoAsesorInput {
  pago_asesor_id: string;
  updated_at_esperado: string;
  operacion_id: string;
  fecha: string;
  monto: string;
  referencia: string | null;
  observacion: string | null;
}

export interface DistribucionDesembolsoAsesor {
  pago_asesor_id: string;
  operacion_id: string;
  updated_at_esperado: string;
  monto: string;
}

export interface RegistrarDesembolsoAsesorAgrupadoInput {
  operacion_id: string;
  asesor_id: string;
  semestre_id: string;
  fecha: string;
  monto_total: string;
  referencia: string | null;
  observacion: string | null;
  distribucion: DistribucionDesembolsoAsesor[];
}

export interface DesembolsoAsesorAgrupado {
  id: string;
  asesor_id: string;
  semestre_id: string;
  fecha: string;
  monto_total: string;
  referencia: string | null;
  observacion: string | null;
  distribucion: DistribucionDesembolsoAsesor[];
  created_at: string;
}

export interface OperacionServiciosAsesor {
  id: string;
  asesor_id: string;
  semestre_id: string;
  servicios: DatosServicioAsesor[];
  servicios_ids: string[];
  created_at: string;
}

export interface DatosDistribucionDesembolsoAsesor {
  pago_asesor_id: string;
  saldo_pendiente: string;
  monto: string;
}

export interface ResultadoDistribucionDesembolsoAsesor {
  total_disponible: string;
  monto_distribuido: string;
  monto_sin_distribuir: string;
  saldo_pendiente_final: string;
  distribucion_completa: boolean;
}

// =============================================
// CALCULOS ECONOMICOS
// =============================================

export interface DatosCalculoAsesoria {
  cantidad: number;
  monto_unitario: string;
  monto_desembolsado: string;
}

export interface ResultadoCalculoAsesoria {
  cantidad: number;
  monto_unitario: string;
  monto_total: string;
  monto_desembolsado: string;
  saldo_pendiente: string;
  estado_pago: EstadoPagoRemuneracion;
}

export interface DatosCalculoDesembolsoAsesor {
  monto_total: string;
  monto_desembolsado: string;
  modalidad_pago: "completo" | "parcial";
  monto_parcial: string | null;
}

export interface ResultadoCalculoDesembolsoAsesor {
  monto_total: string;
  monto_desembolsado_anterior: string;
  saldo_pendiente_anterior: string;
  monto_desembolso: string;
  monto_desembolsado_final: string;
  saldo_pendiente_final: string;
  pago_completado: boolean;
}

// =============================================
// RESUMEN INSTITUCIONAL
// =============================================

export interface ServicioAsesorResumen extends ServicioAsesor {
  asesor_nombre: string;
  tipo_asesor: TipoAsesor;
  asesor_activo: boolean;

  semestre_codigo: string;

  facultad_id: string;
  facultad_nombre: string;
  escuela_nombre: string;

  saldo_pendiente: string;
  estado_pago: EstadoPagoRemuneracion;
}

export interface ServicioAsesorDetalle extends ServicioAsesorResumen {
  historial: HistorialServicioAsesor[];
  desembolsos: DesembolsoAsesor[];
  total_desembolsos: number;
}

// =============================================
// FILTROS
// =============================================

export interface FiltrosAsesores {
  semestre_id?: string;
  facultad_id?: string;
  escuela_id?: string;
  asesor_id?: string;
  tipo_asesor?: TipoAsesor | "todos";
  modalidad?: ModalidadAsesoria | "todos";
  estado_administrativo?: EstadoAdministrativoAsesor | "todos";
  estado_pago?: EstadoPagoRemuneracion | "todos";
  busqueda?: string;
}

// =============================================
// INDICADORES
// =============================================

export interface IndicadoresAsesores {
  total_asesores: number;
  total_docentes_asesores: number;
  total_personas_externas: number;
  total_empresas_externas: number;

  total_facultades: number;
  total_escuelas: number;
  total_servicios: number;

  cantidad_cursos: number;
  cantidad_sesiones: number;

  servicios_pendientes: number;
  servicios_en_proceso: number;
  servicios_aprobados: number;

  servicios_sin_desembolso: number;
  servicios_pago_parcial: number;
  servicios_pagados: number;
  servicios_sin_importe: number;

  monto_cursos: string;
  monto_sesiones: string;

  monto_total: string;
  monto_desembolsado: string;
  saldo_pendiente: string;
}

// =============================================
// CONSOLIDADO POR ASESOR
// =============================================

export interface ConsolidadoAsesor {
  asesor_id: string;
  asesor_nombre: string;
  tipo_asesor: TipoAsesor;

  total_servicios: number;
  cantidad_cursos: number;
  cantidad_sesiones: number;

  monto_total: string;
  monto_desembolsado: string;
  saldo_pendiente: string;
}

// =============================================
// RESOLUCION DE OPERACIONES PENDIENTES
// =============================================

export type EstadoResolucionOperacionAsesor = "registrada" | "cancelada";

export interface ResolucionOperacionAsesor {
  operacion_id: string;
  estado: EstadoResolucionOperacionAsesor;
}

// =============================================
// RESPUESTA API
// =============================================

export interface RespuestaAsesor {
  ok: boolean;
  mensaje: string;

  codigo?: string;

  asesor?: Asesor;
  asesores?: Asesor[];

  servicio?: ServicioAsesor;
  servicios?: ServicioAsesor[];
  servicios_ids?: string[];

  desembolso?: DesembolsoAsesor;
  detalle?: ServicioAsesorDetalle;

  desembolso_agrupado?: DesembolsoAsesorAgrupado;
  operacion_servicios?: OperacionServiciosAsesor;

  resolucion_operacion?: ResolucionOperacionAsesor;
}
