// =====================================================
// SIMRA - MONITOREO ACADEMICO
// ETAPA 31.4.3 - CLIENTE COMPARTIDO API
// MIGRACION 051
// =====================================================

import type {
  UUID,
  FechaHoraMonitoreo,
  TipoSesionMonitoreo,
  RegistroMonitoreo,
  MonitoreoCurso,
  MonitoreoCursoDetalle,
  CrearMonitoreoCurso,
  ActualizarMonitoreoCurso,
  MonitoreoUnidad,
  CrearMonitoreoUnidad,
  ActualizarMonitoreoUnidad,
  CrearEstructuraAcademicaMasivaRPC,
  ResultadoEstructuraAcademicaMasiva,
  MonitoreoSesion,
  CrearMonitoreoSesion,
  ActualizarMonitoreoSesion,
  MonitoreoRecurso,
  CrearMonitoreoRecurso,
  ActualizarMonitoreoRecurso,
  CrearRecursoMatricialRPC,
  ResultadoCreacionRecursoMatricial,
  MonitoreoDespliegue,
  MonitoreoAvanceSesion,
  ResultadoImplementacionMonitoreo,
  MonitoreoLMS,
  CrearMonitoreoLMS,
  ActualizarMonitoreoLMS,
} from "../types/monitoreo.ts";

import type {
  TipoRecursoMonitoreo,
  EstadoMonitoreo,
  DisenadorRecurso,
  PersonalMonitoreo,
} from "../types/monitoreo-catalogos.ts";

import type {
  SolicitudMonitoreoMatricial,
  ResultadoConsultaMatricial,
} from "../types/monitoreo-matricial.ts";

import {
  esRutaSincronizacionMonitoreo,
  notificarCambioMonitoreo,
} from "./monitoreo-sincronizacion.ts";

// =====================================================
// 1. CONFIGURACION
// =====================================================

const BASE_API = "/api/monitoreo";

type RutaMonitoreo =
  | "cursos"
  | "unidades"
  | "sesiones"
  | "recursos"
  | "despliegues"
  | "implementar"
  | "lms"
  | "matricial"
  | "estructura-masiva";

type RutaConsulta = Exclude<RutaMonitoreo, "implementar" | "estructura-masiva">;

type ValorParametro = string | boolean | number | null | undefined;

type ParametrosConsulta = Record<string, ValorParametro>;

type IdentidadRegistro = Pick<RegistroMonitoreo, "id" | "updated_at">;

// =====================================================
// 2. RESPUESTAS API
// =====================================================

export interface RespuestaExitoMonitoreo<T> {
  ok: true;
  mensaje: string;
  datos: T;
}

export interface RespuestaErrorMonitoreo {
  ok: false;
  codigo: string;
  mensaje: string;
  errores: Record<string, string>;
}

// =====================================================
// 3. ERROR DEL CLIENTE
// =====================================================

export class ErrorClienteMonitoreo extends Error {
  readonly estadoHTTP: number;
  readonly codigo: string;
  readonly errores: Record<string, string>;

  constructor(
    codigo: string,
    mensaje: string,
    estadoHTTP = 0,
    errores: Record<string, string> = {},
  ) {
    super(mensaje);

    this.name = "ErrorClienteMonitoreo";
    this.codigo = codigo;
    this.estadoHTTP = estadoHTTP;
    this.errores = errores;
  }

  get esConflictoConcurrencia(): boolean {
    return this.estadoHTTP === 409 && this.codigo === "CONFLICTO_CONCURRENCIA";
  }

  get esConflictoIntegridad(): boolean {
    return this.estadoHTTP === 409 && !this.esConflictoConcurrencia;
  }

  get esAccesoDenegado(): boolean {
    return this.estadoHTTP === 401 || this.estadoHTTP === 403;
  }

  get esErrorValidacion(): boolean {
    return this.estadoHTTP === 400;
  }

  get esErrorConexion(): boolean {
    return this.codigo === "ERROR_CONEXION";
  }
}

// =====================================================
// 4. FUNCIONES AUXILIARES
// =====================================================

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

function obtenerErrores(valor: unknown): Record<string, string> {
  const errores: Record<string, string> = Object.create(null);

  if (!esObjeto(valor)) {
    return errores;
  }

  for (const [campo, mensaje] of Object.entries(valor)) {
    if (typeof mensaje === "string") {
      errores[campo] = mensaje;
    }
  }

  return errores;
}

