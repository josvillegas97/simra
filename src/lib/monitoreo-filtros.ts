// =====================================================
// SIMRA - MONITOREO ACADEMICO
// ETAPA 31.4.4 - FILTROS ACADEMICOS
// MIGRACION 051
// =====================================================

import type { UUID } from "../types/monitoreo.ts";

// =====================================================
// 1. TIPOS PARA FILTROS ACADEMICOS
// =====================================================

export interface FacultadFiltroMonitoreo {
  id: UUID;
  nombre: string;
}

export interface EscuelaFiltroMonitoreo {
  id: UUID;
  facultad_id: UUID;
  nombre: string;
}

export interface SemestreFiltroMonitoreo {
  id: UUID;
  codigo: string;
}

export interface CursoFiltroMonitoreo {
  id: UUID;
  escuela_id: UUID;
  nombre: string;
  codigo?: string | null;
  ciclo?: number | string | null;
}

export interface CursoSemestreFiltroMonitoreo {
  id: UUID;
  curso_id: UUID;
  semestre_id: UUID;
}

// =====================================================
// 2. CATALOGOS ACADEMICOS
// =====================================================

export interface CatalogosFiltrosMonitoreo {
  facultades: FacultadFiltroMonitoreo[];
  escuelas: EscuelaFiltroMonitoreo[];
  semestres: SemestreFiltroMonitoreo[];
  cursos: CursoFiltroMonitoreo[];
  cursosSemestre: CursoSemestreFiltroMonitoreo[];
}

// =====================================================
// 3. ESTADO DE LOS FILTROS
// =====================================================

export interface FiltrosAcademicosMonitoreo {
  semestre_id: UUID | "";
  facultad_id: UUID | "";
  escuela_id: UUID | "";
  ciclo: string;
  curso_semestre_id: UUID | "";
}

export type CampoFiltroAcademico = keyof FiltrosAcademicosMonitoreo;

export function crearFiltrosAcademicosVacios(): FiltrosAcademicosMonitoreo {
  return {
    semestre_id: "",
    facultad_id: "",
    escuela_id: "",
    ciclo: "",
    curso_semestre_id: "",
  };
}

// =====================================================
// 4. OPCIONES DE SELECCION
// =====================================================

export interface OpcionFiltroMonitoreo {
  id: UUID;
  etiqueta: string;
}

export interface OpcionCursoMonitoreo extends OpcionFiltroMonitoreo {
  curso_id: UUID;
  semestre_id: UUID;
  escuela_id: UUID;
  facultad_id: UUID;
  codigo: string | null;
  ciclo: number | string | null;
}

export interface OpcionesFiltrosMonitoreo {
  semestres: OpcionFiltroMonitoreo[];
  facultades: OpcionFiltroMonitoreo[];
  escuelas: OpcionFiltroMonitoreo[];
  ciclos: OpcionFiltroMonitoreo[];
  cursos: OpcionCursoMonitoreo[];
}

// =====================================================
// 5. ORDENAMIENTO Y BUSQUEDA
// =====================================================

const comparador = new Intl.Collator("es", {
  sensitivity: "base",
  numeric: true,
});

