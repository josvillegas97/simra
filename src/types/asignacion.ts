export const ESTADOS_INFORMACION = [
  "Enviado",
  "Terminado",
  "No tiene material",
  "Pendiente",
] as const;

export type EstadoInformacion = (typeof ESTADOS_INFORMACION)[number];

export interface Responsabilidad {
  id: string;
  principal: string;
  secundaria: string;
}

export const CANTIDAD_ASIGNACION_MAXIMA = 99_999_999;

export interface AsignacionInput {
  curso_semestre_id: string;
  docente_id: string;
  responsabilidad_id: string;
  contrato_id: string;
  estado_informacion: EstadoInformacion;
  cantidad_personalizada?: number | null;
}

export interface Asignacion extends AsignacionInput {
  id: string;
  cantidad_personalizada: number | null;
}

export interface ActualizarCantidadAsignacionInput {
  id: string;
  cantidad_personalizada: number | null;
}

export interface DetalleCantidadAsignacion {
  id: string;
  curso_semestre_id: string;
  responsabilidad_id: string;
  cantidad_referencia: number | null;
  cantidad_personalizada: number | null;
  cantidad_efectiva: number | null;
  tiene_tarifario: boolean;
  tiene_trabajos: boolean;
  protegido: boolean;
}
