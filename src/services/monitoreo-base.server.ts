import { entornoSimraDisponible } from "../lib/entorno.server.ts";

// =====================================================
// SIMRA - MONITOREO ACADEMICO
// ETAPA 31.3.4 - SERVICIO BASE
// MIGRACION 051
// =====================================================

import type {
  TablaMonitoreo,
  RegistrosPorTablaMonitoreo,
  ResultadoImplementacionMonitoreo,
} from "../types/monitoreo.ts";

import type { ResultadoValidacionMonitoreo } from "../types/monitoreo-catalogos.ts";

import { esUUIDMonitoreo } from "../utils/monitoreo-catalogos.ts";

import {
  esTablaMonitoreo,
  validarCreacionMonitoreo,
  validarActualizacionMonitoreo,
  validarIdentidadMonitoreo,
  validarImplementacionMonitoreo,
} from "../utils/monitoreo.ts";

// =====================================================
// 1. CONFIGURACION
// =====================================================

const TAMANO_PAGINA = 500;

type TablaActualizable = Exclude<TablaMonitoreo, "monitoreo_despliegues">;

const COLUMNAS: Record<TablaMonitoreo, string> = {
  monitoreo_cursos: `
    id,
    curso_semestre_id,
    empresa_id,
    di_id,
    estado_mdi_id,
    observacion_monitoreo,
    recursos_url,
    created_at,
    updated_at
  `,

  monitoreo_unidades: `
    id,
    monitoreo_curso_id,
    numero,
    nombre,
    activo,
    created_at,
    updated_at
  `,

  monitoreo_sesiones: `
    id,
    monitoreo_curso_id,
    unidad_id,
    numero,
    nombre,
    tipo_sesion,
    activo,
    created_at,
    updated_at
  `,

  recursos_curso: `
    id,
    curso_semestre_id,
    sesion_id,
    tipo_recurso_id,
    nombre,
    enlace,
    disenador_id,
    tipo_personal,
    fuera_horario,
    estado_recurso_id,
    fecha_implementacion,
    activo,
    created_at,
    updated_at
  `,

  monitoreo_despliegues: `
    id,
    sesion_id,
    responsable_ti_id,
    fecha_asignacion,
    created_at,
    updated_at
  `,

  monitoreo_lms: `
    id,
    curso_semestre_id,
    programa_curricular,
    planificacion_base,
    ciclo_lms,
    observacion_despliegue,
    observacion_lms,
    created_at,
    updated_at
  `,
};

// =====================================================
// 2. FILTROS AUTORIZADOS
// =====================================================

type ValorFiltro = string | boolean | null;

export interface FiltrosConsultaMonitoreo {
  curso_semestre_id?: string;
  monitoreo_curso_id?: string;
  unidad_id?: string;
  sesion_id?: string;
  empresa_id?: string | null;
  di_id?: string | null;
  disenador_id?: string | null;
  responsable_ti_id?: string;
  estado_mdi_id?: string | null;
  estado_recurso_id?: string;
  tipo_recurso_id?: string;
  activo?: boolean;
  tipo_sesion?: "recursos" | "evaluacion";
}

const FILTROS_PERMITIDOS: Record<TablaMonitoreo, readonly string[]> = {
  monitoreo_cursos: [
    "curso_semestre_id",
    "empresa_id",
    "di_id",
    "estado_mdi_id",
  ],

  monitoreo_unidades: ["monitoreo_curso_id", "activo"],

  monitoreo_sesiones: [
    "monitoreo_curso_id",
    "unidad_id",
    "activo",
    "tipo_sesion",
  ],

  recursos_curso: [
    "curso_semestre_id",
    "sesion_id",
    "disenador_id",
    "estado_recurso_id",
    "tipo_recurso_id",
    "activo",
  ],

  monitoreo_despliegues: ["sesion_id", "responsable_ti_id"],

  monitoreo_lms: ["curso_semestre_id"],
};

const FILTROS_NULABLES = [
  "empresa_id",
  "di_id",
  "disenador_id",
  "estado_mdi_id",
];

// =====================================================
// 3. ERRORES CONTROLADOS
// =====================================================

