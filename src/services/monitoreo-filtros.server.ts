// =====================================================
// SIMRA - MONITOREO ACADEMICO
// ETAPA 31.4.11
// CATALOGOS INSTITUCIONALES PARA CONSULTA MATRICIAL
// =====================================================

import type { CatalogosFiltrosMonitoreo } from "../lib/monitoreo-filtros.ts";

import { verificarEntornoMonitoreo } from "./monitoreo-base.server.ts";

// =====================================================
// 1. RECUPERAR CATALOGOS INSTITUCIONALES
// =====================================================

export async function listarCatalogosFiltrosMonitoreo(): Promise<CatalogosFiltrosMonitoreo> {
  verificarEntornoMonitoreo();

  const [
    servicioFacultades,
    servicioEscuelas,
    servicioSemestres,
    servicioCursos,
  ] = await Promise.all([
    import("./facultades.server"),
    import("./escuelas.server"),
    import("./semestres.server"),
    import("./cursos.server"),
  ]);

  const [facultades, escuelas, semestres, cursos, cursosSemestre] =
    await Promise.all([
      servicioFacultades.listarFacultades(),

      servicioEscuelas.listarEscuelas(),

      servicioSemestres.listarSemestres(),

      servicioCursos.listarCursos(),

      servicioCursos.listarCursosSemestre(),
    ]);

  return {
    facultades: facultades.map((facultad) => ({
      id: facultad.id,
      nombre: facultad.nombre,
    })),

    escuelas: escuelas.map((escuela) => ({
      id: escuela.id,
      facultad_id: escuela.facultad_id,
      nombre: escuela.nombre,
    })),

    semestres: semestres.map((semestre) => ({
      id: semestre.id,
      codigo: semestre.codigo,
    })),

    cursos: cursos.map((curso) => ({
      id: curso.id,
      escuela_id: curso.escuela_id,
      nombre: curso.nombre,
      ciclo: curso.ciclo,
    })),

    cursosSemestre: cursosSemestre.map((registro) => ({
      id: registro.id,
      curso_id: registro.curso_id,
      semestre_id: registro.semestre_id,
    })),
  };
}
