// =====================================================
// SIMRA - MONITOREO ACADEMICO
// ETAPA 31.3.4.8 - SERVICIO LMS
// MIGRACION 051
// =====================================================

import type { MonitoreoLMS } from "../types/monitoreo.ts";

import {
  ErrorMonitoreo,
  verificarEntornoMonitoreo,
  validarIdMonitoreo,
  consultarRegistrosMonitoreo,
  obtenerRegistroMonitoreo,
  crearRegistroMonitoreo,
  actualizarRegistroMonitoreo,
  obtenerDatosValidadosMonitoreo,
} from "./monitoreo-base.server.ts";

import {
  validarCreacionMonitoreo,
  validarActualizacionMonitoreo,
  validarIdentidadMonitoreo,
} from "../utils/monitoreo.ts";

// =====================================================
// 1. TIPOS DEL SERVICIO
// =====================================================

export interface FiltrosMonitoreoLMS {
  curso_semestre_id?: string;
}

export interface ResumenInformacionLMS {
  curso_semestre_id: string;

  tiene_registro: boolean;

  tiene_programa_curricular: boolean;

  tiene_planificacion_base: boolean;

  tiene_ciclo_lms: boolean;

  tiene_observacion_despliegue: boolean;

  tiene_observacion_lms: boolean;

  updated_at: string | null;
}

// =====================================================
// 2. LISTAR INFORMACION LMS
// =====================================================

export async function listarMonitoreoLMS(
  filtros: FiltrosMonitoreoLMS = {},
): Promise<MonitoreoLMS[]> {
  verificarEntornoMonitoreo();

  return consultarRegistrosMonitoreo("monitoreo_lms", filtros);
}

// =====================================================
// 3. OBTENER REGISTRO LMS POR ID
// =====================================================

export async function obtenerMonitoreoLMS(id: string): Promise<MonitoreoLMS> {
  verificarEntornoMonitoreo();

  const registro = await obtenerRegistroMonitoreo("monitoreo_lms", id);

  if (!registro) {
    throw new ErrorMonitoreo(
      "REGISTRO_NO_ENCONTRADO",
      "El registro de información LMS no existe.",
    );
  }

  return registro;
}

// =====================================================
// 4. OBTENER INFORMACION LMS POR CURSO-SEMESTRE
// =====================================================

export async function obtenerLMSPorCursoSemestre(
  cursoSemestreId: string,
): Promise<MonitoreoLMS | null> {
  verificarEntornoMonitoreo();

  const id = validarIdMonitoreo(cursoSemestreId);

  const registros = await listarMonitoreoLMS({
    curso_semestre_id: id,
  });

  return registros[0] ?? null;
}

// =====================================================
// 5. CREAR INFORMACION LMS
// =====================================================

export async function crearMonitoreoLMS(
  entrada: unknown,
): Promise<MonitoreoLMS> {
  verificarEntornoMonitoreo();

  const datos = obtenerDatosValidadosMonitoreo(
    validarCreacionMonitoreo("monitoreo_lms", entrada),
  );

  // PostgreSQL garantiza:
  //
  // 1. Existencia del curso-semestre.
  // 2. Un unico registro LMS por curso-semestre.
  // 3. Generacion de identificador y fechas.
  // 4. Escritura transaccional.

  return crearRegistroMonitoreo("monitoreo_lms", datos);
}

// =====================================================
// 6. ACTUALIZAR INFORMACION LMS
// =====================================================

export async function actualizarMonitoreoLMS(
  id: string,
  updatedAtEsperado: string,
  entrada: unknown,
): Promise<MonitoreoLMS> {
  verificarEntornoMonitoreo();

  const identidad = obtenerDatosValidadosMonitoreo(
    validarIdentidadMonitoreo(id, updatedAtEsperado),
  );

  const datos = obtenerDatosValidadosMonitoreo(
    validarActualizacionMonitoreo("monitoreo_lms", entrada),
  );

  return actualizarRegistroMonitoreo(
    "monitoreo_lms",
    identidad.id,
    identidad.updated_at,
    datos,
  );
}

