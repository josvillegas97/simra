// =============================================
// CONCEPTOS ECONOMICOS
// =============================================

export const CONCEPTOS_EQUIPO_DISENO = [
  "equipo_extras",
  "disenadores_externos",
] as const;

export type ConceptoEquipoDiseno = (typeof CONCEPTOS_EQUIPO_DISENO)[number];

export const ETIQUETAS_CONCEPTO_EQUIPO_DISENO: Record<
  ConceptoEquipoDiseno,
  string
> = {
  equipo_extras: "Equipo extras",
  disenadores_externos: "Diseñadores externos",
};

// =============================================
// REGISTRO ECONOMICO
// =============================================

export interface MontoEquipoDiseno {
  id: string;

  semestre_id: string;

  concepto: ConceptoEquipoDiseno;

  monto_asignado: string;

  observacion: string;

  created_at: string;

  updated_at: string;
}

// =============================================
// HISTORIAL ECONOMICO
// =============================================

export type TipoOperacionMontoEquipoDiseno = "creacion" | "ajuste";

export interface HistorialMontoEquipoDiseno {
  id: string;

  monto_equipo_id: string;

  tipo_operacion: TipoOperacionMontoEquipoDiseno;

  monto_anterior: string | null;

  monto_nuevo: string;

  observacion: string;

  created_at: string;
}

// =============================================
// CREAR MONTO ASIGNADO
// =============================================

export interface CrearMontoEquipoDisenoInput {
  semestre_id: string;

  concepto: ConceptoEquipoDiseno;

  monto_asignado: string;

  observacion: string;
}

// =============================================
// ACTUALIZAR MONTO ASIGNADO
// =============================================

export interface ActualizarMontoEquipoDisenoInput {
  monto_equipo_id: string;

  updated_at_esperado: string;

  monto_asignado: string;

  observacion: string;
}

// =============================================
// ESTADO DE CONFIGURACION
// =============================================

export type EstadoConfiguracionEquipoDiseno =
  "sin_configurar" | "configuracion_parcial" | "configurado";

export const ETIQUETAS_ESTADO_CONFIGURACION_EQUIPO: Record<
  EstadoConfiguracionEquipoDiseno,
  string
> = {
  sin_configurar: "Sin configurar",
  configuracion_parcial: "Configuración parcial",
  configurado: "Configurado",
};

// =============================================
// DATOS PARA CALCULO ECONOMICO
// =============================================

export interface DatosCalculoEquiposDiseno {
  equipo_extras: string | null;

  disenadores_externos: string | null;
}

// =============================================
// RESULTADO DEL CALCULO
// =============================================

export interface ResultadoCalculoEquiposDiseno extends DatosCalculoEquiposDiseno {
  monto_registrado: string;

  monto_total: string | null;

  configuracion_completa: boolean;

  estado: EstadoConfiguracionEquipoDiseno;
}

// =============================================
// RESUMEN SEMESTRAL
// =============================================

export interface EquiposDisenoSemestral extends ResultadoCalculoEquiposDiseno {
  semestre_id: string;

  semestre_codigo: string;

  inicio: string;

  fin: string;

  registro_equipo_extras: MontoEquipoDiseno | null;

  registro_disenadores_externos: MontoEquipoDiseno | null;
}

// =============================================
// DETALLE ECONOMICO
// =============================================

export interface DetalleMontoEquipoDiseno extends MontoEquipoDiseno {
  semestre_codigo: string;

  historial: HistorialMontoEquipoDiseno[];
}

// =============================================
// RESPUESTA API
// =============================================

export interface RespuestaMontoEquipoDiseno {
  ok: boolean;

  mensaje: string;

  codigo?: string;

  monto?: MontoEquipoDiseno;

  detalle?: DetalleMontoEquipoDiseno;

  semestres?: EquiposDisenoSemestral[];
}