function construirURL(
  ruta: RutaMonitoreo,
  parametros: ParametrosConsulta = {},
): string {
  const consulta = new URLSearchParams();

  for (const [campo, valor] of Object.entries(parametros)) {
    if (valor === undefined) {
      continue;
    }

    consulta.set(campo, valor === null ? "null" : String(valor));
  }

  const texto = consulta.toString();

  return `${BASE_API}/${ruta}${texto ? `?${texto}` : ""}`;
}

// =====================================================
// 5. PROCESAR RESPUESTAS HTTP
// =====================================================

async function procesarRespuesta<T>(
  respuesta: Response,
): Promise<RespuestaExitoMonitoreo<T>> {
  let contenido: unknown;

  try {
    contenido = await respuesta.json();
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw error;
    }

    throw new ErrorClienteMonitoreo(
      "RESPUESTA_NO_JSON",
      "No fue posible interpretar la respuesta del servidor.",
      respuesta.status,
    );
  }

  if (!esObjeto(contenido)) {
    throw new ErrorClienteMonitoreo(
      "RESPUESTA_INVALIDA",
      "El servidor devolvió una respuesta no válida.",
      respuesta.status,
    );
  }

  if (!respuesta.ok || contenido.ok === false) {
    throw new ErrorClienteMonitoreo(
      typeof contenido.codigo === "string" ? contenido.codigo : "ERROR_HTTP",

      typeof contenido.mensaje === "string"
        ? contenido.mensaje
        : "No fue posible completar la operación.",

      respuesta.status,

      obtenerErrores(contenido.errores),
    );
  }

  if (
    contenido.ok !== true ||
    typeof contenido.mensaje !== "string" ||
    !Object.prototype.hasOwnProperty.call(contenido, "datos")
  ) {
    throw new ErrorClienteMonitoreo(
      "RESPUESTA_INVALIDA",
      "La respuesta del servidor está incompleta.",
      respuesta.status,
    );
  }

  return {
    ok: true,
    mensaje: contenido.mensaje,
    datos: contenido.datos as T,
  };
}

// =====================================================
// 6. TRANSPORTE HTTP
// =====================================================

async function solicitar<T>(
  url: string,
  opciones: RequestInit,
): Promise<RespuestaExitoMonitoreo<T>> {
  let respuesta: Response;

  try {
    respuesta = await fetch(url, {
      ...opciones,

      credentials: "same-origin",

      cache: "no-store",

      redirect: "error",
    });
  } catch (error) {
    // Las consultas canceladas no deben mostrarse
    // como errores de conexion.

    if (
      opciones.signal?.aborted ||
      (error instanceof Error && error.name === "AbortError")
    ) {
      throw error;
    }

    throw new ErrorClienteMonitoreo(
      "ERROR_CONEXION",
      "No fue posible comunicarse con el servidor.",
    );
  }

  return procesarRespuesta<T>(respuesta);
}

async function consultar<T>(
  ruta: RutaConsulta,
  parametros: ParametrosConsulta = {},
  signal?: AbortSignal,
): Promise<T> {
  const resultado = await solicitar<T>(construirURL(ruta, parametros), {
    method: "GET",

    headers: {
      Accept: "application/json",
    },

    ...(signal ? { signal } : {}),
  });

  return resultado.datos;
}

async function ejecutar<T>(
  ruta: RutaMonitoreo,
  operacion: object,
): Promise<RespuestaExitoMonitoreo<T>> {
  // ===============================================
  // 1. EJECUTAR OPERACION DE ESCRITURA
  // ===============================================

  const resultado = await solicitar<T>(construirURL(ruta), {
    method: "POST",

    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },

    body: JSON.stringify(operacion),
  });

  // ===============================================
  // 2. NOTIFICAR ESCRITURA CONFIRMADA
  // ===============================================

  const rutaSincronizacion = ruta === "estructura-masiva" ? "unidades" : ruta;

  if (esRutaSincronizacionMonitoreo(rutaSincronizacion)) {
    notificarCambioMonitoreo(rutaSincronizacion);
  }

  // ===============================================
  // 3. DEVOLVER RESPUESTA ORIGINAL
  // ===============================================

  return resultado;
}

// =====================================================
// 7. MONITOREO DE CURSOS
// =====================================================