// =====================================================
// 7. ACTUALIZAR PROGRAMA CURRICULAR
// =====================================================

export async function actualizarProgramaCurricularLMS(
  id: string,
  updatedAtEsperado: string,
  programaCurricular: string | null,
): Promise<MonitoreoLMS> {
  return actualizarMonitoreoLMS(id, updatedAtEsperado, {
    programa_curricular: programaCurricular,
  });
}

// =====================================================
// 8. ACTUALIZAR PLANIFICACION BASE
// =====================================================

export async function actualizarPlanificacionBaseLMS(
  id: string,
  updatedAtEsperado: string,
  planificacionBase: string | null,
): Promise<MonitoreoLMS> {
  return actualizarMonitoreoLMS(id, updatedAtEsperado, {
    planificacion_base: planificacionBase,
  });
}

// =====================================================
// 9. ACTUALIZAR CICLO LMS
// =====================================================

export async function actualizarCicloLMS(
  id: string,
  updatedAtEsperado: string,
  cicloLMS: string | null,
): Promise<MonitoreoLMS> {
  return actualizarMonitoreoLMS(id, updatedAtEsperado, {
    ciclo_lms: cicloLMS,
  });
}

// =====================================================
// 10. ACTUALIZAR OBSERVACION DE DESPLIEGUE
// =====================================================

export async function actualizarObservacionDespliegueLMS(
  id: string,
  updatedAtEsperado: string,
  observacion: string | null,
): Promise<MonitoreoLMS> {
  return actualizarMonitoreoLMS(id, updatedAtEsperado, {
    observacion_despliegue: observacion,
  });
}

// =====================================================
// 11. ACTUALIZAR OBSERVACION LMS
// =====================================================

export async function actualizarObservacionLMS(
  id: string,
  updatedAtEsperado: string,
  observacion: string | null,
): Promise<MonitoreoLMS> {
  return actualizarMonitoreoLMS(id, updatedAtEsperado, {
    observacion_lms: observacion,
  });
}

// =====================================================
// 12. VERIFICAR CONTENIDO DE UN CAMPO
// =====================================================

function tieneContenido(valor: string | null | undefined): boolean {
  return typeof valor === "string" && valor.trim().length > 0;
}

// =====================================================
// 13. CALCULAR RESUMEN DE INFORMACION LMS
// =====================================================

export function calcularResumenInformacionLMS(
  cursoSemestreId: string,
  registro: MonitoreoLMS | null,
): ResumenInformacionLMS {
  const id = validarIdMonitoreo(cursoSemestreId);

  if (registro !== null && registro.curso_semestre_id !== id) {
    throw new ErrorMonitoreo(
      "REFERENCIA_INVALIDA",
      "La información LMS no pertenece al curso seleccionado.",
    );
  }

  return {
    curso_semestre_id: id,

    tiene_registro: registro !== null,

    tiene_programa_curricular: tieneContenido(registro?.programa_curricular),

    tiene_planificacion_base: tieneContenido(registro?.planificacion_base),

    tiene_ciclo_lms: tieneContenido(registro?.ciclo_lms),

    tiene_observacion_despliegue: tieneContenido(
      registro?.observacion_despliegue,
    ),

    tiene_observacion_lms: tieneContenido(registro?.observacion_lms),

    updated_at: registro?.updated_at ?? null,
  };
}

// =====================================================
// 14. CONSULTAR RESUMEN DE INFORMACION LMS
// =====================================================

export async function obtenerResumenInformacionLMS(
  cursoSemestreId: string,
): Promise<ResumenInformacionLMS> {
  verificarEntornoMonitoreo();

  const id = validarIdMonitoreo(cursoSemestreId);

  const registro = await obtenerLMSPorCursoSemestre(id);

  return calcularResumenInformacionLMS(id, registro);
}
