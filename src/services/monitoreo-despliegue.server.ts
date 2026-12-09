// =====================================================
// SIMRA - MONITOREO ACADEMICO
// ETAPA 31.3.4.7 - SERVICIO DE DESPLIEGUE TI
// MIGRACION 051
// =====================================================

import type {
  MonitoreoDespliegue,
  MonitoreoAvanceSesion,
  MonitoreoSesion,
  MonitoreoRecurso,
  ResultadoImplementacionMonitoreo,
} from "../types/monitoreo.ts";

import type { ResponsableTI } from "../types/monitoreo-catalogos.ts";

import {
  ErrorMonitoreo,
  verificarEntornoMonitoreo,
  obtenerClienteMonitoreo,
  validarIdMonitoreo,
  procesarErrorBDMonitoreo,
  consultarRegistrosMonitoreo,
  obtenerRegistroMonitoreo,
  crearRegistroMonitoreo,
  ejecutarImplementacionMonitoreo,
  obtenerDatosValidadosMonitoreo,
} from "./monitoreo-base.server.ts";

import {
  validarCreacionMonitoreo,
  validarImplementacionMonitoreo,
} from "../utils/monitoreo.ts";

import { listarResponsablesTI } from "./monitoreo-catalogos.server.ts";

import { obtenerMonitoreoSesion } from "./monitoreo.server.ts";

import { listarRecursosPorSesion } from "./monitoreo-recursos.server.ts";

// =====================================================
// 1. CONFIGURACION
// =====================================================

const COLUMNAS_AVANCE = `
  sesion_id,
  monitoreo_curso_id,
  tipo_sesion,
  activo,
  updated_at,
  responsable_ti_id,
  recursos_activos,
  recursos_aprobados,
  recursos_implementados,
  estado_despliegue
`;

// =====================================================
// 2. TIPOS DEL SERVICIO
// =====================================================

export interface FiltrosMonitoreoDespliegues {
  sesion_id?: string;
  responsable_ti_id?: string;
}

export interface MonitoreoDespliegueDetalle {
  sesion: MonitoreoSesion;

  despliegue: MonitoreoDespliegue | null;

  responsable_ti: ResponsableTI | null;

  recursos: MonitoreoRecurso[];

  avance: MonitoreoAvanceSesion;
}

export interface DisponibilidadDespliegue {
  sesion_id: string;

  puede_asignar_ti: boolean;

  puede_implementar_individual: boolean;

  puede_implementar_sesion: boolean;

  recursos_activos: number;

  recursos_aprobados: number;

  recursos_implementados: number;

  recursos_pendientes: number;

  tiene_ti: boolean;

  motivo: string | null;

  updated_at: string;
}

// =====================================================
// 3. LISTAR RESPONSABLES TI
// =====================================================

export async function listarResponsablesTIDespliegue(
  soloActivos = true,
): Promise<ResponsableTI[]> {
  verificarEntornoMonitoreo();

  return listarResponsablesTI(soloActivos ? { activo: true } : {});
}

// =====================================================
// 4. OBTENER RESPONSABLE TI
// =====================================================

export async function obtenerResponsableTIDespliegue(
  responsableTiId: string,
): Promise<ResponsableTI> {
  verificarEntornoMonitoreo();

  const id = validarIdMonitoreo(responsableTiId);

  const supabase = await obtenerClienteMonitoreo();

  const { data, error } = await supabase
    .from("responsables_ti")
    .select(
      `
      id,
      nombres,
      apellidos,
      activo,
      created_at,
      updated_at
    `,
    )
    .eq("id", id)
    .maybeSingle();

  if (error) {
    procesarErrorBDMonitoreo(error);
  }

  if (!data) {
    throw new ErrorMonitoreo(
      "REGISTRO_NO_ENCONTRADO",
      "El responsable TI solicitado no existe.",
    );
  }

  return data as unknown as ResponsableTI;
}

// =====================================================
// 5. LISTAR DESPLIEGUES
// =====================================================