export class ErrorMonitoreo extends Error {
  readonly codigo: string;

  readonly errores: Record<string, string>;

  constructor(
    codigo: string,
    mensaje: string,
    errores: Record<string, string> = {},
  ) {
    super(mensaje);

    this.name = "ErrorMonitoreo";
    this.codigo = codigo;
    this.errores = errores;
  }
}

type ErrorBaseDatos = {
  code?: string;
  message?: string;
};

// =====================================================
// 4. PROTECCION DEL ENTORNO
// =====================================================

export function verificarEntornoMonitoreo(): void {
  if (
    !entornoSimraDisponible
  ) {
    throw new ErrorMonitoreo(
      "ACCESO_NO_DISPONIBLE",
      "Monitoreo Académico solo está disponible en los entornos locales de SIMRA.",
    );
  }
}

export async function obtenerClienteMonitoreo() {
  verificarEntornoMonitoreo();

  const { supabase } = await import("../lib/supabase.server");

  return supabase;
}

// =====================================================
// 5. VALIDACIONES COMPARTIDAS
// =====================================================

export function validarIdMonitoreo(id: unknown): string {
  if (!esUUIDMonitoreo(id)) {
    throw new ErrorMonitoreo(
      "ID_INVALIDO",
      "El identificador del registro no es válido.",
    );
  }

  return id;
}

export function obtenerDatosValidadosMonitoreo<T>(
  resultado: ResultadoValidacionMonitoreo<T>,
): T {
  if (!resultado.ok) {
    throw new ErrorMonitoreo(
      "DATOS_INVALIDOS",
      "Revise los datos ingresados.",
      resultado.errores,
    );
  }

  return resultado.datos;
}

function validarTabla(tabla: unknown): asserts tabla is TablaMonitoreo {
  if (!esTablaMonitoreo(tabla)) {
    throw new ErrorMonitoreo(
      "TABLA_NO_AUTORIZADA",
      "La operación solicitada no está permitida.",
    );
  }
}

// =====================================================
// 6. VALIDAR FILTROS
// =====================================================

function validarFiltros(
  tabla: TablaMonitoreo,
  filtros: FiltrosConsultaMonitoreo,
): Array<[string, ValorFiltro]> {
  const resultado: Array<[string, ValorFiltro]> = [];

  for (const [campo, valor] of Object.entries(filtros)) {
    if (!FILTROS_PERMITIDOS[tabla].includes(campo)) {
      throw new ErrorMonitoreo(
        "FILTRO_INVALIDO",
        "El filtro solicitado no está permitido.",
        {
          [campo]: "Filtro no autorizado.",
        },
      );
    }

    if (valor === undefined) {
      continue;
    }

    if (campo === "activo") {
      if (typeof valor !== "boolean") {
        throw new ErrorMonitoreo(
          "FILTRO_INVALIDO",
          "El estado activo no es válido.",
        );
      }

      resultado.push([campo, valor]);
      continue;
    }

    if (campo === "tipo_sesion") {
      if (valor !== "recursos" && valor !== "evaluacion") {
        throw new ErrorMonitoreo(
          "FILTRO_INVALIDO",
          "El tipo de sesión no es válido.",
        );
      }

      resultado.push([campo, valor]);
      continue;
    }

    if (valor === null && FILTROS_NULABLES.includes(campo)) {
      resultado.push([campo, null]);
      continue;
    }

    if (!esUUIDMonitoreo(valor)) {
      throw new ErrorMonitoreo(
        "FILTRO_INVALIDO",
        "El identificador del filtro no es válido.",
        {
          [campo]: "Identificador no válido.",
        },
      );
    }

    resultado.push([campo, valor]);
  }

  return resultado;
}

// =====================================================
// 7. MENSAJES DE NEGOCIO DE POSTGRESQL
// =====================================================

