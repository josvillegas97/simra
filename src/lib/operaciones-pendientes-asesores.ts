import type {
  CrearServiciosAsesorMasivoInput,
  RegistrarDesembolsoAsesorInput,
  RegistrarDesembolsoAsesorAgrupadoInput,
  RespuestaAsesor,
} from "../types/asesor";

import {
  validarCrearServiciosAsesorMasivoInput,
  validarRegistrarDesembolsoAsesorInput,
  validarRegistrarDesembolsoAsesorAgrupadoInput,
} from "../utils/asesores";

import { ejecutarOperacionAsesor } from "./asesores-api";

// =============================================
// TIPOS DE OPERACIONES
// =============================================

export type OperacionPendienteAsesor =
  | {
      accion: "crear_servicios_masivo";
      datos: CrearServiciosAsesorMasivoInput;
    }
  | {
      accion: "registrar_desembolso";
      datos: RegistrarDesembolsoAsesorInput;
    }
  | {
      accion: "registrar_desembolso_agrupado";
      datos: RegistrarDesembolsoAsesorAgrupadoInput;
    };

export interface RegistroOperacionPendienteAsesor {
  version: 1;
  fecha_registro: string;
  operacion: OperacionPendienteAsesor;
}

const CLAVE_ALMACENAMIENTO = "simra:asesores:operacion-pendiente:v1";

// =============================================
// VALIDAR OPERACION
// =============================================

function validarOperacion(valor: unknown): OperacionPendienteAsesor {
  if (typeof valor !== "object" || valor === null || Array.isArray(valor)) {
    throw new Error("OPERACION_PENDIENTE_ASESOR_INVALIDA");
  }

  const registro = valor as Record<string, unknown>;

  switch (registro.accion) {
    case "crear_servicios_masivo":
      return {
        accion: registro.accion,
        datos: validarCrearServiciosAsesorMasivoInput(registro.datos),
      };

    case "registrar_desembolso":
      return {
        accion: registro.accion,
        datos: validarRegistrarDesembolsoAsesorInput(registro.datos),
      };

    case "registrar_desembolso_agrupado":
      return {
        accion: registro.accion,
        datos: validarRegistrarDesembolsoAsesorAgrupadoInput(registro.datos),
      };

    default:
      throw new Error("OPERACION_PENDIENTE_ASESOR_INVALIDA");
  }
}

// =============================================
// CONSULTAR OPERACION PENDIENTE
// =============================================

export function obtenerOperacionPendienteAsesor(): RegistroOperacionPendienteAsesor | null {
  const contenido = sessionStorage.getItem(CLAVE_ALMACENAMIENTO);

  if (contenido === null) {
    return null;
  }

  let registro: unknown;

  try {
    registro = JSON.parse(contenido);
  } catch {
    throw new Error("ALMACENAMIENTO_OPERACION_ASESOR_INVALIDO");
  }

  if (
    typeof registro !== "object" ||
    registro === null ||
    !("version" in registro) ||
    registro.version !== 1 ||
    !("fecha_registro" in registro) ||
    typeof registro.fecha_registro !== "string" ||
    !("operacion" in registro)
  ) {
    throw new Error("ALMACENAMIENTO_OPERACION_ASESOR_INVALIDO");
  }

  return {
    version: 1,
    fecha_registro: registro.fecha_registro,
    operacion: validarOperacion(registro.operacion),
  };
}

// =============================================
// VERIFICAR EXISTENCIA
// =============================================

export function existeOperacionPendienteAsesor(): boolean {
  return obtenerOperacionPendienteAsesor() !== null;
}

// =============================================
// GUARDAR OPERACION ANTES DE ENVIAR
// =============================================

export function guardarOperacionPendienteAsesor(
  operacion: OperacionPendienteAsesor,
): RegistroOperacionPendienteAsesor {
  const datos = validarOperacion(operacion);
  const anterior = obtenerOperacionPendienteAsesor();

  if (anterior) {
    const mismaOperacion =
      JSON.stringify(anterior.operacion) === JSON.stringify(datos);

    if (!mismaOperacion) {
      throw new Error("EXISTE_OPERACION_ASESOR_PENDIENTE");
    }

    return anterior;
  }

  const registro: RegistroOperacionPendienteAsesor = {
    version: 1,
    fecha_registro: new Date().toISOString(),
    operacion: datos,
  };

  sessionStorage.setItem(CLAVE_ALMACENAMIENTO, JSON.stringify(registro));

  return registro;
}

// =============================================
// LIMPIAR OPERACION CONFIRMADA
// =============================================

export function limpiarOperacionPendienteAsesor(operacionId: string): void {
  const registro = obtenerOperacionPendienteAsesor();

  if (!registro) {
    return;
  }

  if (registro.operacion.datos.operacion_id !== operacionId) {
    throw new Error("OPERACION_PENDIENTE_ASESOR_INCOMPATIBLE");
  }

  sessionStorage.removeItem(CLAVE_ALMACENAMIENTO);
}

// =============================================
// EJECUTAR OPERACION IDEMPOTENTE
// =============================================

export async function ejecutarOperacionPendienteAsesor(
  operacion: OperacionPendienteAsesor,
): Promise<RespuestaAsesor> {
  const registro = guardarOperacionPendienteAsesor(operacion);

  const pendiente = registro.operacion;

  switch (pendiente.accion) {
    case "crear_servicios_masivo":
      return ejecutarOperacionAsesor({
        accion: pendiente.accion,
        ...pendiente.datos,
      });

    case "registrar_desembolso":
      return ejecutarOperacionAsesor({
        accion: pendiente.accion,
        ...pendiente.datos,
      });

    case "registrar_desembolso_agrupado":
      return ejecutarOperacionAsesor({
        accion: pendiente.accion,
        ...pendiente.datos,
      });
  }
}

// =============================================
// REINTENTAR OPERACION ORIGINAL
// =============================================

export async function recuperarOperacionPendienteAsesor(): Promise<RespuestaAsesor | null> {
  const registro = obtenerOperacionPendienteAsesor();

  if (!registro) {
    return null;
  }

  return ejecutarOperacionPendienteAsesor(registro.operacion);
}
