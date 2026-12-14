// =====================================================
// SIMRA - MONITOREO MATRICIAL
// SERVICIO DE GUARDADO DIRECTO
// ETAPA 31.4.11.6
// =====================================================

import type {
  ActualizarMonitoreoCurso,
  MonitoreoCurso,
  MonitoreoRecurso,
  MonitoreoDespliegue,
  ActualizarMonitoreoLMS,
  MonitoreoLMS,
} from "../types/monitoreo.ts";

import type { CambioCeldaMatricial } from "./monitoreo-matricial-controles.ts";
import type { ResultadoConsultaMatricial } from "../types/monitoreo-matricial.ts";
import type { CatalogosLMSMonitoreo } from "../types/monitoreo-catalogos.ts";

import {
  registrarMonitoreoCurso,
  guardarMonitoreoCurso,
  guardarRecursoMonitoreo,
  asignarDisenadorMonitoreo,
  retirarDisenadorMonitoreo,
  guardarCondicionLaboralMonitoreo,
  consultarDisponibilidadDespliegue,
  asignarResponsableTIMonitoreo,
  cambiarEstadoProduccionMonitoreo,
  implementarRecursoMonitoreo,
  registrarMonitoreoLMS,
  guardarMonitoreoLMS,
  ErrorClienteMonitoreo,
} from "./monitoreo-api.ts";

// =====================================================
// 1. CAMPOS AUTORIZADOS
// =====================================================

export type CampoCursoMatricial = "empresa_id" | "estado_mdi_id" | "di_id";

// =====================================================
// 2. CONTRATO DE RESPUESTA
// =====================================================

export interface ResultadoGuardadoCursoMatricial {
  entidad: "curso";

  campo: CampoCursoMatricial;

  registro: MonitoreoCurso;

  mensaje: string;

  creado: boolean;
}

// =====================================================
// 3. VALIDAR CAMPO AUTORIZADO
// =====================================================

export function esCampoCursoMatricial(
  campo: string,
): campo is CampoCursoMatricial {
  return (
    campo === "empresa_id" || campo === "estado_mdi_id" || campo === "di_id"
  );
}

// =====================================================
// 4. VALIDAR IDENTIFICADOR UUID
// =====================================================

function esUUIDMatricial(valor: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    valor,
  );
}

// =====================================================
// 5. CONSTRUIR DATOS DE ACTUALIZACION
// =====================================================

function construirDatosCursoMatricial(
  campo: CampoCursoMatricial,

  valor: string | null,
): ActualizarMonitoreoCurso {
  if (valor !== null && !esUUIDMatricial(valor)) {
    throw new Error("El identificador seleccionado no es válido.");
  }

  switch (campo) {
    case "empresa_id":
      return {
        empresa_id: valor,
      };

    case "estado_mdi_id":
      if (valor === null) {
        throw new Error("Seleccione un estado MDI.");
      }

      return {
        estado_mdi_id: valor,
      };

    case "di_id":
      return {
        di_id: valor,
      };
  }
}

// =====================================================
// 6. GUARDAR DATOS GENERALES DEL CURSO
// =====================================================

export async function guardarCursoMatricial(
  cambio: CambioCeldaMatricial,
): Promise<ResultadoGuardadoCursoMatricial> {
  // ===============================================
  // 6.1. VALIDAR ENTIDAD Y CAMPO
  // ===============================================

  if (cambio.entidad !== "curso") {
    throw new Error("La operación no corresponde al monitoreo de cursos.");
  }

  if (!esCampoCursoMatricial(cambio.campo)) {
    throw new Error("El campo seleccionado no está autorizado.");
  }

  if (!esUUIDMatricial(cambio.curso_semestre_id)) {
    throw new Error("El identificador del curso no es válido.");
  }

  const campo = cambio.campo;

  const datos = construirDatosCursoMatricial(
    campo,

    cambio.valor_nuevo,
  );

  // ===============================================
  // 6.2. CREAR MONITOREO DEL CURSO
  // ===============================================

  if (!cambio.registro_id) {
    if (cambio.updated_at) {
      throw new Error("La identidad del registro es inconsistente.");
    }

    const respuesta = await registrarMonitoreoCurso({
      curso_semestre_id: cambio.curso_semestre_id,

      ...datos,
    });

    return {
      entidad: "curso",

      campo,

      registro: respuesta.datos,

      mensaje: respuesta.mensaje,

      creado: true,
    };
  }

  // ===============================================
  // 6.3. VALIDAR IDENTIDAD Y VERSION
  // ===============================================

  if (!esUUIDMatricial(cambio.registro_id)) {
    throw new Error("El identificador del monitoreo no es válido.");
  }

  if (!cambio.updated_at) {
    throw new Error(
      "No se dispone de la versión del registro. " +
        "Actualice la consulta antes de continuar.",
    );
  }

  // ===============================================
  // 6.4. ACTUALIZAR MONITOREO EXISTENTE
  // ===============================================

  const respuesta = await guardarMonitoreoCurso(
    {
      id: cambio.registro_id,

      updated_at: cambio.updated_at,
    },

    datos,
  );

  return {
    entidad: "curso",

    campo,

    registro: respuesta.datos,

    mensaje: respuesta.mensaje,

    creado: false,
  };
}

