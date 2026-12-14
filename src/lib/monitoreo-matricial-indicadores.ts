// =====================================================
// SIMRA - MONITOREO MATRICIAL
// INDICADORES DE SEGUIMIENTO ACADEMICO
// =====================================================

import type { ResultadoConsultaMatricial } from "../types/monitoreo-matricial.ts";

// =====================================================
// 1. CONTRATO DE INDICADORES
// =====================================================

export interface IndicadoresMonitoreoMatricial {
  cursos_filtrados: number;

  cursos_pagina: number;

  cursos_con_monitoreo: number;

  cursos_sin_monitoreo: number;

  unidades_activas: number;

  sesiones_activas: number;

  sesiones_evaluacion: number;

  sesiones_completadas: number;

  sesiones_sin_recursos: number;

  sesiones_sin_avance_registrado: number;

  recursos_activos: number;

  recursos_aprobados: number;

  recursos_implementados: number;

  avance_implementacion: number | null;

  avance_completo: boolean;
}

// =====================================================
// 2. CALCULAR INDICADORES REALES
// =====================================================

export function calcularIndicadoresMatriciales(
  resultado: ResultadoConsultaMatricial,
): IndicadoresMonitoreoMatricial {
  const indicadores: IndicadoresMonitoreoMatricial = {
    cursos_filtrados: resultado.total_cursos_filtrados,

    cursos_pagina: resultado.filas.length,

    cursos_con_monitoreo: resultado.cursos_con_monitoreo,

    cursos_sin_monitoreo: resultado.cursos_sin_monitoreo,

    unidades_activas: 0,

    sesiones_activas: 0,

    sesiones_evaluacion: 0,

    sesiones_completadas: 0,

    sesiones_sin_recursos: 0,

    sesiones_sin_avance_registrado: 0,

    recursos_activos: 0,

    recursos_aprobados: 0,

    recursos_implementados: 0,

    avance_implementacion: null,

    avance_completo: true,
  };

  // ===================================================
  // 2.1. RECORRER CURSOS CONSULTADOS
  // ===================================================

  for (const fila of resultado.filas) {
    if (!fila.monitoreo) {
      continue;
    }

    // =================================================
    // 2.2. RECORRER UNIDADES ACTIVAS
    // =================================================

    for (const unidad of fila.monitoreo.unidades) {
      if (!unidad.activo) {
        continue;
      }

      indicadores.unidades_activas++;

      // ===============================================
      // 2.3. RECORRER SESIONES ACTIVAS
      // ===============================================

      for (const sesion of unidad.sesiones) {
        if (!sesion.activo) {
          continue;
        }

        indicadores.sesiones_activas++;

        // Las evaluaciones no participan
        // en el avance de produccion de recursos.

        if (sesion.tipo_sesion === "evaluacion") {
          indicadores.sesiones_evaluacion++;

          continue;
        }

        const recursosActivos = sesion.recursos.filter(
          (recurso) => recurso.activo,
        ).length;

        if (recursosActivos === 0) {
          indicadores.sesiones_sin_recursos++;
        }

        // =============================================
        // 2.4. RECUPERAR AVANCE OFICIAL
        // =============================================

        const avance = sesion.avance;

        if (!avance) {
          indicadores.sesiones_sin_avance_registrado++;

          indicadores.recursos_activos += recursosActivos;

          if (recursosActivos > 0) {
            indicadores.avance_completo = false;
          }

          continue;
        }

        indicadores.recursos_activos += avance.recursos_activos;

        indicadores.recursos_aprobados += avance.recursos_aprobados;

        indicadores.recursos_implementados += avance.recursos_implementados;

        if (
          avance.recursos_activos > 0 &&
          avance.recursos_implementados === avance.recursos_activos
        ) {
          indicadores.sesiones_completadas++;
        }
      }
    }
  }

  // ===================================================
  // 2.5. CALCULAR PORCENTAJE DE IMPLEMENTACION
  // ===================================================

  if (indicadores.avance_completo && indicadores.recursos_activos > 0) {
    indicadores.avance_implementacion = Math.min(
      100,

      Math.max(
        0,

        Math.round(
          (indicadores.recursos_implementados / indicadores.recursos_activos) *
            1000,
        ) / 10,
      ),
    );
  }

  return indicadores;
}