const ERRORES_NEGOCIO: Record<string, string> = {
  DATOS_MONITOREO_INVALIDOS: "Los datos enviados no son válidos.",

  CAMPO_MONITOREO_NO_PERMITIDO: "Se ha enviado un campo no permitido.",

  VERSION_INICIAL_INVALIDA: "La versión inicial del registro no es válida.",

  REGISTRO_MONITOREO_NO_ENCONTRADO: "El registro solicitado ya no existe.",

  VERSION_MONITOREO_DESACTUALIZADA:
    "El registro fue modificado. Actualice la información.",

  VERSION_SESION_DESACTUALIZADA:
    "La sesión fue modificada. Actualice la información.",

  CURSO_SEMESTRE_INMUTABLE: "No se puede modificar el curso y semestre.",

  CURSO_UNIDAD_INMUTABLE: "No se puede cambiar el curso de la unidad.",

  CURSO_SESION_INMUTABLE: "No se puede cambiar el curso de la sesión.",

  CURSO_LMS_INMUTABLE: "No se puede cambiar el curso de la información LMS.",

  RELACION_RECURSO_INMUTABLE:
    "No se puede cambiar el curso o sesión del recurso.",

  IDENTIDAD_MONITOREO_INMUTABLE:
    "La identidad del registro no puede modificarse.",

  EMPRESA_NO_ACTIVA: "La empresa seleccionada no está activa.",

  DI_NO_ACTIVO: "El diseñador instruccional no está activo.",

  ESTADO_MDI_NO_ACTIVO: "El estado MDI seleccionado no está activo.",

  UNIDAD_CON_SESIONES_ACTIVAS: "La unidad contiene sesiones activas.",

  UNIDAD_NO_ACTIVA_O_INCOMPATIBLE:
    "La unidad no está activa o no pertenece al curso.",

  EVALUACION_NO_ADMITE_RECURSOS_NI_TI:
    "Las evaluaciones no admiten recursos ni responsables TI.",

  SESION_CON_RECURSOS_ACTIVOS_O_TI:
    "La sesión contiene recursos activos o un responsable TI.",

  SESION_RECURSO_INVALIDA: "El recurso no corresponde a una sesión válida.",

  TIPO_RECURSO_NO_ACTIVO: "El tipo de recurso seleccionado no está activo.",

  DISENADOR_NO_ACTIVO: "El diseñador seleccionado no está activo.",

  TIPO_PERSONAL_NO_COINCIDE_DISENADOR:
    "El tipo de personal no coincide con el diseñador.",

  ESTADO_RECURSO_INVALIDO: "El estado del recurso no es válido.",

  ESTADO_RECURSO_NO_ACTIVO: "El estado del recurso no está activo.",

  RECURSO_IMPLEMENTADO_PROTEGIDO:
    "No se pueden modificar los datos protegidos de un recurso implementado.",

  DISENADOR_REQUERIDO_PARA_APROBACION:
    "Debe asignar un diseñador antes de aprobar el recurso.",

  RECURSO_NO_APROBADO: "El recurso debe estar aprobado antes de implementarse.",

  TI_REQUERIDO_PARA_IMPLEMENTAR:
    "Debe asignar un responsable TI antes de implementar.",

  FECHA_IMPLEMENTACION_SIN_ESTADO_IMPLEMENTADO:
    "La fecha de implementación no corresponde al estado del recurso.",

  TI_SIN_RECURSO_APROBADO_O_IMPLEMENTADO:
    "La sesión debe conservar al menos un recurso aprobado o implementado.",

  TRANSICION_RECURSO_TI_NO_PERMITIDA:
    "Con un TI asignado, un recurso aprobado solo puede cambiar a Observado, Sin Materiales o Implementado.",

  TI_SIN_RECURSO_COMPATIBLE:
    "La sesión con un TI asignado debe conservar al menos un recurso activo en Aprobado, Implementado, Observado o Sin Materiales.",

  REASIGNACION_TI_PENDIENTE_DE_HISTORIAL:
    "La reasignación de TI todavía no está habilitada.",

  SESION_TI_INVALIDA: "La sesión no admite la asignación de TI.",

  TI_NO_ACTIVO: "El responsable TI seleccionado no está activo.",

  SESION_SIN_RECURSOS_APROBADOS:
    "Debe existir al menos un recurso aprobado para asignar TI.",

  SESION_IMPLEMENTACION_INVALIDA:
    "La sesión no admite operaciones de implementación.",

  RECURSO_NO_PERTENECE_SESION:
    "El recurso no pertenece a la sesión seleccionada.",

  SESION_SIN_RECURSOS: "La sesión no contiene recursos activos.",

  RECURSOS_PENDIENTES_DE_APROBACION:
    "Existen recursos pendientes de aprobación.",

  REGISTRO_MONITOREO_NO_ELIMINABLE:
    "Los registros de monitoreo no pueden eliminarse.",
};