export interface FiltrosCursosCliente {
  empresa_id?: UUID | null;
  di_id?: UUID | null;
  estado_mdi_id?: UUID | null;
}

export function consultarMonitoreoCursos(
  filtros: FiltrosCursosCliente = {},
  signal?: AbortSignal,
): Promise<MonitoreoCurso[]> {
  return consultar(
    "cursos",
    {
      empresa_id: filtros.empresa_id,
      di_id: filtros.di_id,
      estado_mdi_id: filtros.estado_mdi_id,
    },
    signal,
  );
}

export function consultarMonitoreoCurso(
  id: UUID,
  signal?: AbortSignal,
): Promise<MonitoreoCurso> {
  return consultar("cursos", { id }, signal);
}

export function consultarMonitoreoCursoDetalle(
  id: UUID,
  signal?: AbortSignal,
): Promise<MonitoreoCursoDetalle> {
  return consultar(
    "cursos",
    {
      id,
      detalle: true,
    },
    signal,
  );
}

export function consultarMonitoreoPorCursoSemestre(
  cursoSemestreId: UUID,
  signal?: AbortSignal,
): Promise<MonitoreoCurso | null> {
  return consultar(
    "cursos",
    {
      curso_semestre_id: cursoSemestreId,
    },
    signal,
  );
}

export function consultarDetallePorCursoSemestre(
  cursoSemestreId: UUID,
  signal?: AbortSignal,
): Promise<MonitoreoCursoDetalle | null> {
  return consultar(
    "cursos",
    {
      curso_semestre_id: cursoSemestreId,
      detalle: true,
    },
    signal,
  );
}

export function registrarMonitoreoCurso(datos: CrearMonitoreoCurso) {
  return ejecutar<MonitoreoCurso>("cursos", {
    accion: "crear",
    datos,
  });
}

export function guardarMonitoreoCurso(
  registro: IdentidadRegistro,
  datos: ActualizarMonitoreoCurso,
) {
  return ejecutar<MonitoreoCurso>("cursos", {
    accion: "actualizar",
    id: registro.id,
    updated_at: registro.updated_at,
    datos,
  });
}

// =====================================================
// 8. UNIDADES ACADEMICAS
// =====================================================

export function consultarUnidadesMonitoreo(
  monitoreoCursoId: UUID,
  activo?: boolean,
  signal?: AbortSignal,
): Promise<MonitoreoUnidad[]> {
  return consultar(
    "unidades",
    {
      monitoreo_curso_id: monitoreoCursoId,
      activo,
    },
    signal,
  );
}

export function consultarUnidadMonitoreo(
  id: UUID,
  signal?: AbortSignal,
): Promise<MonitoreoUnidad> {
  return consultar("unidades", { id }, signal);
}

export function registrarUnidadMonitoreo(datos: CrearMonitoreoUnidad) {
  return ejecutar<MonitoreoUnidad>("unidades", {
    accion: "crear",
    datos,
  });
}

export function guardarUnidadMonitoreo(
  registro: IdentidadRegistro,
  datos: ActualizarMonitoreoUnidad,
) {
  return ejecutar<MonitoreoUnidad>("unidades", {
    accion: "actualizar",
    id: registro.id,
    updated_at: registro.updated_at,
    datos,
  });
}

export function cambiarVigenciaUnidadMonitoreo(
  registro: IdentidadRegistro,
  activo: boolean,
) {
  return ejecutar<MonitoreoUnidad>("unidades", {
    accion: "cambiar_estado",
    id: registro.id,
    updated_at: registro.updated_at,
    activo,
  });
}

// =====================================================
// 9. SESIONES ACADEMICAS
// =====================================================

export interface FiltrosSesionesCliente {
  activo?: boolean;
  tipo_sesion?: TipoSesionMonitoreo;
  unidad_id?: UUID;
}

export function consultarSesionesMonitoreo(
  monitoreoCursoId: UUID,
  filtros: FiltrosSesionesCliente = {},
  signal?: AbortSignal,
): Promise<MonitoreoSesion[]> {
  return consultar(
    "sesiones",
    {
      monitoreo_curso_id: monitoreoCursoId,
      unidad_id: filtros.unidad_id,
      activo: filtros.activo,
      tipo_sesion: filtros.tipo_sesion,
    },
    signal,
  );
}

