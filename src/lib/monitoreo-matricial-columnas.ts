// =====================================================
// SIMRA - MONITOREO MATRICIAL
// IDENTIFICACION Y CONFIGURACION DE COLUMNAS
// =====================================================

import type { ConfiguracionVisualMatricial } from "../types/monitoreo-matricial.ts";

import { normalizarAnchoColumnaMatricial } from "./monitoreo-matricial.ts";

// =====================================================
// 1. CONTRATO DE COLUMNA
// =====================================================

export interface DefinicionColumnaMatricial {
  id: string;

  etiqueta: string;

  ancho_predeterminado: number;

  ocultable: boolean;
}

// =====================================================
// 2. COLUMNAS GENERALES
// =====================================================

export const COLUMNAS_GENERALES_MATRICIALES = [
  {
    id: "general:emp",
    etiqueta: "EMP",
    ancho_predeterminado: 100,
    ocultable: true,
  },

  {
    id: "general:curso",
    etiqueta: "Curso",
    ancho_predeterminado: 240,
    ocultable: false,
  },

  {
    id: "general:recursos",
    etiqueta: "Enlace de recursos",
    ancho_predeterminado: 220,
    ocultable: true,
  },

  {
    id: "general:facultad",
    etiqueta: "Facultad",
    ancho_predeterminado: 120,
    ocultable: true,
  },

  {
    id: "general:carrera",
    etiqueta: "Carrera",
    ancho_predeterminado: 120,
    ocultable: true,
  },

  {
    id: "general:ciclo",
    etiqueta: "Ciclo",
    ancho_predeterminado: 120,
    ocultable: true,
  },

  {
    id: "general:docente",
    etiqueta: "Docente",
    ancho_predeterminado: 120,
    ocultable: true,
  },

  {
    id: "general:mdi",
    etiqueta: "Estado MDI",
    ancho_predeterminado: 120,
    ocultable: true,
  },

  {
    id: "general:di",
    etiqueta: "DI",
    ancho_predeterminado: 120,
    ocultable: true,
  },
] as const satisfies readonly DefinicionColumnaMatricial[];

// =====================================================
// 3. COLUMNAS DE SESIONES
// =====================================================

export const COLUMNAS_DETALLADAS_SESION_MATRICIALES = [
  {
    campo: "recurso",
    etiqueta: "Recurso",
  },
  {
    campo: "unidad",
    etiqueta: "Unidad",
  },
  {
    campo: "disenador",
    etiqueta: "Diseñador",
  },
  {
    campo: "tipo_personal",
    etiqueta: "Tipo de personal",
  },
  {
    campo: "ti",
    etiqueta: "TI",
  },
  {
    campo: "estado",
    etiqueta: "Estado",
  },
] as const;

export function obtenerColumnasSesionMatricial(
  numero: number,
  compacto: boolean,
  ancho: number,
): DefinicionColumnaMatricial[] {
  const campos = compacto
    ? [
        {
          campo: "avance",
          etiqueta: "Avance",
        },
      ]
    : COLUMNAS_DETALLADAS_SESION_MATRICIALES;

  return campos.map((campo) => ({
    id: `sesion:${numero}:${campo.campo}`,

    etiqueta: campo.etiqueta,

    ancho_predeterminado: normalizarAnchoColumnaMatricial(ancho),

    ocultable: true,
  }));
}

// =====================================================
// 4. COLUMNAS LMS
// =====================================================

export const COLUMNAS_LMS_MATRICIALES = [
  {
    id: "lms:observacion_despliegue",
    etiqueta: "Observaciones Despliegue",
    ancho_predeterminado: 220,
    ocultable: true,
  },

  {
    id: "lms:programa_curricular",
    etiqueta: "Programa Curricular",
    ancho_predeterminado: 220,
    ocultable: true,
  },

  {
    id: "lms:planificacion_base",
    etiqueta: "Planificación Base",
    ancho_predeterminado: 220,
    ocultable: true,
  },

  {
    id: "lms:ciclo_lms",
    etiqueta: "Ciclo LMS",
    ancho_predeterminado: 90,
    ocultable: true,
  },

  {
    id: "lms:observacion_lms",
    etiqueta: "Obs",
    ancho_predeterminado: 220,
    ocultable: true,
  },
] as const satisfies readonly DefinicionColumnaMatricial[];

// =====================================================
// 5. OBTENER ANCHO EFECTIVO
// =====================================================

export function obtenerAnchoColumnaMatricial(
  columna: DefinicionColumnaMatricial,

  configuracion: ConfiguracionVisualMatricial,
): number {
  const personalizado = configuracion.anchos_individuales[columna.id];

  return normalizarAnchoColumnaMatricial(
    personalizado ?? columna.ancho_predeterminado,
  );
}

// =====================================================
// 6. VERIFICAR VISIBILIDAD
// =====================================================

export function esColumnaVisibleMatricial(
  columna: DefinicionColumnaMatricial,

  configuracion: ConfiguracionVisualMatricial,
): boolean {
  if (!columna.ocultable) {
    return true;
  }

  return !configuracion.columnas_ocultas.includes(columna.id);
}

// =====================================================
// 7. MODIFICAR ANCHO INDIVIDUAL
// =====================================================

export function establecerAnchoIndividualMatricial(
  configuracion: ConfiguracionVisualMatricial,

  columnaId: string,

  ancho: number,
): ConfiguracionVisualMatricial {
  return {
    ...configuracion,

    anchos_individuales: {
      ...configuracion.anchos_individuales,

      [columnaId]: normalizarAnchoColumnaMatricial(ancho),
    },
  };
}

// =====================================================
// 8. RESTABLECER ANCHO INDIVIDUAL
// =====================================================

export function restablecerAnchoIndividualMatricial(
  configuracion: ConfiguracionVisualMatricial,

  columnaId: string,
): ConfiguracionVisualMatricial {
  const anchos = {
    ...configuracion.anchos_individuales,
  };

  delete anchos[columnaId];

  return {
    ...configuracion,

    anchos_individuales: anchos,
  };
}

// =====================================================
// 9. OCULTAR COLUMNA
// =====================================================

export function ocultarColumnaMatricial(
  configuracion: ConfiguracionVisualMatricial,

  columna: DefinicionColumnaMatricial,
): ConfiguracionVisualMatricial {
  if (!columna.ocultable) {
    return configuracion;
  }

  return {
    ...configuracion,

    columnas_ocultas: Array.from(
      new Set([...configuracion.columnas_ocultas, columna.id]),
    ),
  };
}

// =====================================================
// 10. RESTAURAR COLUMNA
// =====================================================

export function restaurarColumnaMatricial(
  configuracion: ConfiguracionVisualMatricial,

  columnaId: string,
): ConfiguracionVisualMatricial {
  return {
    ...configuracion,

    columnas_ocultas: configuracion.columnas_ocultas.filter(
      (id) => id !== columnaId,
    ),
  };
}

// =====================================================
// 11. RESTAURAR TODAS LAS COLUMNAS
// =====================================================

export function restaurarTodasColumnasMatriciales(
  configuracion: ConfiguracionVisualMatricial,
): ConfiguracionVisualMatricial {
  return {
    ...configuracion,

    columnas_ocultas: [],
  };
}
