// =====================================================
// SIMRA - MONITOREO MATRICIAL
// ETAPA 32.3 - CREACION DE RECURSOS
// MIGRACION 056
// =====================================================

import type {
  MonitoreoRecurso,
  ResultadoCreacionRecursoMatricial,
} from "../types/monitoreo.ts";

import {
  esObjetoMonitoreo,
  esVersionMonitoreo,
  validarCreacionRecursoMatricial,
} from "../utils/monitoreo.ts";

import { esUUIDMonitoreo } from "../utils/monitoreo-catalogos.ts";

import {
  ErrorMonitoreo,
  verificarEntornoMonitoreo,
  obtenerClienteMonitoreo,
  obtenerDatosValidadosMonitoreo,
  procesarErrorBDMonitoreo,
} from "./monitoreo-base.server.ts";

// =====================================================
// 1. PROTECCION TEMPORAL DEL ENTORNO
// =====================================================

function verificarEntornoRecursoMatricial(): void {
  verificarEntornoMonitoreo();

  if (import.meta.env.MODE !== "test") {
    throw new ErrorMonitoreo(
      "ACCESO_NO_DISPONIBLE",
      "El registro matricial de recursos solo está disponible en SIMRA-TEST.",
    );
  }
}

// =====================================================
// 2. CREAR RECURSO MATRICIAL
// =====================================================

export async function crearRecursoMatricial(
  entrada: unknown,
): Promise<ResultadoCreacionRecursoMatricial> {
  verificarEntornoRecursoMatricial();

  // ===================================================
  // 2.1. VALIDAR SOLICITUD
  // ===================================================

  const datos = obtenerDatosValidadosMonitoreo(
    validarCreacionRecursoMatricial(entrada),
  );

  // ===================================================
  // 2.2. OBTENER CLIENTE SUPABASE
  // ===================================================

  const supabase = await obtenerClienteMonitoreo();

  // ===================================================
  // 2.3. EJECUTAR OPERACION TRANSACCIONAL
  // ===================================================

  const { data, error } = await supabase.rpc(
    "crear_recurso_matricial_transaccional",

    {
      p_curso_semestre_id: datos.p_curso_semestre_id,

      p_sesion_id: datos.p_sesion_id,

      p_updated_at_esperado: datos.p_updated_at_esperado,

      p_tipo_recurso_id: datos.p_tipo_recurso_id,

      p_estado_recurso_id: datos.p_estado_recurso_id,
    },
  );

  // ===================================================
  // 2.4. PROCESAR ERRORES
  // ===================================================

  if (error) {
    if (error.message === "IMPLEMENTACION_REQUIERE_RPC") {
      throw new ErrorMonitoreo(
        "IMPLEMENTACION_REQUIERE_RPC",
        "El recurso debe seguir el proceso de aprobación e implementación.",
      );
    }

    procesarErrorBDMonitoreo(error);
  }

  // ===================================================
  // 2.5. VALIDAR RESPUESTA GENERAL
  // ===================================================

  const resultado: unknown = data;

  if (
    !esObjetoMonitoreo(resultado) ||
    !esObjetoMonitoreo(resultado.recurso) ||
    !esVersionMonitoreo(resultado.sesion_updated_at)
  ) {
    throw new ErrorMonitoreo(
      "RESPUESTA_RPC_INVALIDA",
      "No se recibió un resultado válido del registro matricial.",
    );
  }

  // ===================================================
  // 2.6. VALIDAR RECURSO REGISTRADO
  // ===================================================

  const recurso = resultado.recurso;

  if (
    !esUUIDMonitoreo(recurso.id) ||
    recurso.curso_semestre_id !== datos.p_curso_semestre_id ||
    recurso.sesion_id !== datos.p_sesion_id ||
    recurso.tipo_recurso_id !== datos.p_tipo_recurso_id ||
    recurso.estado_recurso_id !== datos.p_estado_recurso_id ||
    recurso.nombre !== null ||
    recurso.enlace !== null ||
    recurso.disenador_id !== null ||
    recurso.tipo_personal !== null ||
    recurso.fuera_horario !== null ||
    recurso.fecha_implementacion !== null ||
    recurso.activo !== true ||
    !esVersionMonitoreo(recurso.created_at) ||
    !esVersionMonitoreo(recurso.updated_at)
  ) {
    throw new ErrorMonitoreo(
      "RESPUESTA_RPC_INVALIDA",
      "El recurso registrado no coincide con los datos solicitados.",
    );
  }

  // ===================================================
  // 2.7. DEVOLVER RESPUESTA VALIDADA
  // ===================================================

  return {
    recurso: recurso as unknown as MonitoreoRecurso,

    sesion_updated_at: resultado.sesion_updated_at,
  };
}