export function normalizarBusquedaMonitoreo(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

function ordenarOpciones<T extends OpcionFiltroMonitoreo>(
  opciones: readonly T[],
): T[] {
  return [...opciones].sort(
    (a, b) =>
      comparador.compare(a.etiqueta, b.etiqueta) ||
      comparador.compare(a.id, b.id),
  );
}

// =====================================================
// 6. CONSTRUIR OPCIONES DE CURSOS
// =====================================================

export function construirOpcionesCursosMonitoreo(
  catalogos: CatalogosFiltrosMonitoreo,
): OpcionCursoMonitoreo[] {
  const cursos = new Map(catalogos.cursos.map((curso) => [curso.id, curso]));

  const escuelas = new Map(
    catalogos.escuelas.map((escuela) => [escuela.id, escuela]),
  );

  const facultades = new Set(
    catalogos.facultades.map((facultad) => facultad.id),
  );

  const semestres = new Set(catalogos.semestres.map((semestre) => semestre.id));

  const encontrados = new Set<UUID>();

  const resultado: OpcionCursoMonitoreo[] = [];

  for (const registro of catalogos.cursosSemestre) {
    if (encontrados.has(registro.id)) {
      continue;
    }

    const curso = cursos.get(registro.curso_id);

    if (!curso) {
      continue;
    }

    const escuela = escuelas.get(curso.escuela_id);

    if (!escuela) {
      continue;
    }

    if (!facultades.has(escuela.facultad_id)) {
      continue;
    }

    if (!semestres.has(registro.semestre_id)) {
      continue;
    }

    const partes: string[] = [];

    if (curso.codigo?.trim()) {
      partes.push(curso.codigo.trim());
    }

    partes.push(curso.nombre);

    if (
      curso.ciclo !== null &&
      curso.ciclo !== undefined &&
      curso.ciclo !== ""
    ) {
      partes.push(`Ciclo ${curso.ciclo}`);
    }

    resultado.push({
      id: registro.id,
      etiqueta: partes.join(" - "),
      curso_id: curso.id,
      semestre_id: registro.semestre_id,
      escuela_id: escuela.id,
      facultad_id: escuela.facultad_id,
      codigo: curso.codigo ?? null,
      ciclo: curso.ciclo ?? null,
    });

    encontrados.add(registro.id);
  }

  return ordenarOpciones(resultado);
}

// =====================================================
// 6.1. NORMALIZAR CICLO CURRICULAR
// =====================================================

function normalizarCicloCurricular(
  ciclo: number | string | null | undefined,
): string {
  if (ciclo === null || ciclo === undefined) {
    return "";
  }

  return String(ciclo).trim();
}

// =====================================================
// 7. FILTRAR CURSOS ACADEMICOS
// =====================================================

export function filtrarCursosMonitoreo(
  cursos: readonly OpcionCursoMonitoreo[],
  filtros: FiltrosAcademicosMonitoreo,
): OpcionCursoMonitoreo[] {
  // El semestre es obligatorio.

  if (!filtros.semestre_id) {
    return [];
  }

  return ordenarOpciones(
    cursos.filter((curso) => {
      if (curso.semestre_id !== filtros.semestre_id) {
        return false;
      }

      if (filtros.facultad_id && curso.facultad_id !== filtros.facultad_id) {
        return false;
      }

      if (filtros.escuela_id && curso.escuela_id !== filtros.escuela_id) {
        return false;
      }

      if (
        filtros.ciclo &&
        normalizarCicloCurricular(curso.ciclo) !== filtros.ciclo
      ) {
        return false;
      }

      return true;
    }),
  );
}

// =====================================================
// 8. BUSCAR CURSOS POR TEXTO
// =====================================================

export function buscarCursosMonitoreo(
  cursos: readonly OpcionCursoMonitoreo[],
  busqueda: string,
): OpcionCursoMonitoreo[] {
  const texto = normalizarBusquedaMonitoreo(busqueda);

  if (!texto) {
    return ordenarOpciones(cursos);
  }

  const palabras = texto.split(" ");

  return ordenarOpciones(
    cursos.filter((curso) => {
      const contenido = normalizarBusquedaMonitoreo(curso.etiqueta);

      return palabras.every((palabra) => contenido.includes(palabra));
    }),
  );
}

// =====================================================
// 9. OBTENER OPCIONES DEPENDIENTES
// =====================================================

export function obtenerOpcionesFiltrosMonitoreo(
  catalogos: CatalogosFiltrosMonitoreo,
  filtros: FiltrosAcademicosMonitoreo,
): OpcionesFiltrosMonitoreo {
  const cursos = construirOpcionesCursosMonitoreo(catalogos);

  const cursosSemestre = cursos.filter(
    (curso) => curso.semestre_id === filtros.semestre_id,
  );

  const facultadesDisponibles = new Set(
    cursosSemestre.map((curso) => curso.facultad_id),
  );

  const escuelasDisponibles = new Set(
    cursosSemestre
      .filter(
        (curso) =>
          !filtros.facultad_id || curso.facultad_id === filtros.facultad_id,
      )
      .map((curso) => curso.escuela_id),
  );

  const cursosParaCiclos = filtrarCursosMonitoreo(cursos, {
    ...filtros,
    ciclo: "",
    curso_semestre_id: "",
  });

  const ciclosDisponibles = Array.from(
    new Set(
      cursosParaCiclos
        .map((curso) => normalizarCicloCurricular(curso.ciclo))
        .filter((ciclo) => ciclo !== ""),
    ),
  );

  return {
    semestres: ordenarOpciones(
      catalogos.semestres.map((semestre) => ({
        id: semestre.id,
        etiqueta: semestre.codigo,
      })),
    ),

    facultades: ordenarOpciones(
      catalogos.facultades
        .filter((facultad) => facultadesDisponibles.has(facultad.id))
        .map((facultad) => ({
          id: facultad.id,
          etiqueta: facultad.nombre,
        })),
    ),

    escuelas: ordenarOpciones(
      catalogos.escuelas
        .filter((escuela) => escuelasDisponibles.has(escuela.id))
        .map((escuela) => ({
          id: escuela.id,
          etiqueta: escuela.nombre,
        })),
    ),

    ciclos: ordenarOpciones(
      ciclosDisponibles.map((ciclo) => ({
        id: ciclo,
        etiqueta: `Ciclo ${ciclo}`,
      })),
    ),

    cursos: filtrarCursosMonitoreo(cursos, filtros),
  };
}

// =====================================================
// 10. VALIDAR Y NORMALIZAR FILTROS
// =====================================================

export function normalizarFiltrosAcademicos(
  catalogos: CatalogosFiltrosMonitoreo,
  filtros: FiltrosAcademicosMonitoreo,
): FiltrosAcademicosMonitoreo {
  const resultado: FiltrosAcademicosMonitoreo = {
    ...crearFiltrosAcademicosVacios(),
    ...filtros,
  };

  resultado.ciclo = normalizarCicloCurricular(resultado.ciclo);

  const semestreValido = catalogos.semestres.some(
    (semestre) => semestre.id === resultado.semestre_id,
  );

  if (!semestreValido) {
    return crearFiltrosAcademicosVacios();
  }

  let opciones = obtenerOpcionesFiltrosMonitoreo(catalogos, resultado);

  if (
    resultado.facultad_id &&
    !opciones.facultades.some(
      (facultad) => facultad.id === resultado.facultad_id,
    )
  ) {
    resultado.facultad_id = "";
    resultado.escuela_id = "";
    resultado.ciclo = "";
    resultado.curso_semestre_id = "";
  }

  opciones = obtenerOpcionesFiltrosMonitoreo(catalogos, resultado);

  if (
    resultado.escuela_id &&
    !opciones.escuelas.some((escuela) => escuela.id === resultado.escuela_id)
  ) {
    resultado.escuela_id = "";
    resultado.ciclo = "";
    resultado.curso_semestre_id = "";
  }

  opciones = obtenerOpcionesFiltrosMonitoreo(catalogos, resultado);

  if (
    resultado.ciclo &&
    !opciones.ciclos.some((ciclo) => ciclo.id === resultado.ciclo)
  ) {
    resultado.ciclo = "";
    resultado.curso_semestre_id = "";
  }

  opciones = obtenerOpcionesFiltrosMonitoreo(catalogos, resultado);

  if (
    resultado.curso_semestre_id &&
    !opciones.cursos.some((curso) => curso.id === resultado.curso_semestre_id)
  ) {
    resultado.curso_semestre_id = "";
  }

  return resultado;
}

// =====================================================
// 11. ACTUALIZAR FILTROS DEPENDIENTES
// =====================================================

export function actualizarFiltroAcademico(
  catalogos: CatalogosFiltrosMonitoreo,
  filtros: FiltrosAcademicosMonitoreo,
  campo: CampoFiltroAcademico,
  valor: string,
): FiltrosAcademicosMonitoreo {
  const resultado = {
    ...crearFiltrosAcademicosVacios(),
    ...filtros,
  };

  if (resultado[campo] === valor) {
    return normalizarFiltrosAcademicos(catalogos, resultado);
  }

  switch (campo) {
    case "semestre_id":
      resultado.semestre_id = valor;
      resultado.facultad_id = "";
      resultado.escuela_id = "";
      resultado.ciclo = "";
      resultado.curso_semestre_id = "";
      break;

    case "facultad_id":
      resultado.facultad_id = valor;
      resultado.escuela_id = "";
      resultado.ciclo = "";
      resultado.curso_semestre_id = "";
      break;

    case "escuela_id":
      resultado.escuela_id = valor;
      resultado.ciclo = "";
      resultado.curso_semestre_id = "";
      break;

    case "ciclo":
      resultado.ciclo = valor;
      break;

    case "curso_semestre_id":
      resultado.curso_semestre_id = valor;
      break;
  }

  return normalizarFiltrosAcademicos(catalogos, resultado);
}

// =====================================================
// 12. OBTENER CURSO SELECCIONADO
// =====================================================

export function obtenerCursoSeleccionadoMonitoreo(
  catalogos: CatalogosFiltrosMonitoreo,
  filtros: FiltrosAcademicosMonitoreo,
): OpcionCursoMonitoreo | null {
  const normalizados = normalizarFiltrosAcademicos(catalogos, filtros);

  if (!normalizados.curso_semestre_id) {
    return null;
  }

  const opciones = obtenerOpcionesFiltrosMonitoreo(catalogos, normalizados);

  return (
    opciones.cursos.find(
      (curso) => curso.id === normalizados.curso_semestre_id,
    ) ?? null
  );
}

// =====================================================
// 13. DISPONIBILIDAD DE CONSULTA
// =====================================================

export function puedeConsultarCursoMonitoreo(
  catalogos: CatalogosFiltrosMonitoreo,
  filtros: FiltrosAcademicosMonitoreo,
): boolean {
  return obtenerCursoSeleccionadoMonitoreo(catalogos, filtros) !== null;
}
