// =====================================================
// SIMRA - MONITOREO ACADEMICO
// ETAPA 31.3.4.6 - SERVICIO DE RECURSOS
// MIGRACION 051
// =====================================================

import type {
  MonitoreoRecurso,
  TipoPersonalMonitoreo,
} from "../types/monitoreo.ts";

import type {
  DisenadorRecurso,
  TipoRecursoMonitoreo,
  EstadoMonitoreo,
} from "../types/monitoreo-catalogos.ts";

import { CODIGOS_ESTADO_RECURSO } from "../types/monitoreo-catalogos.ts";

import { esTipoPersonalDisenador } from "../utils/monitoreo-catalogos.ts";

import {
  ErrorMonitoreo,
  verificarEntornoMonitoreo,
  obtenerClienteMonitoreo,
  validarIdMonitoreo,
  procesarErrorBDMonitoreo,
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

import {
  listarDisenadoresRecursos,
  listarTiposRecursos,
  listarEstadosRecursos,
} from "./monitoreo-catalogos.server.ts";

// =====================================================
// 1. FILTROS DE RECURSOS
// =====================================================

export interface FiltrosMonitoreoRecursos {
  curso_semestre_id?: string;
  sesion_id?: string;
  disenador_id?: string | null;
  tipo_recurso_id?: string;
  estado_recurso_id?: string;
  activo?: boolean;
}

// =====================================================
// 2. CATALOGOS PARA RECURSOS
// =====================================================

export interface CatalogosRecursosMonitoreo {
  disenadores: DisenadorRecurso[];
  tipos_recurso: TipoRecursoMonitoreo[];
  estados_recurso: EstadoMonitoreo[];
}

// =====================================================
// 3. DETALLE DE RECURSOS
// =====================================================

export type MonitoreoRecursoDetalle = MonitoreoRecurso & {
  disenador: DisenadorRecurso | null;
  tipo_recurso: TipoRecursoMonitoreo | null;
  estado_recurso: EstadoMonitoreo | null;
};

// =====================================================
// 4. ORDENAR RECURSOS
// =====================================================

function ordenarRecursos(registros: MonitoreoRecurso[]): MonitoreoRecurso[] {
  return [...registros].sort(
    (a, b) =>
      a.nombre.localeCompare(b.nombre, "es", {
        sensitivity: "base",
        numeric: true,
      }) || a.id.localeCompare(b.id),
  );
}

// =====================================================
// 5. LISTAR RECURSOS
// =====================================================

export async function listarMonitoreoRecursos(
  filtros: FiltrosMonitoreoRecursos = {},
): Promise<MonitoreoRecurso[]> {
  verificarEntornoMonitoreo();

  const registros = await consultarRegistrosMonitoreo(
    "recursos_curso",
    filtros,
  );

  return ordenarRecursos(registros);
}

// =====================================================
// 6. LISTAR RECURSOS POR CURSO
// =====================================================

export async function listarRecursosPorCurso(
  cursoSemestreId: string,
  soloActivos = false,
): Promise<MonitoreoRecurso[]> {
  verificarEntornoMonitoreo();

  const id = validarIdMonitoreo(cursoSemestreId);

  return listarMonitoreoRecursos({
    curso_semestre_id: id,

    ...(soloActivos ? { activo: true } : {}),
  });
}

// =====================================================
// 7. LISTAR RECURSOS POR SESION
// =====================================================

export async function listarRecursosPorSesion(
  sesionId: string,
  soloActivos = false,
): Promise<MonitoreoRecurso[]> {
  verificarEntornoMonitoreo();

  const id = validarIdMonitoreo(sesionId);

  return listarMonitoreoRecursos({
    sesion_id: id,

    ...(soloActivos ? { activo: true } : {}),
  });
}

// =====================================================
// 8. LISTAR RECURSOS POR DISENADOR
// =====================================================

export async function listarRecursosPorDisenador(
  disenadorId: string,
  soloActivos = false,
): Promise<MonitoreoRecurso[]> {
  verificarEntornoMonitoreo();

  const id = validarIdMonitoreo(disenadorId);

  return listarMonitoreoRecursos({
    disenador_id: id,

    ...(soloActivos ? { activo: true } : {}),
  });
}

// =====================================================
// 9. LISTAR RECURSOS SIN DISENADOR
// =====================================================

export async function listarRecursosSinDisenador(
  cursoSemestreId: string,
): Promise<MonitoreoRecurso[]> {
  verificarEntornoMonitoreo();

  const id = validarIdMonitoreo(cursoSemestreId);

  return listarMonitoreoRecursos({
    curso_semestre_id: id,
    disenador_id: null,
    activo: true,
  });
}

// =====================================================
// 10. OBTENER RECURSO INDIVIDUAL
// =====================================================

export async function obtenerMonitoreoRecurso(
  id: string,
): Promise<MonitoreoRecurso> {
  const registro = await obtenerRegistroMonitoreo("recursos_curso", id);

  if (!registro) {
    throw new ErrorMonitoreo(
      "REGISTRO_NO_ENCONTRADO",
      "El recurso solicitado no existe.",
    );
  }

  return registro;
}

// =====================================================
// 11. OBTENER ESTADO DE RECURSO
// =====================================================

async function obtenerEstadoRecurso(
  estadoId: string,
): Promise<EstadoMonitoreo> {
  verificarEntornoMonitoreo();

  const id = validarIdMonitoreo(estadoId);

  const supabase = await obtenerClienteMonitoreo();

  const { data, error } = await supabase
    .from("estados_recurso")
    .select(
      `
      id,
      codigo,
      nombre,
      color,
      orden,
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
      "ESTADO_RECURSO_INVALIDO",
      "El estado seleccionado no existe.",
    );
  }

  return data as unknown as EstadoMonitoreo;
}

// =====================================================
// 12. VALIDAR ESTADO DE PRODUCCION
// =====================================================

async function validarEstadoProduccion(estadoId: string): Promise<void> {
  const estado = await obtenerEstadoRecurso(estadoId);

  if (!estado.activo) {
    throw new ErrorMonitoreo(
      "ESTADO_RECURSO_NO_ACTIVO",
      "El estado seleccionado no está activo.",
    );
  }

  const nombreNormalizado = estado.nombre
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

  if (estado.codigo === "evaluacion" || nombreNormalizado === "evaluacion") {
    throw new ErrorMonitoreo(
      "ESTADO_RECURSO_INVALIDO",
      "Evaluación es un tipo de sesión, no un estado de recurso.",
    );
  }

  if (estado.codigo === CODIGOS_ESTADO_RECURSO.IMPLEMENTADO) {
    throw new ErrorMonitoreo(
      "IMPLEMENTACION_REQUIERE_RPC",
      "Utilice la operación de implementación para cambiar este estado.",
    );
  }
}

// =====================================================
// 13. CREAR RECURSO
// =====================================================

export async function crearMonitoreoRecurso(
  entrada: unknown,
): Promise<MonitoreoRecurso> {
  verificarEntornoMonitoreo();

  const datos = obtenerDatosValidadosMonitoreo(
    validarCreacionMonitoreo("recursos_curso", entrada),
  );

  await validarEstadoProduccion(datos.estado_recurso_id);

  return crearRegistroMonitoreo("recursos_curso", datos);
}

// =====================================================
// 14. ACTUALIZAR RECURSO
// =====================================================

export async function actualizarMonitoreoRecurso(
  id: string,
  updatedAtEsperado: string,
  entrada: unknown,
): Promise<MonitoreoRecurso> {
  verificarEntornoMonitoreo();

  const identidad = obtenerDatosValidadosMonitoreo(
    validarIdentidadMonitoreo(id, updatedAtEsperado),
  );

  const datos = obtenerDatosValidadosMonitoreo(
    validarActualizacionMonitoreo("recursos_curso", entrada),
  );

  if (datos.estado_recurso_id !== undefined) {
    await validarEstadoProduccion(datos.estado_recurso_id);
  }

  return actualizarRegistroMonitoreo(
    "recursos_curso",
    identidad.id,
    identidad.updated_at,
    datos,
  );
}

// =====================================================
// 15. OBTENER DISENADOR ACTIVO
// =====================================================

async function obtenerDisenadorActivo(disenadorId: string): Promise<
  DisenadorRecurso & {
    tipo_personal: TipoPersonalMonitoreo;
  }
> {
  verificarEntornoMonitoreo();

  const id = validarIdMonitoreo(disenadorId);

  const supabase = await obtenerClienteMonitoreo();

  const { data, error } = await supabase
    .from("disenadores")
    .select(
      `
      id,
      nombres,
      apellidos,
      tipo_personal,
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

  if (!data || !data.activo) {
    throw new ErrorMonitoreo(
      "DISENADOR_NO_ACTIVO",
      "El diseñador seleccionado no existe o no está activo.",
    );
  }

  const disenador = data as unknown as DisenadorRecurso;

  if (!esTipoPersonalDisenador(disenador.tipo_personal)) {
    throw new ErrorMonitoreo(
      "TIPO_PERSONAL_REQUERIDO",
      "El diseñador debe estar clasificado como Interno o Externo.",
    );
  }

  return {
    ...disenador,
    tipo_personal: disenador.tipo_personal,
  };
}

// =====================================================
// 16. ASIGNAR DISENADOR A RECURSO
// =====================================================

export async function asignarDisenadorRecurso(
  recursoId: string,
  updatedAtEsperado: string,
  disenadorId: string,
  fueraHorario: boolean,
): Promise<MonitoreoRecurso> {
  verificarEntornoMonitoreo();

  const identidad = obtenerDatosValidadosMonitoreo(
    validarIdentidadMonitoreo(recursoId, updatedAtEsperado),
  );

  if (typeof fueraHorario !== "boolean") {
    throw new ErrorMonitoreo(
      "CONDICION_LABORAL_INVALIDA",
      "Indique si el trabajo es fuera de horario.",
    );
  }

  // Obtener el tipo de personal desde la BD.
  // No confiar en el valor enviado por el navegador.

  const disenador = await obtenerDisenadorActivo(disenadorId);

  return actualizarMonitoreoRecurso(identidad.id, identidad.updated_at, {
    disenador_id: disenador.id,

    tipo_personal: disenador.tipo_personal,

    fuera_horario: fueraHorario,
  });
}

// =====================================================
// 17. RETIRAR DISENADOR DEL RECURSO
// =====================================================

export async function retirarDisenadorRecurso(
  recursoId: string,
  updatedAtEsperado: string,
): Promise<MonitoreoRecurso> {
  return actualizarMonitoreoRecurso(recursoId, updatedAtEsperado, {
    disenador_id: null,
    tipo_personal: null,
    fuera_horario: null,
  });
}

// =====================================================
// 18. ACTUALIZAR CONDICION LABORAL
// =====================================================

export async function actualizarCondicionLaboralRecurso(
  recursoId: string,
  updatedAtEsperado: string,
  fueraHorario: boolean,
): Promise<MonitoreoRecurso> {
  verificarEntornoMonitoreo();

  const identidad = obtenerDatosValidadosMonitoreo(
    validarIdentidadMonitoreo(recursoId, updatedAtEsperado),
  );

  if (typeof fueraHorario !== "boolean") {
    throw new ErrorMonitoreo(
      "CONDICION_LABORAL_INVALIDA",
      "Indique si el trabajo es fuera de horario.",
    );
  }

  const recurso = await obtenerMonitoreoRecurso(identidad.id);

  if (recurso.disenador_id === null || recurso.tipo_personal === null) {
    throw new ErrorMonitoreo(
      "DISENADOR_REQUERIDO",
      "Debe asignar un diseñador al recurso.",
    );
  }

  return actualizarMonitoreoRecurso(identidad.id, identidad.updated_at, {
    disenador_id: recurso.disenador_id,

    tipo_personal: recurso.tipo_personal,

    fuera_horario: fueraHorario,
  });
}

// =====================================================
// 19. CAMBIAR ESTADO DE PRODUCCION
// =====================================================

export async function cambiarEstadoProduccionRecurso(
  recursoId: string,
  updatedAtEsperado: string,
  estadoRecursoId: string,
): Promise<MonitoreoRecurso> {
  return actualizarMonitoreoRecurso(recursoId, updatedAtEsperado, {
    estado_recurso_id: estadoRecursoId,
  });
}

// =====================================================
// 20. ACTIVAR O DESACTIVAR RECURSO
// =====================================================

export async function cambiarVigenciaRecurso(
  recursoId: string,
  updatedAtEsperado: string,
  activo: boolean,
): Promise<MonitoreoRecurso> {
  return actualizarMonitoreoRecurso(recursoId, updatedAtEsperado, {
    activo,
  });
}

// =====================================================
// 21. LISTAR CATALOGOS PARA FORMULARIOS
// =====================================================

export async function listarCatalogosRecursosMonitoreo(
  soloActivos = true,
): Promise<CatalogosRecursosMonitoreo> {
  verificarEntornoMonitoreo();

  const filtros = soloActivos ? { activo: true } : {};

  const [disenadores, tiposRecurso, estadosRecurso] = await Promise.all([
    listarDisenadoresRecursos(filtros),

    listarTiposRecursos(filtros),

    listarEstadosRecursos(filtros),
  ]);

  return {
    disenadores: soloActivos
      ? disenadores.filter((disenador) =>
          esTipoPersonalDisenador(disenador.tipo_personal),
        )
      : disenadores,

    tipos_recurso: tiposRecurso,

    estados_recurso: estadosRecurso,
  };
}

// =====================================================
// 22. RELACIONAR RECURSOS CON CATALOGOS
// =====================================================

export async function listarMonitoreoRecursosDetalle(
  filtros: FiltrosMonitoreoRecursos = {},
): Promise<MonitoreoRecursoDetalle[]> {
  verificarEntornoMonitoreo();

  const [recursos, catalogos] = await Promise.all([
    listarMonitoreoRecursos(filtros),

    listarCatalogosRecursosMonitoreo(false),
  ]);

  const disenadoresPorId = new Map(
    catalogos.disenadores.map((registro) => [registro.id, registro] as const),
  );

  const tiposPorId = new Map(
    catalogos.tipos_recurso.map((registro) => [registro.id, registro] as const),
  );

  const estadosPorId = new Map(
    catalogos.estados_recurso.map(
      (registro) => [registro.id, registro] as const,
    ),
  );

  return recursos.map((recurso) => ({
    ...recurso,

    disenador:
      recurso.disenador_id === null
        ? null
        : (disenadoresPorId.get(recurso.disenador_id) ?? null),

    tipo_recurso: tiposPorId.get(recurso.tipo_recurso_id) ?? null,

    estado_recurso: estadosPorId.get(recurso.estado_recurso_id) ?? null,
  }));
}