// =====================================================
// 6.5. CONTRATOS DE RECUPERACION DE ERRORES
// =====================================================

export type TipoErrorGuardadoMatricial =
  | "validacion"
  | "concurrencia"
  | "integridad"
  | "conexion"
  | "acceso"
  | "actualizacion"
  | "desconocido";

export interface ContextoErrorGuardadoMatricial {
  escritura_iniciada: boolean;

  escritura_confirmada: boolean;
}

export interface ClasificacionErrorGuardadoMatricial {
  tipo: TipoErrorGuardadoMatricial;

  mensaje: string;

  escritura_confirmada: boolean;

  requiere_consulta: boolean;

  bloquear_edicion: boolean;

  conservar_observacion: boolean;
}

// =====================================================
// 7. OBTENER MENSAJE DE ERROR
// =====================================================

export function obtenerErrorGuardadoMatricial(error: unknown): string {
  if (error instanceof ErrorClienteMonitoreo) {
    if (error.esConflictoConcurrencia) {
      return (
        "El registro fue modificado por otro usuario. " +
        "Actualice la consulta antes de continuar."
      );
    }

    if (error.esErrorConexion) {
      return (
        "No fue posible confirmar el guardado. " +
        "Consulte nuevamente la matriz para verificar " +
        "si el cambio fue registrado."
      );
    }

    if (error.esAccesoDenegado) {
      return "No dispone de autorización para realizar " + "esta operación.";
    }

    const detalles = Object.values(error.errores).filter(Boolean);

    return detalles.length > 0
      ? `${error.message} ${detalles.join(" ")}`
      : error.message;
  }

  if (error instanceof Error) {
    return error.message;
  }

  return "No fue posible completar el guardado.";
}

// =====================================================
// 7.1. CLASIFICAR ERROR DE GUARDADO MATRICIAL
// =====================================================

export function clasificarErrorGuardadoMatricial(
  error: unknown,

  contexto: ContextoErrorGuardadoMatricial,
): ClasificacionErrorGuardadoMatricial {
  const mensaje = obtenerErrorGuardadoMatricial(error);

  // ===============================================
  // 1. ESCRITURA CONFIRMADA
  // ===============================================

  if (contexto.escritura_confirmada) {
    return {
      tipo: "actualizacion",

      mensaje:
        "El cambio fue guardado, pero no fue posible " +
        "actualizar la matriz. " +
        mensaje,

      escritura_confirmada: true,

      requiere_consulta: true,

      bloquear_edicion: true,

      conservar_observacion: false,
    };
  }

  // ===============================================
  // 2. ERRORES IDENTIFICADOS POR EL CLIENTE API
  // ===============================================

  if (error instanceof ErrorClienteMonitoreo) {
    // =============================================
    // 2.1. ACCESO DENEGADO
    // =============================================

    if (error.esAccesoDenegado) {
      return {
        tipo: "acceso",

        mensaje,

        escritura_confirmada: false,

        requiere_consulta: true,

        bloquear_edicion: true,

        conservar_observacion: true,
      };
    }

    // =============================================
    // 2.2. CONFLICTO DE CONCURRENCIA
    // =============================================

    if (error.esConflictoConcurrencia) {
      return {
        tipo: "concurrencia",

        mensaje,

        escritura_confirmada: false,

        requiere_consulta: true,

        bloquear_edicion: true,

        conservar_observacion: true,
      };
    }

    // =============================================
    // 2.3. CONFLICTO DE INTEGRIDAD
    // =============================================

    if (error.esConflictoIntegridad) {
      return {
        tipo: "integridad",

        mensaje,

        escritura_confirmada: false,

        requiere_consulta: true,

        bloquear_edicion: true,

        conservar_observacion: true,
      };
    }

    // =============================================
    // 2.4. ERROR DE CONEXION
    // =============================================

    if (error.esErrorConexion) {
      return {
        tipo: "conexion",

        mensaje,

        escritura_confirmada: false,

        requiere_consulta: true,

        bloquear_edicion: true,

        conservar_observacion: true,
      };
    }

    // =============================================
    // 2.5. ERROR DE VALIDACION
    // =============================================

    if (error.esErrorValidacion) {
      return {
        tipo: "validacion",

        mensaje,

        escritura_confirmada: false,

        requiere_consulta: false,

        bloquear_edicion: false,

        conservar_observacion: true,
      };
    }
  }

  // ===============================================
  // 3. ERROR NO CLASIFICADO ANTES DE ESCRIBIR
  // ===============================================

  if (!contexto.escritura_iniciada) {
    return {
      tipo: "desconocido",

      mensaje,

      escritura_confirmada: false,

      requiere_consulta: false,

      bloquear_edicion: false,

      conservar_observacion: true,
    };
  }

  // ===============================================
  // 4. ERROR DESCONOCIDO DURANTE EL GUARDADO
  // ===============================================

  return {
    tipo: "desconocido",

    mensaje,

    escritura_confirmada: false,

    requiere_consulta: true,

    bloquear_edicion: true,

    conservar_observacion: true,
  };
}

