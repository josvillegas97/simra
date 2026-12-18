import { entornoSimraDisponible } from "../lib/entorno.server.ts";

import type {
  EmpresaRecurso,
  DisenadorInstruccional,
  DisenadorRecurso,
  ResponsableTI,
  TipoRecursoMonitoreo,
  EstadoMonitoreo,
  FiltrosCatalogoMonitoreo,
  FiltrosDisenadoresMonitoreo,
  CatalogosPersonalMonitoreo,
  CatalogosAcademicosMonitoreo,
  CategoriaCatalogoLMS,
  CatalogoLMS,
  CatalogosLMSMonitoreo,
  ResultadoValidacionMonitoreo,
} from "../types/monitoreo-catalogos.ts";

import {
  esUUIDMonitoreo,
  esTipoPersonalDisenador,
  normalizarTextoMonitoreo,
  validarEmpresaRecurso,
  validarPersonalMonitoreo,
  validarDisenadorRecurso,
  validarTipoRecursoMonitoreo,
  validarEstadoMonitoreo,
  validarActualizacionEstadoMonitoreo,
} from "../utils/monitoreo-catalogos.ts";

// =============================================
// CONFIGURACION
// =============================================

const TAMANO_PAGINA = 500;

const COLUMNAS_EMPRESA = `
  id,
  codigo,
  nombre,
  activo,
  created_at,
  updated_at
`;

const COLUMNAS_PERSONAL = `
  id,
  nombres,
  apellidos,
  activo,
  created_at,
  updated_at
`;

const COLUMNAS_DISENADOR = `
  id,
  nombres,
  apellidos,
  tipo_personal,
  activo,
  created_at,
  updated_at
`;

const COLUMNAS_TIPO_RECURSO = `
  id,
  nombre,
  orden,
  activo,
  created_at,
  updated_at
`;

const COLUMNAS_ESTADO = `
  id,
  codigo,
  nombre,
  color,
  orden,
  activo,
  created_at,
  updated_at
`;

// =============================================
// TIPOS INTERNOS
// =============================================

type TablaMonitoreo =
  | "empresas_recursos"
  | "disenadores_instruccionales"
  | "disenadores"
  | "responsables_ti"
  | "tipos_recurso"
  | "estados_mdi"
  | "estados_recurso"
  | CategoriaCatalogoLMS;

type RegistroBase = {
  id: string;
  activo: boolean;
};

type ErrorBaseDatos = {
  code?: string;
  message?: string;
};

type CategoriaEstado = "mdi" | "recurso";

type TipoRecursoBD = TipoRecursoMonitoreo & {
  created_at: string;
  updated_at: string;
};

// =============================================
// ERRORES CONTROLADOS
// =============================================

export class ErrorCatalogoMonitoreo extends Error {
  readonly codigo: string;

  readonly errores: Record<string, string>;

  constructor(
    codigo: string,
    mensaje: string,
    errores: Record<string, string> = {},
  ) {
    super(mensaje);

    this.name = "ErrorCatalogoMonitoreo";

    this.codigo = codigo;

    this.errores = errores;
  }
}

// =============================================
// PROTECCION DE ENTORNO
// =============================================

async function obtenerClienteMonitoreo() {
  if (
    !entornoSimraDisponible
  ) {
    throw new ErrorCatalogoMonitoreo(
      "ACCESO_NO_DISPONIBLE",
      "Monitoreo Académico solo está disponible en los entornos locales de SIMRA.",
    );
  }

  const { supabase } = await import("../lib/supabase.server");

  return supabase;
}

// =============================================
// VALIDACIONES INTERNAS
// =============================================

function validarIdentificador(id: unknown): string {
  if (!esUUIDMonitoreo(id)) {
    throw new ErrorCatalogoMonitoreo(
      "ID_INVALIDO",
      "El identificador del registro no es válido.",
    );
  }

  return id;
}

function validarVersionEsperada(valor: unknown): string {
  if (
    typeof valor !== "string" ||
    valor.trim() === "" ||
    !Number.isFinite(Date.parse(valor))
  ) {
    throw new ErrorCatalogoMonitoreo(
      "VERSION_INVALIDA",
      "La versión del registro no es válida. Actualice la página.",
    );
  }

  // Conservar la precisión original de PostgreSQL.
  // No convertir mediante new Date().toISOString().

  return valor;
}

