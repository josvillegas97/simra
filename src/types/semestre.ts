// =============================================
// TIPOS DE SEMESTRES ACADEMICOS
// =============================================

export interface Semestre {
  id: string;
  codigo: string;
  inicio: string | null;
  fin: string | null;
  tarifario_id: string | null;
  created_at: string;
  updated_at: string;
}

// =============================================
// REGISTRO Y EDICION ACADEMICA DEL SEMESTRE
// =============================================

export interface SemestreInput {
  codigo: string;
  inicio: string | null;
  fin: string | null;
}

// =============================================
// TARIFARIO ASOCIADO AL SEMESTRE
// =============================================

export interface TarifarioSemestre {
  id: string;
  nombre: string;
  bloqueado_at: string | null;
}

// =============================================
// SEMESTRE CON INFORMACION ECONOMICA
// =============================================

export interface SemestreDetalle extends Semestre {
  tarifario: TarifarioSemestre | null;
}

// =============================================
// ESTADOS DE CONFIGURACION DEL TARIFARIO
// =============================================

export type EstadoTarifarioSemestre =
  "disponible" | "asociado" | "ocupado" | "incompleto" | "protegido";

// =============================================
// TARIFARIOS PARA CONFIGURACION DEL SEMESTRE
// =============================================

export interface TarifarioDisponibleSemestre extends TarifarioSemestre {
  semestre_id: string | null;

  semestre_codigo: string | null;

  cantidad_tarifas: number;

  cantidad_tarifas_requeridas: number;

  completo: boolean;

  disponible: boolean;

  estado: EstadoTarifarioSemestre;
}

// =============================================
// ASOCIACION O DESASOCIACION DE TARIFARIO
// =============================================

export interface AsociarTarifarioSemestreInput {
  semestre_id: string;

  tarifario_id: string | null;
}