// =====================================================
// 8. ACTUALIZAR RESULTADO MATRICIAL EN MEMORIA
// =====================================================

export function aplicarGuardadoCursoMatricial(
  resultado: ResultadoConsultaMatricial,

  guardado: ResultadoGuardadoCursoMatricial,
): ResultadoConsultaMatricial {
  const registro = guardado.registro;

  let cursoCreado = false;

  const filas = resultado.filas.map((fila) => {
    if (fila.curso_semestre_id !== registro.curso_semestre_id) {
      return fila;
    }

    if (!fila.monitoreo) {
      cursoCreado = true;
    }

    return {
      ...fila,

      monitoreo: {
        ...fila.monitoreo,

        ...registro,

        unidades: fila.monitoreo?.unidades ?? [],

        lms: fila.monitoreo?.lms ?? fila.lms ?? null,
      },
    };
  });

  return {
    ...resultado,

    filas,

    cursos_con_monitoreo:
      resultado.cursos_con_monitoreo + (cursoCreado ? 1 : 0),

    cursos_sin_monitoreo: Math.max(
      0,

      resultado.cursos_sin_monitoreo - (cursoCreado ? 1 : 0),
    ),
  };
}

// =====================================================
// 9. BLOQUEO TEMPORAL DE CONTROLES
// =====================================================

export function bloquearControlesGuardadoMatricial(
  raiz: HTMLElement,
): () => void {
  const controles = Array.from(
    raiz.querySelectorAll<HTMLSelectElement | HTMLTextAreaElement>(
      '[data-matriz-editable="true"]',
    ),
  );

  const estados = controles.map((control) => ({
    control,

    deshabilitado: control.disabled,
  }));

  for (const estado of estados) {
    estado.control.disabled = true;
  }

  raiz.dataset.guardando = "true";

  return () => {
    for (const estado of estados) {
      if (estado.control.isConnected) {
        estado.control.disabled = estado.deshabilitado;
      }
    }

    raiz.dataset.guardando = "false";
  };
}

// =====================================================
// 10. CAMPOS AUTORIZADOS DE RECURSOS
// =====================================================

export type CampoRecursoMatricial =
  "tipo_recurso_id" | "disenador_id" | "fuera_horario" | "estado_recurso_id";

export interface ResultadoGuardadoRecursoMatricial {
  entidad: "recurso";

  campo: CampoRecursoMatricial;

  registro: MonitoreoRecurso;

  mensaje: string;
}

export interface CondicionAsignacionMatricial {
  fuera_horario: boolean;
}

// =====================================================
// 11. VALIDAR CAMPO DE RECURSO
// =====================================================

export function esCampoRecursoMatricial(
  campo: string,
): campo is CampoRecursoMatricial {
  return (
    campo === "tipo_recurso_id" ||
    campo === "disenador_id" ||
    campo === "fuera_horario" ||
    campo === "estado_recurso_id"
  );
}

// =====================================================
// 12. VALIDAR IDENTIDAD DEL RECURSO
// =====================================================