// =====================================================
// 8. PROCESAR ERRORES DE SUPABASE
// =====================================================

export function procesarErrorBDMonitoreo(error: ErrorBaseDatos): never {
  const mensaje = error.message ?? "";

  if (
    mensaje === "VERSION_MONITOREO_DESACTUALIZADA" ||
    mensaje === "VERSION_SESION_DESACTUALIZADA"
  ) {
    throw new ErrorMonitoreo(
      "CONFLICTO_CONCURRENCIA",
      ERRORES_NEGOCIO[mensaje]!,
    );
  }

  if (mensaje === "REGISTRO_MONITOREO_NO_ENCONTRADO") {
    throw new ErrorMonitoreo(
      "REGISTRO_NO_ENCONTRADO",
      ERRORES_NEGOCIO[mensaje]!,
    );
  }

  if (Object.prototype.hasOwnProperty.call(ERRORES_NEGOCIO, mensaje)) {
    throw new ErrorMonitoreo(mensaje, ERRORES_NEGOCIO[mensaje]!);
  }

  if (error.code === "23505") {
    throw new ErrorMonitoreo(
      "REGISTRO_DUPLICADO",
      "Ya existe un registro con los mismos datos únicos.",
    );
  }

  if (error.code === "23503") {
    throw new ErrorMonitoreo(
      "REFERENCIA_INVALIDA",
      "Una de las referencias seleccionadas no existe.",
    );
  }

  if (
    error.code === "23514" &&
    mensaje.includes("recursos_051_condicion_laboral")
  ) {
    throw new ErrorMonitoreo(
      "CONDICION_LABORAL_INVALIDA",
      "Complete la condición laboral del diseñador.",
    );
  }

  // =============================================
  // VALIDACION DE CATALOGOS OFICIALES LMS
  // MIGRACION 053
  // =============================================

  if (
    error.code === "23514" &&
    mensaje === "PROGRAMA_CURRICULAR_LMS_INVALIDO"
  ) {
    throw new ErrorMonitoreo(
      "PROGRAMA_CURRICULAR_LMS_INVALIDO",
      "Seleccione un programa curricular activo.",
      {
        programa_curricular: "Seleccione una opción oficial activa.",
      },
    );
  }

  if (error.code === "23514" && mensaje === "PLANIFICACION_BASE_LMS_INVALIDA") {
    throw new ErrorMonitoreo(
      "PLANIFICACION_BASE_LMS_INVALIDA",
      "Seleccione una planificación base activa.",
      {
        planificacion_base: "Seleccione una opción oficial activa.",
      },
    );
  }

  if (error.code === "23514" && mensaje === "CICLO_LMS_INVALIDO") {
    throw new ErrorMonitoreo(
      "CICLO_LMS_INVALIDO",
      "Seleccione un ciclo LMS activo.",
      {
        ciclo_lms: "Seleccione una opción oficial activa.",
      },
    );
  }

  if (
    error.code === "23514" ||
    error.code === "23502" ||
    error.code === "22P02" ||
    error.code === "22007" ||
    error.code === "22008" ||
    error.code === "22003"
  ) {
    throw new ErrorMonitoreo(
      "RESTRICCION_INTEGRIDAD",
      "Los datos no cumplen las restricciones del monitoreo.",
    );
  }

  if (error.code === "42501") {
    throw new ErrorMonitoreo(
      "OPERACION_NO_AUTORIZADA",
      "La operación no está autorizada.",
    );
  }

  if (
    error.code === "40P01" ||
    error.code === "40001" ||
    error.code === "55P03" ||
    error.code === "57014"
  ) {
    throw new ErrorMonitoreo(
      "OPERACION_EN_CURSO",
      "No se pudo completar la operación. Actualice la información antes de reintentar.",
    );
  }

  console.error(
    "[SIMRA] Error en monitoreo académico:",
    error.code ?? "SIN_CODIGO",
  );

  throw new ErrorMonitoreo(
    "ERROR_BASE_DATOS",
    "No fue posible completar la operación.",
  );
}