export async function listarMonitoreoDespliegues(
  filtros: FiltrosMonitoreoDespliegues = {},
): Promise<MonitoreoDespliegue[]> {
  verificarEntornoMonitoreo();

  return consultarRegistrosMonitoreo("monitoreo_despliegues", filtros);
}

// =====================================================
// 6. OBTENER DESPLIEGUE POR ID
// =====================================================

export async function obtenerMonitoreoDespliegue(
  id: string,
): Promise<MonitoreoDespliegue> {
  const registro = await obtenerRegistroMonitoreo("monitoreo_despliegues", id);

  if (!registro) {
    throw new ErrorMonitoreo(
      "REGISTRO_NO_ENCONTRADO",
      "El despliegue solicitado no existe.",
    );
  }

  return registro;
}

// =====================================================
// 7. OBTENER DESPLIEGUE POR SESION
// =====================================================

export async function obtenerDesplieguePorSesion(
  sesionId: string,
): Promise<MonitoreoDespliegue | null> {
  verificarEntornoMonitoreo();

  const id = validarIdMonitoreo(sesionId);

  const registros = await listarMonitoreoDespliegues({
    sesion_id: id,
  });

  return registros[0] ?? null;
}

// =====================================================
// 8. LISTAR DESPLIEGUES POR RESPONSABLE TI
// =====================================================

export async function listarDesplieguesPorResponsableTI(
  responsableTiId: string,
): Promise<MonitoreoDespliegue[]> {
  verificarEntornoMonitoreo();

  const id = validarIdMonitoreo(responsableTiId);

  return listarMonitoreoDespliegues({
    responsable_ti_id: id,
  });
}

// =====================================================
// 9. OBTENER AVANCE DE UNA SESION
// =====================================================

export async function obtenerAvanceDespliegueSesion(
  sesionId: string,
): Promise<MonitoreoAvanceSesion> {
  verificarEntornoMonitoreo();

  const id = validarIdMonitoreo(sesionId);

  const supabase = await obtenerClienteMonitoreo();

  const { data, error } = await supabase
    .from("v_monitoreo_avance_sesiones")
    .select(COLUMNAS_AVANCE)
    .eq("sesion_id", id)
    .maybeSingle();

  if (error) {
    procesarErrorBDMonitoreo(error);
  }

  if (!data) {
    throw new ErrorMonitoreo(
      "REGISTRO_NO_ENCONTRADO",
      "La sesión académica no existe.",
    );
  }

  return data as unknown as MonitoreoAvanceSesion;
}

// =====================================================
// 10. ASIGNAR RESPONSABLE TI
// =====================================================

export async function asignarResponsableTI(
  sesionId: string,
  responsableTiId: string,
): Promise<MonitoreoDespliegue> {
  verificarEntornoMonitoreo();

  const datos = obtenerDatosValidadosMonitoreo(
    validarCreacionMonitoreo("monitoreo_despliegues", {
      sesion_id: sesionId,

      responsable_ti_id: responsableTiId,
    }),
  );

  // PostgreSQL valida dentro de la transaccion:
  //
  // 1. Sesion activa.
  // 2. Sesion de tipo recursos.
  // 3. Responsable TI activo.
  // 4. Al menos un recurso aprobado.
  // 5. Un unico TI por sesion.

  return crearRegistroMonitoreo("monitoreo_despliegues", datos);
}

// =====================================================
// 11. IMPLEMENTAR RECURSO INDIVIDUAL
// =====================================================

export async function implementarRecursoIndividual(
  sesionId: string,
  recursoId: string,
  updatedAtEsperado: string,
): Promise<ResultadoImplementacionMonitoreo> {
  verificarEntornoMonitoreo();

  // Impedir que un identificador nulo o invalido
  // convierta la operacion individual en masiva.

  const idRecurso = validarIdMonitoreo(recursoId);

  const datos = obtenerDatosValidadosMonitoreo(
    validarImplementacionMonitoreo({
      p_sesion_id: sesionId,

      p_recurso_id: idRecurso,

      p_updated_at_esperado: updatedAtEsperado,
    }),
  );

  return ejecutarImplementacionMonitoreo(datos);
}