function validarIdentidadRecursoMatricial(cambio: CambioCeldaMatricial): {
  id: string;
  updated_at: string;
} {
  if (cambio.entidad !== "recurso") {
    throw new Error("La operación no corresponde a un recurso.");
  }

  if (!esCampoRecursoMatricial(cambio.campo)) {
    throw new Error("El campo del recurso no está autorizado.");
  }

  if (!cambio.registro_id || !esUUIDMatricial(cambio.registro_id)) {
    throw new Error("El identificador del recurso no es válido.");
  }

  if (!esUUIDMatricial(cambio.curso_semestre_id)) {
    throw new Error("El identificador del curso no es válido.");
  }

  if (!cambio.sesion_id || !esUUIDMatricial(cambio.sesion_id)) {
    throw new Error("El identificador de la sesión no es válido.");
  }

  if (!cambio.updated_at) {
    throw new Error(
      "No se dispone de la versión del recurso. " +
        "Consulte nuevamente la matriz.",
    );
  }

  return {
    id: cambio.registro_id,

    updated_at: cambio.updated_at,
  };
}

// =====================================================
// 13. GUARDAR TIPO DE RECURSO
// =====================================================

export async function guardarTipoRecursoMatricial(
  cambio: CambioCeldaMatricial,
): Promise<ResultadoGuardadoRecursoMatricial> {
  const identidad = validarIdentidadRecursoMatricial(cambio);

  if (cambio.campo !== "tipo_recurso_id") {
    throw new Error("La operación no corresponde al tipo de recurso.");
  }

  if (!cambio.valor_nuevo || !esUUIDMatricial(cambio.valor_nuevo)) {
    throw new Error("Seleccione un tipo de recurso válido.");
  }

  const respuesta = await guardarRecursoMonitoreo(
    identidad,

    {
      tipo_recurso_id: cambio.valor_nuevo,
    },
  );

  return {
    entidad: "recurso",

    campo: "tipo_recurso_id",

    registro: respuesta.datos,

    mensaje: respuesta.mensaje,
  };
}

// =====================================================
// 14. GUARDAR ASIGNACION DE DISENADOR
// =====================================================

export async function guardarDisenadorMatricial(
  cambio: CambioCeldaMatricial,

  condicion?: CondicionAsignacionMatricial,
): Promise<ResultadoGuardadoRecursoMatricial> {
  const identidad = validarIdentidadRecursoMatricial(cambio);

  if (cambio.campo !== "disenador_id") {
    throw new Error("La operación no corresponde al diseñador.");
  }

  // ===============================================
  // 14.1. RETIRAR DISENADOR
  // ===============================================

  if (cambio.valor_nuevo === null) {
    const respuesta = await retirarDisenadorMonitoreo(identidad);

    return {
      entidad: "recurso",

      campo: "disenador_id",

      registro: respuesta.datos,

      mensaje: respuesta.mensaje,
    };
  }

  // ===============================================
  // 14.2. VALIDAR NUEVO DISENADOR
  // ===============================================

  if (!esUUIDMatricial(cambio.valor_nuevo)) {
    throw new Error("Seleccione un diseñador válido.");
  }

  if (!condicion || typeof condicion.fuera_horario !== "boolean") {
    throw new Error("Debe confirmar la condición laboral del diseñador.");
  }

  // ===============================================
  // 14.3. ASIGNAR DISENADOR
  // ===============================================

  const respuesta = await asignarDisenadorMonitoreo(
    identidad,

    cambio.valor_nuevo,

    condicion.fuera_horario,
  );

  return {
    entidad: "recurso",

    campo: "disenador_id",

    registro: respuesta.datos,

    mensaje: respuesta.mensaje,
  };
}

// =====================================================
// 15. ACTUALIZAR RECURSO EN MEMORIA
// =====================================================

export function aplicarGuardadoRecursoMatricial(
  resultado: ResultadoConsultaMatricial,

  guardado: ResultadoGuardadoRecursoMatricial,
): ResultadoConsultaMatricial {
  const registro = guardado.registro;

  let recursoEncontrado = false;

  const filas = resultado.filas.map((fila) => {
    if (!fila.monitoreo) {
      return fila;
    }

    return {
      ...fila,

      monitoreo: {
        ...fila.monitoreo,

        unidades: fila.monitoreo.unidades.map((unidad) => ({
          ...unidad,

          sesiones: unidad.sesiones.map((sesion) => ({
            ...sesion,

            recursos: sesion.recursos.map((recurso) => {
              if (recurso.id !== registro.id) {
                return recurso;
              }

              recursoEncontrado = true;

              return {
                ...recurso,

                ...registro,
              };
            }),
          })),
        })),
      },
    };
  });

  if (!recursoEncontrado) {
    throw new Error(
      "El recurso guardado no se encontró " +
        "en la consulta matricial actual.",
    );
  }

  return {
    ...resultado,

    filas,
  };
}

