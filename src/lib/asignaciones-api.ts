import type { Asignacion, EstadoInformacion } from "../types/asignacion";

// Operaciones disponibles.

type OperacionAsignacion =
  | {
      accion: "agregar";
      curso_semestre_id: string;
      docente_id: string;
      contrato_id: string;
      responsabilidad_id: string;
    }
  | {
      accion: "actualizar";
      id: string;
      estado_informacion: EstadoInformacion;
    }
  | {
      accion: "eliminar";
      id: string;
    };

// Respuesta de la API.

interface RespuestaAsignacion {
  ok: boolean;
  mensaje: string;
  asignacion?: Asignacion;
}

// Ejecutar una operación de asignaciones.

export async function ejecutarOperacionAsignacion(
  operacion: OperacionAsignacion,
): Promise<RespuestaAsignacion> {
  const respuesta = await fetch("/api/asignaciones", {
    method: "POST",

    headers: {
      "Content-Type": "application/json",
    },

    credentials: "same-origin",

    body: JSON.stringify(operacion),
  });

  let resultado: RespuestaAsignacion;

  try {
    resultado = await respuesta.json();
  } catch {
    throw new Error("No se pudo interpretar la respuesta del servidor.");
  }

  if (!respuesta.ok || !resultado.ok) {
    throw new Error(resultado.mensaje || "No se pudo completar la operación.");
  }

  return resultado;
}