export function consultarSesionesPorUnidad(
  unidadId: UUID,
  filtros: Omit<FiltrosSesionesCliente, "unidad_id"> = {},
  signal?: AbortSignal,
): Promise<MonitoreoSesion[]> {
  return consultar(
    "sesiones",
    {
      unidad_id: unidadId,
      activo: filtros.activo,
      tipo_sesion: filtros.tipo_sesion,
    },
    signal,
  );
}

export function consultarSesionMonitoreo(
  id: UUID,
  signal?: AbortSignal,
): Promise<MonitoreoSesion> {
  return consultar("sesiones", { id }, signal);
}

export function registrarSesionMonitoreo(datos: CrearMonitoreoSesion) {
  return ejecutar<MonitoreoSesion>("sesiones", {
    accion: "crear",
    datos,
  });
}

export function guardarSesionMonitoreo(
  registro: IdentidadRegistro,
  datos: ActualizarMonitoreoSesion,
) {
  return ejecutar<MonitoreoSesion>("sesiones", {
    accion: "actualizar",
    id: registro.id,
    updated_at: registro.updated_at,
    datos,
  });
}

export function cambiarVigenciaSesionMonitoreo(
  registro: IdentidadRegistro,
  activo: boolean,
) {
  return ejecutar<MonitoreoSesion>("sesiones", {
    accion: "cambiar_estado",
    id: registro.id,
    updated_at: registro.updated_at,
    activo,
  });
}

// =====================================================
// 10. CATALOGOS DE RECURSOS
// =====================================================

export interface CatalogosRecursosCliente {
  disenadores: DisenadorRecurso[];
  tipos_recurso: TipoRecursoMonitoreo[];
  estados_recurso: EstadoMonitoreo[];
}

export function consultarCatalogosRecursos(
  activo = true,
  signal?: AbortSignal,
): Promise<CatalogosRecursosCliente> {
  return consultar(
    "recursos",
    {
      catalogos: true,
      activo,
    },
    signal,
  );
}

// =====================================================
// 11. CONSULTAS DE RECURSOS
// =====================================================

export interface FiltrosRecursosCliente {
  curso_semestre_id?: UUID;
  sesion_id?: UUID;
  disenador_id?: UUID | null;
  tipo_recurso_id?: UUID;
  estado_recurso_id?: UUID;
  activo?: boolean;
}

export interface RecursoDetalleCliente extends RegistroMonitoreo {
  curso_semestre_id: UUID;
  sesion_id: UUID;
  tipo_recurso_id: UUID;
  nombre: string;
  enlace: string | null;
  estado_recurso_id: UUID;
  fecha_implementacion: FechaHoraMonitoreo | null;
  activo: boolean;

  disenador_id: MonitoreoRecurso["disenador_id"];
  tipo_personal: MonitoreoRecurso["tipo_personal"];
  fuera_horario: MonitoreoRecurso["fuera_horario"];

  disenador: DisenadorRecurso | null;
  tipo_recurso: TipoRecursoMonitoreo | null;
  estado_recurso: EstadoMonitoreo | null;
}

function parametrosRecursos(
  filtros: FiltrosRecursosCliente,
): ParametrosConsulta {
  return {
    curso_semestre_id: filtros.curso_semestre_id,
    sesion_id: filtros.sesion_id,
    disenador_id: filtros.disenador_id,
    tipo_recurso_id: filtros.tipo_recurso_id,
    estado_recurso_id: filtros.estado_recurso_id,
    activo: filtros.activo,
  };
}

export function consultarRecursosMonitoreo(
  filtros: FiltrosRecursosCliente,
  signal?: AbortSignal,
): Promise<MonitoreoRecurso[]> {
  return consultar("recursos", parametrosRecursos(filtros), signal);
}

export function consultarRecursosMonitoreoDetalle(
  filtros: FiltrosRecursosCliente,
  signal?: AbortSignal,
): Promise<RecursoDetalleCliente[]> {
  return consultar(
    "recursos",
    {
      ...parametrosRecursos(filtros),
      detalle: true,
    },
    signal,
  );
}

export function consultarRecursoMonitoreo(
  id: UUID,
  signal?: AbortSignal,
): Promise<MonitoreoRecurso> {
  return consultar("recursos", { id }, signal);
}

// =====================================================
// 12. OPERACIONES DE RECURSOS
// =====================================================

export function registrarRecursoMonitoreo(datos: CrearMonitoreoRecurso) {
  return ejecutar<MonitoreoRecurso>("recursos", {
    accion: "crear",
    datos,
  });
}