// =====================================================
// 16. GUARDAR CONDICION LABORAL DEL DISENADOR
// =====================================================

export async function guardarCondicionLaboralMatricial(
  cambio: CambioCeldaMatricial,
): Promise<ResultadoGuardadoRecursoMatricial> {
  const identidad = validarIdentidadRecursoMatricial(cambio);

  if (cambio.campo !== "fuera_horario") {
    throw new Error("La operación no corresponde a la condición laboral.");
  }

  if (cambio.valor_nuevo !== "true" && cambio.valor_nuevo !== "false") {
    throw new Error("Seleccione una condición laboral válida.");
  }

  const fueraHorario = cambio.valor_nuevo === "true";

  const respuesta = await guardarCondicionLaboralMonitoreo(
    identidad,

    fueraHorario,
  );

  return {
    entidad: "recurso",

    campo: "fuera_horario",

    registro: respuesta.datos,

    mensaje: respuesta.mensaje,
  };
}

// =====================================================
// 17. CONTRATO DE GUARDADO DE DESPLIEGUE
// =====================================================

export type CampoDespliegueMatricial = "responsable_ti_id";

export interface ResultadoGuardadoDespliegueMatricial {
  entidad: "despliegue";

  campo: CampoDespliegueMatricial;

  registro: MonitoreoDespliegue;

  mensaje: string;
}

// =====================================================
// 18. VALIDAR CAMPO DE DESPLIEGUE
// =====================================================

export function esCampoDespliegueMatricial(
  campo: string,
): campo is CampoDespliegueMatricial {
  return campo === "responsable_ti_id";
}

// =====================================================
// 19. GUARDAR RESPONSABLE TI
// =====================================================

export async function guardarResponsableTIMatricial(
  cambio: CambioCeldaMatricial,
): Promise<ResultadoGuardadoDespliegueMatricial> {
  // ===============================================
  // 19.1. VALIDAR ENTIDAD Y CAMPO
  // ===============================================

  if (
    cambio.entidad !== "despliegue" ||
    !esCampoDespliegueMatricial(cambio.campo)
  ) {
    throw new Error("La operación no corresponde al despliegue.");
  }

  // ===============================================
  // 19.2. VALIDAR IDENTIFICADORES
  // ===============================================

  if (!esUUIDMatricial(cambio.curso_semestre_id)) {
    throw new Error("El identificador del curso no es válido.");
  }

  if (!cambio.sesion_id || !esUUIDMatricial(cambio.sesion_id)) {
    throw new Error("El identificador de la sesión no es válido.");
  }

  // ===============================================
  // 19.3. PROTEGER ASIGNACIONES EXISTENTES
  // ===============================================

  if (cambio.registro_id || cambio.valor_anterior) {
    throw new Error(
      "La reasignación de responsables TI " + "todavía no está habilitada.",
    );
  }

  // ===============================================
  // 19.4. VALIDAR RESPONSABLE SELECCIONADO
  // ===============================================

  if (!cambio.valor_nuevo || !esUUIDMatricial(cambio.valor_nuevo)) {
    throw new Error("Seleccione un responsable TI válido.");
  }

  // ===============================================
  // 19.5. CONSULTAR DISPONIBILIDAD OFICIAL
  // ===============================================

  const disponibilidad = await consultarDisponibilidadDespliegue(
    cambio.sesion_id,
  );

  if (!disponibilidad.puede_asignar_ti) {
    throw new Error(
      "La sesión no cumple las condiciones " +
        "necesarias para asignar un responsable TI.",
    );
  }

  // ===============================================
  // 19.6. EJECUTAR ASIGNACION
  // ===============================================

  const respuesta = await asignarResponsableTIMonitoreo(
    cambio.sesion_id,

    cambio.valor_nuevo,
  );

  // ===============================================
  // 19.7. DEVOLVER RESULTADO
  // ===============================================

  return {
    entidad: "despliegue",

    campo: "responsable_ti_id",

    registro: respuesta.datos,

    mensaje: respuesta.mensaje,
  };
}

// =====================================================
// 20. CONTRATOS DE GUARDADO DE ESTADOS
// =====================================================

