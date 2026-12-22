// =====================================================
// SIMRA - MONITOREO MATRICIAL
// INFORMACION INSTITUCIONAL
// =====================================================

import type {
  CatalogosFiltrosMonitoreo,
  OpcionCursoMonitoreo,
} from "../lib/monitoreo-filtros.ts";

import type {
  CursoInstitucionalMatricial,
  DocenteMonitoreoMatricial,
} from "../types/monitoreo-matricial.ts";

import {
  verificarEntornoMonitoreo,
  validarIdMonitoreo,
} from "./monitoreo-base.server.ts";

// =====================================================
// 1. TIPOS INTERNOS
// =====================================================

interface AsignacionMatricial {
  id: string;
  curso_semestre_id: string;
  docente_id: string;
}

interface DocenteInstitucional {
  id: string;
  nombres: string;
  apellidos: string;
}

// =====================================================
// 2. CONFIGURACION
// =====================================================

const TAMANO_PAGINA = 200;

const TAMANO_BLOQUE = 100;

const comparador = new Intl.Collator("es", {
  sensitivity: "base",
  numeric: true,
});

// =====================================================
// 3. CONSULTAR INFORMACION INSTITUCIONAL
// =====================================================

export async function obtenerCursosInstitucionalesMatriciales(
  cursos: readonly OpcionCursoMonitoreo[],

  catalogos: CatalogosFiltrosMonitoreo,
): Promise<CursoInstitucionalMatricial[]> {
  verificarEntornoMonitoreo();

  if (cursos.length === 0) {
    return [];
  }

  const { supabase } = await import("../lib/supabase.server");

  const idsCursos = Array.from(
    new Set(cursos.map((curso) => validarIdMonitoreo(curso.id))),
  );

  // ===================================================
  // 3.1. RECUPERAR ASIGNACIONES DE LOS CURSOS
  // ===================================================

  const asignaciones: AsignacionMatricial[] = [];
  const carpetasPorCurso = new Map<string, string | null>();

  for (
    let posicion = 0;
    posicion < idsCursos.length;
    posicion += TAMANO_BLOQUE
  ) {
    const bloque = idsCursos.slice(posicion, posicion + TAMANO_BLOQUE);

    const { data: carpetas, error: errorCarpetas } = await supabase
      .from("cursos_semestre")
      .select("id,carpeta_url")
      .in("id", bloque);

    if (errorCarpetas) throw errorCarpetas;

    for (const registro of carpetas ?? []) {
      carpetasPorCurso.set(registro.id, registro.carpeta_url);
    }

    for (let inicio = 0; ; inicio += TAMANO_PAGINA) {
      const { data, error } = await supabase
        .from("asignaciones")
        .select("id,curso_semestre_id,docente_id")
        .in("curso_semestre_id", bloque)
        .order("id")
        .range(inicio, inicio + TAMANO_PAGINA - 1);

      if (error) {
        throw error;
      }

      const registros = (data ?? []) as AsignacionMatricial[];

      asignaciones.push(...registros);

      if (registros.length < TAMANO_PAGINA) {
        break;
      }
    }
  }

  // ===================================================
  // 3.2. IDENTIFICAR DOCENTES ASIGNADOS
  // ===================================================

  const idsDocentes = Array.from(
    new Set(asignaciones.map((asignacion) => asignacion.docente_id)),
  );

  const docentes: DocenteInstitucional[] = [];

  // ===================================================
  // 3.3. RECUPERAR NOMBRES DE DOCENTES
  // ===================================================

  for (
    let posicion = 0;
    posicion < idsDocentes.length;
    posicion += TAMANO_BLOQUE
  ) {
    const bloque = idsDocentes.slice(posicion, posicion + TAMANO_BLOQUE);

    const { data, error } = await supabase
      .from("docentes")
      .select("id,nombres,apellidos")
      .in("id", bloque)
      .order("id");

    if (error) {
      throw error;
    }

    docentes.push(...((data ?? []) as DocenteInstitucional[]));
  }

  // ===================================================
  // 3.4. CONSTRUIR MAPAS INSTITUCIONALES
  // ===================================================

  const docentesPorId = new Map(
    docentes.map((docente) => [docente.id, docente] as const),
  );

  const cursosPorId = new Map(
    catalogos.cursos.map((curso) => [curso.id, curso] as const),
  );

  const facultadesPorId = new Map(
    catalogos.facultades.map((facultad) => [facultad.id, facultad] as const),
  );

  const escuelasPorId = new Map(
    catalogos.escuelas.map((escuela) => [escuela.id, escuela] as const),
  );

  // ===================================================
  // 3.5. AGRUPAR DOCENTES SIN DUPLICADOS
  // ===================================================

  const docentesPorCurso = new Map<string, Set<string>>();

  for (const asignacion of asignaciones) {
    let grupo = docentesPorCurso.get(asignacion.curso_semestre_id);

    if (!grupo) {
      grupo = new Set<string>();

      docentesPorCurso.set(asignacion.curso_semestre_id, grupo);
    }

    grupo.add(asignacion.docente_id);
  }

  // ===================================================
  // 3.6. CONSTRUIR CURSOS INSTITUCIONALES
  // ===================================================

  return cursos.map((curso) => {
    const registroCurso = cursosPorId.get(curso.curso_id);

    const facultad = facultadesPorId.get(curso.facultad_id);

    const escuela = escuelasPorId.get(curso.escuela_id);

    const ids = docentesPorCurso.get(curso.id) ?? new Set<string>();

    const docentesCurso: DocenteMonitoreoMatricial[] = [];

    for (const id of ids) {
      const docente = docentesPorId.get(id);

      if (!docente) {
        continue;
      }

      docentesCurso.push({
        id: docente.id,

        nombre_completo: `${docente.apellidos} ${docente.nombres}`.trim(),
      });
    }

    docentesCurso.sort(
      (a, b) =>
        comparador.compare(a.nombre_completo, b.nombre_completo) ||
        a.id.localeCompare(b.id),
    );

    return {
      ...curso,

      nombre_curso: registroCurso?.nombre ?? curso.etiqueta,
      carpeta_url: carpetasPorCurso.get(curso.id) ?? null,

      nombre_facultad: facultad?.nombre ?? "",

      nombre_escuela: escuela?.nombre ?? "",

      docentes: docentesCurso,
    };
  });
}