// =====================================================
// REGISTRAR RECURSO DESDE LA MATRIZ
// MIGRACION 056
// =====================================================

export function registrarRecursoMatricial(
  datos: CrearRecursoMatricialRPC,
): Promise<RespuestaExitoMonitoreo<ResultadoCreacionRecursoMatricial>> {
  return ejecutar<ResultadoCreacionRecursoMatricial>("recursos", {
    accion: "crear_matricial",

    datos,
  });
}

export function guardarRecursoMonitoreo(
  registro: IdentidadRegistro,
  datos: ActualizarMonitoreoRecurso,
) {
  return ejecutar<MonitoreoRecurso>("recursos", {
    accion: "actualizar",
    id: registro.id,
    updated_at: registro.updated_at,
    datos,
  });
}

export function asignarDisenadorMonitoreo(
  registro: IdentidadRegistro,
  disenadorId: UUID,
  fueraHorario: boolean,
) {
  return ejecutar<MonitoreoRecurso>("recursos", {
    accion: "asignar_disenador",
    id: registro.id,
    updated_at: registro.updated_at,
    disenador_id: disenadorId,
    fuera_horario: fueraHorario,
  });
}

export function retirarDisenadorMonitoreo(registro: IdentidadRegistro) {
  return ejecutar<MonitoreoRecurso>("recursos", {
    accion: "retirar_disenador",
    id: registro.id,
    updated_at: registro.updated_at,
  });
}

export function guardarCondicionLaboralMonitoreo(
  registro: IdentidadRegistro,
  fueraHorario: boolean,
) {
  return ejecutar<MonitoreoRecurso>("recursos", {
    accion: "actualizar_condicion_laboral",
    id: registro.id,
    updated_at: registro.updated_at,
    fuera_horario: fueraHorario,
  });
}

export function cambiarEstadoProduccionMonitoreo(
  registro: IdentidadRegistro,
  estadoRecursoId: UUID,
) {
  return ejecutar<MonitoreoRecurso>("recursos", {
    accion: "cambiar_estado",
    id: registro.id,
    updated_at: registro.updated_at,
    estado_recurso_id: estadoRecursoId,
  });
}

export function cambiarVigenciaRecursoMonitoreo(
  registro: IdentidadRegistro,
  activo: boolean,
) {
  return ejecutar<MonitoreoRecurso>("recursos", {
    accion: "cambiar_vigencia",
    id: registro.id,
    updated_at: registro.updated_at,
    activo,
  });
}

// =====================================================
// 13. DESPLIEGUE Y RESPONSABLE TI
// =====================================================

export function consultarCatalogoResponsablesTI(
  activo = true,
  signal?: AbortSignal,
): Promise<PersonalMonitoreo[]> {
  return consultar(
    "despliegues",
    {
      catalogos: true,
      activo,
    },
    signal,
  );
}

export function consultarDespliegueMonitoreo(
  id: UUID,
  signal?: AbortSignal,
): Promise<MonitoreoDespliegue> {
  return consultar("despliegues", { id }, signal);
}

export function consultarDesplieguePorSesion(
  sesionId: UUID,
  signal?: AbortSignal,
): Promise<MonitoreoDespliegue | null> {
  return consultar(
    "despliegues",
    {
      sesion_id: sesionId,
    },
    signal,
  );
}

export function consultarDesplieguesPorTI(
  responsableTiId: UUID,
  signal?: AbortSignal,
): Promise<MonitoreoDespliegue[]> {
  return consultar(
    "despliegues",
    {
      responsable_ti_id: responsableTiId,
    },
    signal,
  );
}

export function consultarAvanceSesionMonitoreo(
  sesionId: UUID,
  signal?: AbortSignal,
): Promise<MonitoreoAvanceSesion> {
  return consultar(
    "despliegues",
    {
      sesion_id: sesionId,
      avance: true,
    },
    signal,
  );
}

export interface DisponibilidadDespliegueCliente {
  recursos_pendientes: number;
  recursos_aprobados: number;
  puede_asignar_ti: boolean;
  puede_implementar_individual: boolean;
  puede_implementar_sesion: boolean;
}

export function consultarDisponibilidadDespliegue(
  sesionId: UUID,
  signal?: AbortSignal,
): Promise<DisponibilidadDespliegueCliente> {
  return consultar(
    "despliegues",
    {
      sesion_id: sesionId,
      disponibilidad: true,
    },
    signal,
  );
}