export interface EstadoSeleccionadoMatricial {
  id: string;

  codigo: string;

  activo: boolean;
}

export interface ResultadoGuardadoEstadoMatricial {
  entidad: "recurso";

  campo: "estado_recurso_id";

  operacion: "produccion" | "implementacion";

  mensaje: string;
}

// =====================================================
// 21. VALIDAR ESTADO SELECCIONADO
// =====================================================

function validarEstadoSeleccionadoMatricial(
  cambio: CambioCeldaMatricial,

  estado: EstadoSeleccionadoMatricial,
): void {
  if (cambio.campo !== "estado_recurso_id") {
    throw new Error("La operación no corresponde al estado del recurso.");
  }

  if (!cambio.valor_nuevo || !esUUIDMatricial(cambio.valor_nuevo)) {
    throw new Error("Seleccione un estado válido.");
  }

  if (estado.id !== cambio.valor_nuevo) {
    throw new Error("El estado seleccionado no coincide con el catálogo.");
  }

  if (!estado.activo) {
    throw new Error("El estado seleccionado está inactivo.");
  }

  if (cambio.valor_anterior === cambio.valor_nuevo) {
    throw new Error("No existen cambios en el estado del recurso.");
  }
}

// =====================================================
// 22. GUARDAR ESTADO DE PRODUCCION
// =====================================================

export async function guardarEstadoProduccionMatricial(
  cambio: CambioCeldaMatricial,

  estado: EstadoSeleccionadoMatricial,
): Promise<ResultadoGuardadoEstadoMatricial> {
  const identidad = validarIdentidadRecursoMatricial(cambio);

  validarEstadoSeleccionadoMatricial(
    cambio,

    estado,
  );

  // La implementacion utiliza una operacion diferente.

  if (estado.codigo === "implementado") {
    throw new Error(
      "El estado Implementado requiere " +
        "la operación específica de implementación.",
    );
  }

  const respuesta = await cambiarEstadoProduccionMonitoreo(
    identidad,

    estado.id,
  );

  return {
    entidad: "recurso",

    campo: "estado_recurso_id",

    operacion: "produccion",

    mensaje: respuesta.mensaje,
  };
}

// =====================================================
// 23. CONTEXTO DE IMPLEMENTACION INDIVIDUAL
// =====================================================

export interface ContextoImplementacionMatricial {
  sesion_id: string;

  sesion_updated_at: string;

  estado_actual_codigo: string;

  responsable_ti_id: string | null;
}

// =====================================================
// 24. IMPLEMENTAR RECURSO DESDE LA MATRIZ
// =====================================================

export async function implementarRecursoMatricial(
  cambio: CambioCeldaMatricial,

  estado: EstadoSeleccionadoMatricial,

  contexto: ContextoImplementacionMatricial,
): Promise<ResultadoGuardadoEstadoMatricial> {
  // ===============================================
  // 24.1. VALIDAR IDENTIDAD DEL RECURSO
  // ===============================================

  const identidadRecurso = validarIdentidadRecursoMatricial(cambio);

  validarEstadoSeleccionadoMatricial(
    cambio,

    estado,
  );

  // ===============================================
  // 24.2. VALIDAR ESTADO DE DESTINO
  // ===============================================

  if (estado.codigo !== "implementado") {
    throw new Error(
      "El estado seleccionado no corresponde " + "a una implementación.",
    );
  }

  // ===============================================
  // 24.3. VALIDAR ESTADO ACTUAL
  // ===============================================

  if (contexto.estado_actual_codigo !== "aprobado") {
    throw new Error("Solo se pueden implementar recursos aprobados.");
  }

  // ===============================================
  // 24.4. VALIDAR IDENTIDAD DE LA SESION
  // ===============================================

  if (
    !esUUIDMatricial(contexto.sesion_id) ||
    contexto.sesion_id !== cambio.sesion_id
  ) {
    throw new Error("La sesión no corresponde al recurso seleccionado.");
  }

  if (!contexto.sesion_updated_at) {
    throw new Error(
      "No se dispone de la versión de la sesión. " +
        "Consulte nuevamente la matriz.",
    );
  }

  // ===============================================
  // 24.5. VALIDAR RESPONSABLE TI
  // ===============================================

  if (
    !contexto.responsable_ti_id ||
    !esUUIDMatricial(contexto.responsable_ti_id)
  ) {
    throw new Error("La sesión no tiene un responsable TI asignado.");
  }

  // ===============================================
  // 24.6. CONSULTAR DISPONIBILIDAD OFICIAL
  // ===============================================

  const disponibilidad = await consultarDisponibilidadDespliegue(
    contexto.sesion_id,
  );

  if (!disponibilidad.puede_implementar_individual) {
    throw new Error(
      "La sesión no cumple las condiciones " +
        "necesarias para implementar el recurso.",
    );
  }

  // ===============================================
  // 24.7. EJECUTAR IMPLEMENTACION
  // ===============================================

  const respuesta = await implementarRecursoMonitoreo(
    {
      id: contexto.sesion_id,

      updated_at: contexto.sesion_updated_at,
    },

    identidadRecurso.id,
  );

  // ===============================================
  // 24.8. DEVOLVER RESULTADO
  // ===============================================

  return {
    entidad: "recurso",

    campo: "estado_recurso_id",

    operacion: "implementacion",

    mensaje: respuesta.mensaje,
  };
}