// =====================================================
// 12. IMPLEMENTAR SESION COMPLETA
// =====================================================

export async function implementarSesionCompleta(
  sesionId: string,
  updatedAtEsperado: string,
): Promise<ResultadoImplementacionMonitoreo> {
  verificarEntornoMonitoreo();

  const datos = obtenerDatosValidadosMonitoreo(
    validarImplementacionMonitoreo({
      p_sesion_id: sesionId,

      p_recurso_id: null,

      p_updated_at_esperado: updatedAtEsperado,
    }),
  );

  return ejecutarImplementacionMonitoreo(datos);
}

// =====================================================
// 13. CALCULAR DISPONIBILIDAD DEL DESPLIEGUE
// =====================================================

export function calcularDisponibilidadDespliegue(
  avance: MonitoreoAvanceSesion,
): DisponibilidadDespliegue {
  const activos = avance.recursos_activos;

  const aprobados = avance.recursos_aprobados;

  const implementados = avance.recursos_implementados;

  const pendientes = Math.max(0, activos - aprobados - implementados);

  const tieneTI = avance.responsable_ti_id !== null;

  const sesionValida = avance.activo && avance.tipo_sesion === "recursos";

  const puedeAsignarTI = sesionValida && !tieneTI && aprobados > 0;

  const puedeImplementarIndividual = sesionValida && tieneTI && aprobados > 0;

  const puedeImplementarSesion =
    sesionValida && tieneTI && activos > 0 && aprobados > 0 && pendientes === 0;

  let motivo: string | null = null;

  if (!avance.activo) {
    motivo = "SESION_INACTIVA";
  } else if (avance.tipo_sesion === "evaluacion") {
    motivo = "SESION_EVALUACION";
  } else if (activos === 0) {
    motivo = "SESION_SIN_RECURSOS";
  } else if (implementados === activos) {
    motivo = "SESION_FINALIZADA";
  } else if (!tieneTI && aprobados === 0) {
    motivo = "SIN_RECURSOS_APROBADOS";
  } else if (!tieneTI) {
    motivo = "TI_PENDIENTE_DE_ASIGNACION";
  } else if (pendientes > 0) {
    motivo = "RECURSOS_PENDIENTES_DE_APROBACION";
  }

  return {
    sesion_id: avance.sesion_id,

    puede_asignar_ti: puedeAsignarTI,

    puede_implementar_individual: puedeImplementarIndividual,

    puede_implementar_sesion: puedeImplementarSesion,

    recursos_activos: activos,

    recursos_aprobados: aprobados,

    recursos_implementados: implementados,

    recursos_pendientes: pendientes,

    tiene_ti: tieneTI,

    motivo,

    updated_at: avance.updated_at,
  };
}

// =====================================================
// 14. CONSULTAR DISPONIBILIDAD DEL DESPLIEGUE
// =====================================================

export async function obtenerDisponibilidadDespliegue(
  sesionId: string,
): Promise<DisponibilidadDespliegue> {
  verificarEntornoMonitoreo();

  const avance = await obtenerAvanceDespliegueSesion(sesionId);

  return calcularDisponibilidadDespliegue(avance);
}

// =====================================================
// 15. OBTENER DETALLE DEL DESPLIEGUE
// =====================================================

export async function obtenerDetalleDespliegueSesion(
  sesionId: string,
): Promise<MonitoreoDespliegueDetalle> {
  verificarEntornoMonitoreo();

  const id = validarIdMonitoreo(sesionId);

  const [sesion, despliegue, recursos, avance] = await Promise.all([
    obtenerMonitoreoSesion(id),

    obtenerDesplieguePorSesion(id),

    listarRecursosPorSesion(id),

    obtenerAvanceDespliegueSesion(id),
  ]);

  const responsableTI = despliegue
    ? await obtenerResponsableTIDespliegue(despliegue.responsable_ti_id)
    : null;

  return {
    sesion,

    despliegue,

    responsable_ti: responsableTI,

    recursos,

    avance,
  };
}