function obtenerDatosValidados<T>(
  resultado: ResultadoValidacionMonitoreo<T>,
): T {
  if (!resultado.ok) {
    throw new ErrorCatalogoMonitoreo(
      "DATOS_INVALIDOS",
      "Revise los datos ingresados.",
      resultado.errores,
    );
  }

  return resultado.datos;
}

// =============================================
// TRATAMIENTO DE ERRORES SUPABASE
// =============================================

function procesarErrorBD(error: ErrorBaseDatos): never {
  const mensaje = error.message ?? "";

  if (error.code === "23505") {
    throw new ErrorCatalogoMonitoreo(
      "REGISTRO_DUPLICADO",
      "Ya existe un registro con los mismos datos únicos.",
    );
  }

  if (error.code === "23503") {
    throw new ErrorCatalogoMonitoreo(
      "REFERENCIA_INVALIDA",
      "El registro contiene una referencia no válida.",
    );
  }

  if (mensaje.includes("CODIGO_ESTADO_MONITOREO_INMUTABLE")) {
    throw new ErrorCatalogoMonitoreo(
      "CODIGO_INMUTABLE",
      "El código técnico del estado no puede modificarse.",
    );
  }

  if (mensaje.includes("TIPO_PERSONAL_DISENADOR_REQUERIDO")) {
    throw new ErrorCatalogoMonitoreo(
      "TIPO_PERSONAL_REQUERIDO",
      "Seleccione Interno o Externo.",
    );
  }

  if (mensaje.includes("CATALOGO_MONITOREO_NO_ELIMINABLE")) {
    throw new ErrorCatalogoMonitoreo(
      "ELIMINACION_NO_PERMITIDA",
      "Los registros del catálogo no pueden eliminarse.",
    );
  }

  if (mensaje.includes("NOMBRE_CATALOGO_LMS_INMUTABLE")) {
    throw new ErrorCatalogoMonitoreo(
      "NOMBRE_LMS_INMUTABLE",
      "La denominación oficial no puede modificarse.",
      {
        nombre: "La denominación oficial debe conservarse.",
      },
    );
  }

  if (mensaje.includes("IDENTIDAD_CATALOGO_LMS_INMUTABLE")) {
    throw new ErrorCatalogoMonitoreo(
      "IDENTIDAD_LMS_INMUTABLE",
      "No se puede modificar la identidad del registro.",
    );
  }

  if (mensaje.includes("estados_recurso_esenciales_check")) {
    throw new ErrorCatalogoMonitoreo(
      "ESTADO_ESENCIAL",
      "Aprobado e Implementado no pueden desactivarse.",
    );
  }

  if (
    error.code === "23514" ||
    error.code === "23502" ||
    error.code === "22P02"
  ) {
    throw new ErrorCatalogoMonitoreo(
      "RESTRICCION_INTEGRIDAD",
      "Los datos no cumplen las restricciones del catálogo.",
    );
  }

  if (error.code === "42501") {
    throw new ErrorCatalogoMonitoreo(
      "OPERACION_NO_AUTORIZADA",
      "La operación no está autorizada.",
    );
  }

  // No devolver detalles internos al navegador.

  console.error(
    "[SIMRA] Error en catálogo de monitoreo:",
    error.code ?? "SIN_CODIGO",
  );

  throw new ErrorCatalogoMonitoreo(
    "ERROR_BASE_DATOS",
    "No fue posible completar la operación.",
  );
}

// =============================================
// NORMALIZACION PARA BUSQUEDAS
// =============================================