// =====================================================
// 25. CAMPOS AUTORIZADOS DE INFORMACION LMS
// =====================================================

export type CampoLMSMatricial =
  | "programa_curricular"
  | "planificacion_base"
  | "ciclo_lms"
  | "observacion_despliegue"
  | "observacion_lms";

// =====================================================
// 26. CONTRATO DE RESULTADO LMS
// =====================================================

export interface ResultadoGuardadoLMSMatricial {
  entidad: "lms";

  campo: CampoLMSMatricial;

  registro: MonitoreoLMS;

  mensaje: string;

  creado: boolean;
}

// =====================================================
// 27. VALIDAR CAMPO AUTORIZADO LMS
// =====================================================

export function esCampoLMSMatricial(campo: string): campo is CampoLMSMatricial {
  return (
    campo === "programa_curricular" ||
    campo === "planificacion_base" ||
    campo === "ciclo_lms" ||
    campo === "observacion_despliegue" ||
    campo === "observacion_lms"
  );
}

// =====================================================
// 27.1. VALIDAR CATALOGOS OFICIALES LMS
// =====================================================

export function validarCatalogoLMSMatricial(
  cambio: CambioCeldaMatricial,

  catalogos: CatalogosLMSMonitoreo,
): void {
  // ===============================================
  // 1. VALIDAR ENTIDAD Y CAMPO
  // ===============================================

  if (cambio.entidad !== "lms" || !esCampoLMSMatricial(cambio.campo)) {
    throw new Error("La operación no corresponde a información LMS.");
  }

  const valor = cambio.valor_nuevo?.trim() || null;

  // ===============================================
  // 2. VALIDAR CARACTERES NO PERMITIDOS
  // ===============================================

  if (valor?.includes("\0")) {
    throw new Error("La información contiene caracteres no permitidos.");
  }

  // ===============================================
  // 3. PERMITIR VALORES NULOS
  // ===============================================

  if (valor === null) {
    return;
  }

  // ===============================================
  // 4. VALIDAR CATALOGO CORRESPONDIENTE
  // ===============================================

  switch (cambio.campo) {
    case "programa_curricular": {
      const existe = catalogos.programas_curriculares.some(
        (registro) => registro.activo && registro.nombre === valor,
      );

      if (!existe) {
        throw new Error("Seleccione un programa curricular oficial activo.");
      }

      break;
    }

    case "planificacion_base": {
      const existe = catalogos.planificaciones_base.some(
        (registro) => registro.activo && registro.nombre === valor,
      );

      if (!existe) {
        throw new Error("Seleccione una planificación base oficial activa.");
      }

      break;
    }

    case "ciclo_lms": {
      const existe = catalogos.ciclos_lms.some(
        (registro) => registro.activo && registro.nombre === valor,
      );

      if (!existe) {
        throw new Error("Seleccione un ciclo LMS oficial activo.");
      }

      break;
    }

    // =============================================
    // 5. OBSERVACIONES DE TEXTO LIBRE
    // =============================================

    case "observacion_despliegue":

    case "observacion_lms":
      break;
  }
}

// =====================================================
// 28. CONSTRUIR DATOS DE ACTUALIZACION LMS
// =====================================================