// =====================================================
// 9. CONSULTAS PAGINADAS
// =====================================================

export async function consultarRegistrosMonitoreo<T extends TablaMonitoreo>(
  tabla: T,
  filtros: FiltrosConsultaMonitoreo = {},
): Promise<RegistrosPorTablaMonitoreo[T][]> {
  verificarEntornoMonitoreo();

  validarTabla(tabla);

  const filtrosValidados = validarFiltros(tabla, filtros);

  const supabase = await obtenerClienteMonitoreo();

  const resultado: RegistrosPorTablaMonitoreo[T][] = [];

  let inicio = 0;

  while (true) {
    let consulta = supabase.from(tabla).select(COLUMNAS[tabla]);

    for (const [campo, valor] of filtrosValidados) {
      if (valor === null) {
        consulta = consulta.is(campo, null);
      } else {
        consulta = consulta.eq(campo, valor);
      }
    }

    const { data, error } = await consulta
      .order("id", {
        ascending: true,
      })
      .range(inicio, inicio + TAMANO_PAGINA - 1);

    if (error) {
      procesarErrorBDMonitoreo(error);
    }

    const registros = (data ??
      []) as unknown as RegistrosPorTablaMonitoreo[T][];

    resultado.push(...registros);

    if (registros.length < TAMANO_PAGINA) {
      break;
    }

    inicio += TAMANO_PAGINA;
  }

  return resultado;
}

// =====================================================
// 9.1. CONSULTAS AGRUPADAS PARA MONITOREO MATRICIAL
// =====================================================

const CAMPOS_CONSULTA_MATRICIAL = {
  monitoreo_cursos: "curso_semestre_id",
  monitoreo_unidades: "monitoreo_curso_id",
  monitoreo_sesiones: "monitoreo_curso_id",
  recursos_curso: "sesion_id",
  monitoreo_despliegues: "sesion_id",
  monitoreo_lms: "curso_semestre_id",
} as const;

export async function consultarRegistrosMonitoreoPorIds<
  T extends TablaMonitoreo,
>(
  tabla: T,
  identificadores: readonly string[],
): Promise<RegistrosPorTablaMonitoreo[T][]> {
  verificarEntornoMonitoreo();

  validarTabla(tabla);

  const ids = Array.from(
    new Set(identificadores.map((id) => validarIdMonitoreo(id))),
  );

  // Evitar consultas sin filtros.

  if (ids.length === 0) {
    return [];
  }

  const campo: string = CAMPOS_CONSULTA_MATRICIAL[tabla];

  const supabase = await obtenerClienteMonitoreo();

  const resultado: RegistrosPorTablaMonitoreo[T][] = [];

  const tamanoBloque = 100;

  // Consultar grupos de identificadores.

  for (let posicion = 0; posicion < ids.length; posicion += tamanoBloque) {
    const bloque = ids.slice(posicion, posicion + tamanoBloque);

    let inicio = 0;

    // Recuperar todas las paginas del bloque.

    while (true) {
      const { data, error } = await supabase
        .from(tabla)
        .select(COLUMNAS[tabla])
        .in(campo, bloque)
        .order("id", {
          ascending: true,
        })
        .range(inicio, inicio + TAMANO_PAGINA - 1);

      if (error) {
        procesarErrorBDMonitoreo(error);
      }

      const registros = (data ??
        []) as unknown as RegistrosPorTablaMonitoreo[T][];

      resultado.push(...registros);

      if (registros.length < TAMANO_PAGINA) {
        break;
      }

      inicio += TAMANO_PAGINA;
    }
  }

  return resultado;
}

// =====================================================
// 10. CONSULTAR REGISTRO INDIVIDUAL
// =====================================================

