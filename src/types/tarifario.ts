// Tramos de créditos registrados en Supabase.

export const TRAMOS_CREDITOS = ["hasta_2", "3_a_5", "6_o_mas"] as const;

export type TramoCredito = (typeof TRAMOS_CREDITOS)[number];

// Etiquetas para la interfaz.

export const ETIQUETAS_TRAMOS: Record<TramoCredito, string> = {
  hasta_2: "Hasta 2 créditos",
  "3_a_5": "De 3 a 5 créditos",
  "6_o_mas": "6 o más créditos",
};

// Información para registrar un tarifario.

export interface TarifarioInput {
  nombre: string;
}

// Tarifario registrado.

export interface Tarifario extends TarifarioInput {
  id: string;
  bloqueado_at: string | null;
  created_at: string;
  updated_at: string;
}

// Información para registrar una tarifa.

export interface TarifaInput {
  tarifario_id: string;
  responsabilidad_id: string;
  tramo: TramoCredito;
  monto_unitario: number;
  cantidad_referencia: number;
}

// Tarifa registrada.

export interface Tarifa extends TarifaInput {
  id: string;
  created_at: string;
  updated_at: string;
}

// Tarifa con información de la responsabilidad.

export interface TarifaDetalle extends Tarifa {
  responsabilidad: {
    id: string;
    principal: string;
    secundaria: string;
  };
}

// Resumen económico por tramo.

export interface ResumenTarifario {
  tramo: TramoCredito;
  cantidad_materiales: number;
  costo_referencial: number;
}

// Datos para crear o duplicar un tarifario.

export interface CrearTarifarioInput {
  nombre: string;
  tarifario_origen_id?: string | null;
}

// Datos para actualizar el nombre de un tarifario.

export interface ActualizarTarifarioInput {
  nombre: string;
}

// =============================================
// LÍMITES ECONÓMICOS DE SUPABASE
// =============================================

export const MONTO_UNITARIO_MAXIMO = 9999999999.99;

export const CANTIDAD_REFERENCIA_MAXIMA = 2147483647;

// =============================================
// CATEGORÍA DE RESPONSABILIDADES ECONÓMICAS
// =============================================

export const PRINCIPAL_MATERIALES_ACADEMICOS =
  "Elaboracion de materiales academicos";

// =============================================
// MATERIAL ACADÉMICO DISPONIBLE
// =============================================

export interface MaterialAcademicoTarifario {
  id: string;
  principal: string;
  secundaria: string;
}

// =============================================
// DATOS PARA REGISTRAR O ACTUALIZAR UNA TARIFA
// =============================================

export interface GuardarTarifaInput {
  responsabilidad_id: string;
  tramo: TramoCredito;
  monto_unitario: number;
  cantidad_referencia: number;
}

// =============================================
// SOLICITUD DE GUARDADO TRANSACCIONAL
// =============================================

export interface GuardarTarifasInput {
  tarifario_id: string;
  tarifas: GuardarTarifaInput[];
}

// =============================================
// RESULTADO DEL GUARDADO
// =============================================

export interface ResultadoGuardarTarifas {
  tarifario_id: string;
  cantidad_guardada: number;
}

// =============================================
// AGRUPACIÓN DE TARIFAS POR MATERIAL
// =============================================

export interface GrupoTarifaMaterial {
  id: string;
  nombre: string;
  tarifas: Partial<Record<TramoCredito, TarifaDetalle>>;
}