function construirDatosLMSMatricial(
  campo: CampoLMSMatricial,

  valor: string | null,
): ActualizarMonitoreoLMS {
  const valorNormalizado = valor?.trim() || null;

  switch (campo) {
    case "programa_curricular":
      return {
        programa_curricular: valorNormalizado,
      };

    case "planificacion_base":
      return {
        planificacion_base: valorNormalizado,
      };

    case "ciclo_lms":
      return {
        ciclo_lms: valorNormalizado,
      };

    case "observacion_despliegue":
      return {
        observacion_despliegue: valorNormalizado,
      };

    case "observacion_lms":
      return {
        observacion_lms: valorNormalizado,
      };
  }
}

// =====================================================
// 29. GUARDAR INFORMACION LMS
// =====================================================

export async function guardarLMSMatricial(
  cambio: CambioCeldaMatricial,
): Promise<ResultadoGuardadoLMSMatricial> {
  // ===============================================
  // 29.1. VALIDAR ENTIDAD Y CAMPO
  // ===============================================

  if (cambio.entidad !== "lms" || !esCampoLMSMatricial(cambio.campo)) {
    throw new Error("La operación no corresponde a información LMS.");
  }

  // ===============================================
  // 29.2. VALIDAR IDENTIFICADOR DEL CURSO
  // ===============================================

  if (!esUUIDMatricial(cambio.curso_semestre_id)) {
    throw new Error("El identificador del curso no es válido.");
  }

  const campo = cambio.campo;

  const valorNuevo = cambio.valor_nuevo?.trim() || null;

  const valorAnterior = cambio.valor_anterior?.trim() || null;

  // ===============================================
  // 29.3. EVITAR ESCRITURAS INNECESARIAS
  // ===============================================

  if (valorNuevo === valorAnterior) {
    throw new Error("No existen modificaciones en la información LMS.");
  }

  const datos = construirDatosLMSMatricial(
    campo,

    valorNuevo,
  );

  // ===============================================
  // 29.4. CREAR REGISTRO LMS
  // ===============================================

  if (!cambio.registro_id) {
    if (cambio.updated_at) {
      throw new Error("La identidad del registro LMS es inconsistente.");
    }

    if (valorNuevo === null) {
      throw new Error("No se puede crear un registro LMS vacío.");
    }

    const respuesta = await registrarMonitoreoLMS({
      curso_semestre_id: cambio.curso_semestre_id,

      ...datos,
    });

    return {
      entidad: "lms",

      campo,

      registro: respuesta.datos,

      mensaje: respuesta.mensaje,

      creado: true,
    };
  }

  // ===============================================
  // 29.5. VALIDAR IDENTIDAD DEL REGISTRO
  // ===============================================

  if (!esUUIDMatricial(cambio.registro_id)) {
    throw new Error("El identificador del registro LMS no es válido.");
  }

  if (!cambio.updated_at) {
    throw new Error(
      "No se dispone de la versión del registro LMS. " +
        "Consulte nuevamente la matriz.",
    );
  }

  // ===============================================
  // 29.6. ACTUALIZAR REGISTRO EXISTENTE
  // ===============================================

  const respuesta = await guardarMonitoreoLMS(
    {
      id: cambio.registro_id,

      updated_at: cambio.updated_at,
    },

    datos,
  );

  // ===============================================
  // 29.7. DEVOLVER RESULTADO
  // ===============================================

  return {
    entidad: "lms",

    campo,

    registro: respuesta.datos,

    mensaje: respuesta.mensaje,

    creado: false,
  };
}

// =====================================================
// 30. ACTUALIZAR INFORMACION LMS EN MEMORIA
// =====================================================

export function aplicarGuardadoLMSMatricial(
  resultado: ResultadoConsultaMatricial,

  guardado: ResultadoGuardadoLMSMatricial,
): ResultadoConsultaMatricial {
  const registro = guardado.registro;

  let cursoEncontrado = false;

  const filas = resultado.filas.map((fila) => {
    // ===========================================
    // IDENTIFICAR CURSO ORIGINAL
    // ===========================================

    if (fila.curso_semestre_id !== registro.curso_semestre_id) {
      return fila;
    }

    cursoEncontrado = true;

    // ===========================================
    // ACTUALIZAR REGISTRO LMS COMPARTIDO
    // ===========================================

    return {
      ...fila,

      lms: registro,

      monitoreo: fila.monitoreo
        ? {
            ...fila.monitoreo,

            lms: registro,
          }
        : null,
    };
  });

  // ===============================================
  // VALIDAR RESULTADO
  // ===============================================

  if (!cursoEncontrado) {
    throw new Error(
      "El curso correspondiente al registro LMS " +
        "no se encontró en la consulta actual.",
    );
  }

  return {
    ...resultado,

    filas,
  };
}
