// =====================================================
// SIMRA - MONITOREO ACADEMICO
// ETAPA 32.2 - CREACION MASIVA
// MIGRACION 055
// =====================================================

import type { ResultadoEstructuraAcademicaMasiva } from "../types/monitoreo.ts";

import {
  esObjetoMonitoreo,
  validarCreacionEstructuraAcademicaMasiva,
} from "../utils/monitoreo.ts";

import {
  ErrorMonitoreo,
  verificarEntornoMonitoreo,
  obtenerClienteMonitoreo,
  obtenerDatosValidadosMonitoreo,
  procesarErrorBDMonitoreo,
} from "./monitoreo-base.server.ts";

// =====================================================
// 1. PROTECCION TEMPORAL DE LA FUNCIONALIDAD
// =====================================================

function verificarEntornoEstructuraMasiva(): void {
  verificarEntornoMonitoreo();

  if (import.meta.env.MODE !== "test") {
    throw new ErrorMonitoreo(
      "ACCESO_NO_DISPONIBLE",
      "La creación masiva solo está disponible en SIMRA-TEST.",
    );
  }
}

// =====================================================
// 2. PROCESAR ERRORES DE LA MIGRACION 055
// =====================================================

function procesarErrorEstructuraMasiva(error: {
  code?: string;
  message?: string;
}): never {
  switch (error.message) {
    case "CURSO_MONITOREO_INVALIDO":
      throw new ErrorMonitoreo(
        "DATOS_INVALIDOS",
        "Seleccione un curso válido.",
      );

    case "CURSO_MONITOREO_NO_EXISTE":
      throw new ErrorMonitoreo(
        "REGISTRO_NO_ENCONTRADO",
        "El monitoreo del curso ya no existe.",
      );

    case "ESTRUCTURA_MASIVA_INVALIDA":
      throw new ErrorMonitoreo(
        "DATOS_INVALIDOS",
        "La estructura académica enviada no es válida.",
      );

    case "NUMERACION_ESTRUCTURA_INVALIDA":
      throw new ErrorMonitoreo(
        "DATOS_INVALIDOS",
        "La numeración de unidades o sesiones no es válida.",
      );

    case "LIMITE_UNIDADES_SUPERADO":
      throw new ErrorMonitoreo(
        "DATOS_INVALIDOS",
        "Se ha superado el límite de unidades por operación.",
      );

    case "CANTIDAD_SESIONES_INVALIDA":
      throw new ErrorMonitoreo(
        "DATOS_INVALIDOS",
        "La cantidad de sesiones no es válida.",
      );

    case "LIMITE_SESIONES_SUPERADO":
      throw new ErrorMonitoreo(
        "DATOS_INVALIDOS",
        "Se ha superado el límite de sesiones por operación.",
      );

    case "LIMITE_NUMERACION_SUPERADO":
      throw new ErrorMonitoreo(
        "DATOS_INVALIDOS",
        "Se ha superado el límite de numeración.",
      );

    case "ESTRUCTURA_ACADEMICA_MODIFICADA":
      throw new ErrorMonitoreo(
        "CONFLICTO_CONCURRENCIA",
        "La estructura académica fue modificada. Actualice la información antes de continuar.",
      );

    default:
      procesarErrorBDMonitoreo(error);
  }
}

// =====================================================
// 3. CREAR ESTRUCTURA ACADEMICA MASIVA
// =====================================================

export async function crearEstructuraAcademicaMasiva(
  entrada: unknown,
): Promise<ResultadoEstructuraAcademicaMasiva> {
  verificarEntornoEstructuraMasiva();

  // ===================================================
  // 3.1. VALIDAR SOLICITUD
  // ===================================================

  const datos = obtenerDatosValidadosMonitoreo(
    validarCreacionEstructuraAcademicaMasiva(entrada),
  );

  // ===================================================
  // 3.2. CALCULAR RESULTADO ESPERADO
  // ===================================================

  const totalUnidades = datos.p_cantidades_sesiones.length;

  const totalSesiones = datos.p_cantidades_sesiones.reduce(
    (total, cantidad) => total + cantidad,
    0,
  );

  const esperado: ResultadoEstructuraAcademicaMasiva = {
    monitoreo_curso_id: datos.p_monitoreo_curso_id,

    unidades_creadas: totalUnidades,

    sesiones_creadas: totalSesiones,

    ultima_unidad: datos.p_ultima_unidad_esperada + totalUnidades,

    ultima_sesion: datos.p_ultima_sesion_esperada + totalSesiones,
  };

  // ===================================================
  // 3.3. OBTENER CLIENTE SUPABASE
  // ===================================================

  const supabase = await obtenerClienteMonitoreo();

  // ===================================================
  // 3.4. EJECUTAR OPERACION TRANSACCIONAL
  // ===================================================

  const { data, error } = await supabase.rpc(
    "crear_estructura_academica_masiva",
    {
      p_monitoreo_curso_id: datos.p_monitoreo_curso_id,

      p_cantidades_sesiones: datos.p_cantidades_sesiones,

      p_ultima_unidad_esperada: datos.p_ultima_unidad_esperada,

      p_ultima_sesion_esperada: datos.p_ultima_sesion_esperada,
    },
  );

  if (error) {
    procesarErrorEstructuraMasiva(error);
  }

  // ===================================================
  // 3.5. VALIDAR RESPUESTA DE LA BASE DE DATOS
  // ===================================================

  const resultado: unknown = data;

  if (
    !esObjetoMonitoreo(resultado) ||
    resultado.monitoreo_curso_id !== esperado.monitoreo_curso_id ||
    resultado.unidades_creadas !== esperado.unidades_creadas ||
    resultado.sesiones_creadas !== esperado.sesiones_creadas ||
    resultado.ultima_unidad !== esperado.ultima_unidad ||
    resultado.ultima_sesion !== esperado.ultima_sesion
  ) {
    throw new ErrorMonitoreo(
      "RESPUESTA_RPC_INVALIDA",
      "No se recibió un resultado válido de la creación masiva.",
    );
  }

  // ===================================================
  // 3.6. DEVOLVER RESULTADO VALIDADO
  // ===================================================

  return esperado;
}
