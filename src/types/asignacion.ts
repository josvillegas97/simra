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

export interface AsignacionInput {
  curso_semestre_id: string;
  docente_id: string;
  responsabilidad_id: string;
  contrato_id: string;
  estado_informacion: EstadoInformacion;
}

export interface Asignacion extends AsignacionInput {
  id: string;
}