export function consultarDetalleDespliegue(
  sesionId: UUID,
  signal?: AbortSignal,
): Promise<unknown> {
  return consultar(
    "despliegues",
    {
      sesion_id: sesionId,
      detalle: true,
    },
    signal,
  );
}

export function asignarResponsableTIMonitoreo(
  sesionId: UUID,
  responsableTiId: UUID,
) {
  return ejecutar<MonitoreoDespliegue>("despliegues", {
    accion: "asignar_ti",
    sesion_id: sesionId,
    responsable_ti_id: responsableTiId,
  });
}

// =====================================================
// 14. IMPLEMENTACION DE RECURSOS
// =====================================================

export function implementarRecursoMonitoreo(
  sesion: IdentidadRegistro,
  recursoId: UUID,
) {
  return ejecutar<ResultadoImplementacionMonitoreo>("implementar", {
    accion: "implementar_recurso",
    sesion_id: sesion.id,
    recurso_id: recursoId,

    // La version corresponde a la sesion.
    updated_at: sesion.updated_at,
  });
}

export function implementarSesionMonitoreo(sesion: IdentidadRegistro) {
  return ejecutar<ResultadoImplementacionMonitoreo>("implementar", {
    accion: "implementar_sesion",
    sesion_id: sesion.id,
    updated_at: sesion.updated_at,
  });
}

// =====================================================
// 15. INFORMACION LMS
// =====================================================

export interface ResumenLMSCliente {
  tiene_registro: boolean;
  tiene_programa_curricular: boolean;
  tiene_planificacion_base: boolean;
  tiene_ciclo_lms: boolean;
  tiene_observacion_despliegue: boolean;
  tiene_observacion_lms: boolean;
}

export function consultarMonitoreoLMS(
  id: UUID,
  signal?: AbortSignal,
): Promise<MonitoreoLMS> {
  return consultar("lms", { id }, signal);
}

export function consultarLMSPorCursoSemestre(
  cursoSemestreId: UUID,
  signal?: AbortSignal,
): Promise<MonitoreoLMS | null> {
  return consultar(
    "lms",
    {
      curso_semestre_id: cursoSemestreId,
    },
    signal,
  );
}

export function consultarResumenLMS(
  cursoSemestreId: UUID,
  signal?: AbortSignal,
): Promise<ResumenLMSCliente> {
  return consultar(
    "lms",
    {
      curso_semestre_id: cursoSemestreId,
      resumen: true,
    },
    signal,
  );
}

export function registrarMonitoreoLMS(datos: CrearMonitoreoLMS) {
  return ejecutar<MonitoreoLMS>("lms", {
    accion: "crear",
    datos,
  });
}

export function guardarMonitoreoLMS(
  registro: IdentidadRegistro,
  datos: ActualizarMonitoreoLMS,
) {
  return ejecutar<MonitoreoLMS>("lms", {
    accion: "actualizar",
    id: registro.id,
    updated_at: registro.updated_at,
    datos,
  });
}

// =====================================================
// 16. MONITOREO MATRICIAL
// =====================================================

export function consultarMonitoreoMatricial(
  filtros: SolicitudMonitoreoMatricial,

  signal?: AbortSignal,
): Promise<ResultadoConsultaMatricial> {
  return consultar<ResultadoConsultaMatricial>(
    "matricial",

    {
      semestre_id: filtros.semestre_id,

      facultad_id: filtros.facultad_id || undefined,

      escuela_id: filtros.escuela_id || undefined,

      ciclo: filtros.ciclo || undefined,

      curso_semestre_id: filtros.curso_semestre_id || undefined,

      busqueda: filtros.busqueda || undefined,

      pagina: filtros.pagina ?? 1,
    },

    signal,
  );
}

// =====================================================
// 17. CREACION MASIVA DE ESTRUCTURA ACADEMICA
// MIGRACION 055
// =====================================================

export function registrarEstructuraAcademicaMasiva(
  datos: CrearEstructuraAcademicaMasivaRPC,
): Promise<RespuestaExitoMonitoreo<ResultadoEstructuraAcademicaMasiva>> {
  return ejecutar<ResultadoEstructuraAcademicaMasiva>("estructura-masiva", {
    accion: "crear",

    datos,
  });
}