function normalizarBusqueda(valor: unknown): string {
  return normalizarTextoMonitoreo(valor)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function compararTexto(a: string, b: string): number {
  return a.localeCompare(b, "es", {
    sensitivity: "base",
    numeric: true,
  });
}

function filtrarBusqueda<T>(
  registros: T[],
  busqueda: unknown,
  obtenerTexto: (registro: T) => string,
): T[] {
  const texto = normalizarBusqueda(busqueda);

  if (!texto) {
    return registros;
  }

  return registros.filter((registro) =>
    normalizarBusqueda(obtenerTexto(registro)).includes(texto),
  );
}

// =============================================
// CONSULTAS GENERICAS PAGINADAS
// =============================================

async function consultarTabla<T extends RegistroBase>(
  tabla: TablaMonitoreo,

  columnas: string,

  filtros: FiltrosCatalogoMonitoreo = {},

  tipoPersonal?: "Interno" | "Externo",
): Promise<T[]> {
  const supabase = await obtenerClienteMonitoreo();

  const resultado: T[] = [];

  let inicio = 0;

  while (true) {
    let consulta = supabase.from(tabla).select(columnas);

    if (typeof filtros.activo === "boolean") {
      consulta = consulta.eq("activo", filtros.activo);
    }

    if (tipoPersonal !== undefined) {
      consulta = consulta.eq("tipo_personal", tipoPersonal);
    }

    const { data, error } = await consulta
      .order("id", { ascending: true })
      .range(inicio, inicio + TAMANO_PAGINA - 1);

    if (error) {
      procesarErrorBD(error);
    }

    const registros = (data ?? []) as unknown as T[];

    resultado.push(...registros);

    if (registros.length < TAMANO_PAGINA) {
      break;
    }

    inicio += TAMANO_PAGINA;
  }

  return resultado;
}

// =============================================
// OBTENER REGISTRO INDIVIDUAL
// =============================================

async function obtenerRegistro<T>(
  tabla: TablaMonitoreo,
  columnas: string,
  id: string,
): Promise<T> {
  const idValido = validarIdentificador(id);

  const supabase = await obtenerClienteMonitoreo();

  const { data, error } = await supabase
    .from(tabla)
    .select(columnas)
    .eq("id", idValido)
    .maybeSingle();

  if (error) {
    procesarErrorBD(error);
  }

  if (!data) {
    throw new ErrorCatalogoMonitoreo(
      "REGISTRO_NO_ENCONTRADO",
      "El registro solicitado no existe.",
    );
  }

  return data as unknown as T;
}

// =============================================
// CREAR REGISTRO
// =============================================

async function crearRegistro<T>(
  tabla: TablaMonitoreo,
  columnas: string,
  datos: object,
): Promise<T> {
  const supabase = await obtenerClienteMonitoreo();

  const { data, error } = await supabase
    .from(tabla)
    .insert(datos)
    .select(columnas)
    .single();

  if (error) {
    procesarErrorBD(error);
  }

  return data as unknown as T;
}

// =============================================
// ACTUALIZAR REGISTRO CON CONCURRENCIA
// =============================================

async function actualizarRegistro<T>(
  tabla: TablaMonitoreo,

  columnas: string,

  id: string,

  updatedAtEsperado: string,

  datos: object,
): Promise<T> {
  const idValido = validarIdentificador(id);

  const version = validarVersionEsperada(updatedAtEsperado);

  const supabase = await obtenerClienteMonitoreo();

  const { data, error } = await supabase
    .from(tabla)
    .update(datos)
    .eq("id", idValido)
    .eq("updated_at", version)
    .select(columnas)
    .maybeSingle();

  if (error) {
    procesarErrorBD(error);
  }

  if (!data) {
    // Distinguir un registro inexistente
    // de un conflicto de concurrencia.

    await obtenerRegistro(tabla, "id", idValido);

    throw new ErrorCatalogoMonitoreo(
      "CONFLICTO_CONCURRENCIA",
      "El registro fue modificado. Actualice la información antes de guardar nuevamente.",
    );
  }

  return data as unknown as T;
}

// =============================================
// EMPRESAS - EMP
// =============================================

export async function listarEmpresasRecursos(
  filtros: FiltrosCatalogoMonitoreo = {},
): Promise<EmpresaRecurso[]> {
  const registros = await consultarTabla<EmpresaRecurso>(
    "empresas_recursos",
    COLUMNAS_EMPRESA,
    filtros,
  );

  return filtrarBusqueda(
    registros,
    filtros.busqueda,
    (r) => `${r.codigo} ${r.nombre}`,
  ).sort((a, b) => compararTexto(a.codigo, b.codigo));
}

export async function crearEmpresaRecurso(
  entrada: Record<string, unknown>,
): Promise<EmpresaRecurso> {
  const datos = obtenerDatosValidados(validarEmpresaRecurso(entrada));

  return crearRegistro<EmpresaRecurso>(
    "empresas_recursos",
    COLUMNAS_EMPRESA,
    datos,
  );
}

export async function actualizarEmpresaRecurso(
  id: string,

  updatedAtEsperado: string,

  entrada: Record<string, unknown>,
): Promise<EmpresaRecurso> {
  const datos = obtenerDatosValidados(validarEmpresaRecurso(entrada));

  return actualizarRegistro<EmpresaRecurso>(
    "empresas_recursos",
    COLUMNAS_EMPRESA,
    id,
    updatedAtEsperado,
    datos,
  );
}

// =============================================
// PERSONAL - FUNCIONES COMPARTIDAS
// =============================================

function ordenarPersonal<
  T extends {
    nombres: string;
    apellidos: string;
  },
>(registros: T[]): T[] {
  return registros.sort(
    (a, b) =>
      compararTexto(a.apellidos, b.apellidos) ||
      compararTexto(a.nombres, b.nombres),
  );
}

function filtrarPersonal<
  T extends {
    nombres: string;
    apellidos: string;
  },
>(
  registros: T[],

  busqueda: unknown,
): T[] {
  return ordenarPersonal(
    filtrarBusqueda(
      registros,
      busqueda,
      (r) => `${r.nombres} ${r.apellidos} ` + `${r.apellidos} ${r.nombres}`,
    ),
  );
}

// =============================================
// DISENADORES INSTRUCCIONALES - DI
// =============================================

export async function listarDisenadoresInstruccionales(
  filtros: FiltrosCatalogoMonitoreo = {},
): Promise<DisenadorInstruccional[]> {
  const registros = await consultarTabla<DisenadorInstruccional>(
    "disenadores_instruccionales",
    COLUMNAS_PERSONAL,
    filtros,
  );

  return filtrarPersonal(registros, filtros.busqueda);
}

export async function crearDisenadorInstruccional(
  entrada: Record<string, unknown>,
): Promise<DisenadorInstruccional> {
  const datos = obtenerDatosValidados(validarPersonalMonitoreo(entrada));

  return crearRegistro<DisenadorInstruccional>(
    "disenadores_instruccionales",
    COLUMNAS_PERSONAL,
    datos,
  );
}

export async function actualizarDisenadorInstruccional(
  id: string,

  updatedAtEsperado: string,

  entrada: Record<string, unknown>,
): Promise<DisenadorInstruccional> {
  const datos = obtenerDatosValidados(validarPersonalMonitoreo(entrada));

  return actualizarRegistro<DisenadorInstruccional>(
    "disenadores_instruccionales",
    COLUMNAS_PERSONAL,
    id,
    updatedAtEsperado,
    datos,
  );
}

// =============================================
// DISENADORES DE RECURSOS
// =============================================

export async function listarDisenadoresRecursos(
  filtros: FiltrosDisenadoresMonitoreo = {},
): Promise<DisenadorRecurso[]> {
  if (
    filtros.tipo_personal !== undefined &&
    !esTipoPersonalDisenador(filtros.tipo_personal)
  ) {
    throw new ErrorCatalogoMonitoreo(
      "FILTRO_INVALIDO",
      "El tipo de diseñador no es válido.",
    );
  }

  const registros = await consultarTabla<DisenadorRecurso>(
    "disenadores",
    COLUMNAS_DISENADOR,
    filtros,
    filtros.tipo_personal,
  );

  return filtrarPersonal(registros, filtros.busqueda);
}

export async function crearDisenadorRecurso(
  entrada: Record<string, unknown>,
): Promise<DisenadorRecurso> {
  const datos = obtenerDatosValidados(validarDisenadorRecurso(entrada));

  return crearRegistro<DisenadorRecurso>(
    "disenadores",
    COLUMNAS_DISENADOR,
    datos,
  );
}

export async function actualizarDisenadorRecurso(
  id: string,

  updatedAtEsperado: string,

  entrada: Record<string, unknown>,
): Promise<DisenadorRecurso> {
  const datos = obtenerDatosValidados(validarDisenadorRecurso(entrada));

  return actualizarRegistro<DisenadorRecurso>(
    "disenadores",
    COLUMNAS_DISENADOR,
    id,
    updatedAtEsperado,
    datos,
  );
}

// =============================================
// RESPONSABLES TI
// =============================================

export async function listarResponsablesTI(
  filtros: FiltrosCatalogoMonitoreo = {},
): Promise<ResponsableTI[]> {
  const registros = await consultarTabla<ResponsableTI>(
    "responsables_ti",
    COLUMNAS_PERSONAL,
    filtros,
  );

  return filtrarPersonal(registros, filtros.busqueda);
}

export async function crearResponsableTI(
  entrada: Record<string, unknown>,
): Promise<ResponsableTI> {
  const datos = obtenerDatosValidados(validarPersonalMonitoreo(entrada));

  return crearRegistro<ResponsableTI>(
    "responsables_ti",
    COLUMNAS_PERSONAL,
    datos,
  );
}

export async function actualizarResponsableTI(
  id: string,

  updatedAtEsperado: string,

  entrada: Record<string, unknown>,
): Promise<ResponsableTI> {
  const datos = obtenerDatosValidados(validarPersonalMonitoreo(entrada));

  return actualizarRegistro<ResponsableTI>(
    "responsables_ti",
    COLUMNAS_PERSONAL,
    id,
    updatedAtEsperado,
    datos,
  );
}

// =============================================
// TIPOS DE RECURSOS
// =============================================

export async function listarTiposRecursos(
  filtros: FiltrosCatalogoMonitoreo = {},
): Promise<TipoRecursoBD[]> {
  const registros = await consultarTabla<TipoRecursoBD>(
    "tipos_recurso",
    COLUMNAS_TIPO_RECURSO,
    filtros,
  );

  return filtrarBusqueda(registros, filtros.busqueda, (r) => r.nombre).sort(
    (a, b) => a.orden - b.orden || compararTexto(a.nombre, b.nombre),
  );
}

export async function crearTipoRecurso(
  entrada: Record<string, unknown>,
): Promise<TipoRecursoBD> {
  const datos = obtenerDatosValidados(validarTipoRecursoMonitoreo(entrada));

  return crearRegistro<TipoRecursoBD>(
    "tipos_recurso",
    COLUMNAS_TIPO_RECURSO,
    datos,
  );
}

export async function actualizarTipoRecurso(
  id: string,

  updatedAtEsperado: string,

  entrada: Record<string, unknown>,
): Promise<TipoRecursoBD> {
  const datos = obtenerDatosValidados(validarTipoRecursoMonitoreo(entrada));

  return actualizarRegistro<TipoRecursoBD>(
    "tipos_recurso",
    COLUMNAS_TIPO_RECURSO,
    id,
    updatedAtEsperado,
    datos,
  );
}

// =============================================
// ESTADOS - FUNCIONES COMPARTIDAS
// =============================================

function obtenerTablaEstados(categoria: CategoriaEstado): TablaMonitoreo {
  return categoria === "mdi" ? "estados_mdi" : "estados_recurso";
}

async function listarEstados(
  categoria: CategoriaEstado,

  filtros: FiltrosCatalogoMonitoreo,
): Promise<EstadoMonitoreo[]> {
  const registros = await consultarTabla<EstadoMonitoreo>(
    obtenerTablaEstados(categoria),
    COLUMNAS_ESTADO,
    filtros,
  );

  return filtrarBusqueda(
    registros,
    filtros.busqueda,
    (r) => `${r.codigo} ${r.nombre}`,
  ).sort((a, b) => a.orden - b.orden || compararTexto(a.nombre, b.nombre));
}

async function crearEstado(
  categoria: CategoriaEstado,

  entrada: Record<string, unknown>,
): Promise<EstadoMonitoreo> {
  const datos = obtenerDatosValidados(
    validarEstadoMonitoreo(entrada, categoria),
  );

  return crearRegistro<EstadoMonitoreo>(
    obtenerTablaEstados(categoria),
    COLUMNAS_ESTADO,
    datos,
  );
}

async function actualizarEstado(
  categoria: CategoriaEstado,

  id: string,

  updatedAtEsperado: string,

  entrada: Record<string, unknown>,
): Promise<EstadoMonitoreo> {
  validarIdentificador(id);

  validarVersionEsperada(updatedAtEsperado);

  const tabla = obtenerTablaEstados(categoria);

  // Obtener el codigo real desde la BD.
  // No confiar en el codigo enviado por el formulario.

  const actual = await obtenerRegistro<EstadoMonitoreo>(
    tabla,
    COLUMNAS_ESTADO,
    id,
  );

  const datos = obtenerDatosValidados(
    validarActualizacionEstadoMonitoreo(actual.codigo, entrada, categoria),
  );

  return actualizarRegistro<EstadoMonitoreo>(
    tabla,
    COLUMNAS_ESTADO,
    id,
    updatedAtEsperado,
    datos,
  );
}

// =============================================
// ESTADOS MDI
// =============================================

export async function listarEstadosMDI(
  filtros: FiltrosCatalogoMonitoreo = {},
): Promise<EstadoMonitoreo[]> {
  return listarEstados("mdi", filtros);
}

export async function crearEstadoMDI(
  entrada: Record<string, unknown>,
): Promise<EstadoMonitoreo> {
  return crearEstado("mdi", entrada);
}

export async function actualizarEstadoMDI(
  id: string,

  updatedAtEsperado: string,

  entrada: Record<string, unknown>,
): Promise<EstadoMonitoreo> {
  return actualizarEstado("mdi", id, updatedAtEsperado, entrada);
}

// =============================================
// ESTADOS DE RECURSOS
// =============================================

export async function listarEstadosRecursos(
  filtros: FiltrosCatalogoMonitoreo = {},
): Promise<EstadoMonitoreo[]> {
  return listarEstados("recurso", filtros);
}

export async function crearEstadoRecurso(
  entrada: Record<string, unknown>,
): Promise<EstadoMonitoreo> {
  return crearEstado("recurso", entrada);
}

export async function actualizarEstadoRecurso(
  id: string,

  updatedAtEsperado: string,

  entrada: Record<string, unknown>,
): Promise<EstadoMonitoreo> {
  return actualizarEstado("recurso", id, updatedAtEsperado, entrada);
}

// =============================================
// CATALOGOS AGRUPADOS - PERSONAL
// =============================================

export async function listarCatalogosPersonalMonitoreo(
  soloActivos = false,
): Promise<CatalogosPersonalMonitoreo> {
  const filtros: FiltrosCatalogoMonitoreo = soloActivos ? { activo: true } : {};

  const [disenadoresInstruccionales, disenadores, responsablesTI] =
    await Promise.all([
      listarDisenadoresInstruccionales(filtros),

      listarDisenadoresRecursos(filtros),

      listarResponsablesTI(filtros),
    ]);

  return {
    disenadores_instruccionales: disenadoresInstruccionales,

    disenadores: soloActivos
      ? disenadores.filter((r) => esTipoPersonalDisenador(r.tipo_personal))
      : disenadores,

    responsables_ti: responsablesTI,
  };
}

// =============================================
// CATALOGOS AGRUPADOS - ACADEMICOS
// =============================================

export async function listarCatalogosAcademicosMonitoreo(
  soloActivos = false,
): Promise<CatalogosAcademicosMonitoreo> {
  const filtros: FiltrosCatalogoMonitoreo = soloActivos ? { activo: true } : {};

  const [empresas, tiposRecurso, estadosMDI, estadosRecurso] =
    await Promise.all([
      listarEmpresasRecursos(filtros),

      listarTiposRecursos(filtros),

      listarEstadosMDI(filtros),

      listarEstadosRecursos(filtros),
    ]);

  return {
    empresas,

    tipos_recurso: tiposRecurso,

    estados_mdi: estadosMDI,

    estados_recurso: estadosRecurso,
  };
}

// =============================================
// CATALOGOS OFICIALES LMS
// =============================================

const COLUMNAS_CATALOGO_LMS = `
  id,
  nombre,
  orden,
  activo,
  created_at,
  updated_at
`;

// =============================================
// VALIDAR CATEGORIA LMS
// =============================================

function validarCategoriaLMS(categoria: unknown): CategoriaCatalogoLMS {
  if (
    categoria !== "programas_curriculares" &&
    categoria !== "planificaciones_base" &&
    categoria !== "ciclos_lms"
  ) {
    throw new ErrorCatalogoMonitoreo(
      "CATEGORIA_LMS_INVALIDA",
      "El catálogo LMS seleccionado no es válido.",
    );
  }

  return categoria;
}

// =============================================
// LISTAR CATALOGO LMS
// =============================================

export async function listarCatalogoLMS(
  categoria: CategoriaCatalogoLMS,

  filtros: FiltrosCatalogoMonitoreo = {},
): Promise<CatalogoLMS[]> {
  const tabla = validarCategoriaLMS(categoria);

  const registros = await consultarTabla<CatalogoLMS>(
    tabla,
    COLUMNAS_CATALOGO_LMS,
    filtros,
  );

  return filtrarBusqueda(
    registros,
    filtros.busqueda,
    (registro) => registro.nombre,
  ).sort((a, b) => a.orden - b.orden || compararTexto(a.nombre, b.nombre));
}

// =============================================
// CREAR OPCION LMS
// =============================================

export async function crearCatalogoLMS(
  categoria: CategoriaCatalogoLMS,

  entrada: Record<string, unknown>,
): Promise<CatalogoLMS> {
  const tabla = validarCategoriaLMS(categoria);

  const datos = obtenerDatosValidados(validarTipoRecursoMonitoreo(entrada));

  return crearRegistro<CatalogoLMS>(tabla, COLUMNAS_CATALOGO_LMS, datos);
}

// =============================================
// ACTUALIZAR OPCION LMS
// =============================================

export async function actualizarCatalogoLMS(
  categoria: CategoriaCatalogoLMS,

  id: string,

  updatedAtEsperado: string,

  entrada: Record<string, unknown>,
): Promise<CatalogoLMS> {
  const tabla = validarCategoriaLMS(categoria);

  validarIdentificador(id);

  validarVersionEsperada(updatedAtEsperado);

  const actual = await obtenerRegistro<CatalogoLMS>(
    tabla,
    COLUMNAS_CATALOGO_LMS,
    id,
  );

  // Reutilizar las validaciones de nombre,
  // orden y vigencia existentes.

  const datos = obtenerDatosValidados(
    validarTipoRecursoMonitoreo({
      ...entrada,

      nombre: entrada.nombre ?? actual.nombre,
    }),
  );

  // Proteger la denominacion oficial.

  if (datos.nombre !== actual.nombre) {
    throw new ErrorCatalogoMonitoreo(
      "NOMBRE_LMS_INMUTABLE",
      "La denominación oficial no puede modificarse.",
      {
        nombre: "La denominación oficial debe conservarse.",
      },
    );
  }

  // Actualizar solamente orden y vigencia.

  return actualizarRegistro<CatalogoLMS>(
    tabla,
    COLUMNAS_CATALOGO_LMS,
    id,
    updatedAtEsperado,
    {
      orden: datos.orden,
      activo: datos.activo,
    },
  );
}

// =============================================
// CONSULTAR CATALOGOS LMS AGRUPADOS
// =============================================

export async function listarCatalogosLMSMonitoreo(
  soloActivos = false,
): Promise<CatalogosLMSMonitoreo> {
  const filtros: FiltrosCatalogoMonitoreo = soloActivos ? { activo: true } : {};

  const [programasCurriculares, planificacionesBase, ciclosLMS] =
    await Promise.all([
      listarCatalogoLMS("programas_curriculares", filtros),

      listarCatalogoLMS("planificaciones_base", filtros),

      listarCatalogoLMS("ciclos_lms", filtros),
    ]);

  return {
    programas_curriculares: programasCurriculares,

    planificaciones_base: planificacionesBase,

    ciclos_lms: ciclosLMS,
  };
}