export async function obtenerRegistroMonitoreo<T extends TablaMonitoreo>(
  tabla: T,
  id: string,
): Promise<RegistrosPorTablaMonitoreo[T] | null> {
  verificarEntornoMonitoreo();

  validarTabla(tabla);

  const idValido = validarIdMonitoreo(id);

  const supabase = await obtenerClienteMonitoreo();

  const { data, error } = await supabase
    .from(tabla)
    .select(COLUMNAS[tabla])
    .eq("id", idValido)
    .maybeSingle();

  if (error) {
    procesarErrorBDMonitoreo(error);
  }

  return data as unknown as RegistrosPorTablaMonitoreo[T] | null;
}

// =====================================================
// 11. CREAR REGISTRO MEDIANTE RPC
// =====================================================

export async function crearRegistroMonitoreo<T extends TablaMonitoreo>(
  tabla: T,
  entrada: unknown,
): Promise<RegistrosPorTablaMonitoreo[T]> {
  verificarEntornoMonitoreo();

  validarTabla(tabla);

  const datos = obtenerDatosValidadosMonitoreo(
    validarCreacionMonitoreo(tabla, entrada),
  );

  const supabase = await obtenerClienteMonitoreo();

  const { data, error } = await supabase.rpc(
    "guardar_monitoreo_transaccional",
    {
      p_tabla: tabla,
      p_id: null,
      p_updated_at_esperado: null,
      p_datos: datos,
    },
  );

  if (error) {
    procesarErrorBDMonitoreo(error);
  }

  if (!data) {
    throw new ErrorMonitoreo(
      "RESPUESTA_RPC_INVALIDA",
      "No se recibió el registro creado.",
    );
  }

  return data as unknown as RegistrosPorTablaMonitoreo[T];
}

// =====================================================
// 12. ACTUALIZAR REGISTRO MEDIANTE RPC
// =====================================================

export async function actualizarRegistroMonitoreo<T extends TablaActualizable>(
  tabla: T,
  id: string,
  updatedAtEsperado: string,
  entrada: unknown,
): Promise<RegistrosPorTablaMonitoreo[T]> {
  verificarEntornoMonitoreo();

  validarTabla(tabla);

  const identidad = obtenerDatosValidadosMonitoreo(
    validarIdentidadMonitoreo(id, updatedAtEsperado),
  );

  const datos = obtenerDatosValidadosMonitoreo(
    validarActualizacionMonitoreo(tabla, entrada),
  );

  const supabase = await obtenerClienteMonitoreo();

  const { data, error } = await supabase.rpc(
    "guardar_monitoreo_transaccional",
    {
      p_tabla: tabla,
      p_id: identidad.id,
      p_updated_at_esperado: identidad.updated_at,
      p_datos: datos,
    },
  );

  if (error) {
    procesarErrorBDMonitoreo(error);
  }

  if (!data) {
    throw new ErrorMonitoreo(
      "RESPUESTA_RPC_INVALIDA",
      "No se recibió el registro actualizado.",
    );
  }

  return data as unknown as RegistrosPorTablaMonitoreo[T];
}

// =====================================================
// 13. IMPLEMENTACION TRANSACCIONAL
// =====================================================

export async function ejecutarImplementacionMonitoreo(
  entrada: unknown,
): Promise<ResultadoImplementacionMonitoreo> {
  verificarEntornoMonitoreo();

  const datos = obtenerDatosValidadosMonitoreo(
    validarImplementacionMonitoreo(entrada),
  );

  const supabase = await obtenerClienteMonitoreo();

  const { data, error } = await supabase.rpc(
    "implementar_monitoreo_transaccional",
    {
      p_sesion_id: datos.p_sesion_id,

      p_updated_at_esperado: datos.p_updated_at_esperado,

      p_recurso_id: datos.p_recurso_id ?? null,
    },
  );

  if (error) {
    procesarErrorBDMonitoreo(error);
  }

  if (!data) {
    throw new ErrorMonitoreo(
      "RESPUESTA_RPC_INVALIDA",
      "No se recibió el resultado de implementación.",
    );
  }

  return data as unknown as ResultadoImplementacionMonitoreo;
}
