import { TRAMOS_CREDITOS } from "../types/tarifario.ts";

import type {
  CostoCursoResumen,
  FiltrosCostosCursos,
  IndicadoresCostosCursos,
  ResumenCostosPorTramo,
  ImporteEconomico,
} from "../types/costo-curso.ts";

import {
  validarUUIDCostoCurso,
  normalizarImporteEconomico,
  sumarCostosEconomicos,
} from "./costos-curso.ts";

// ======================================================
// NORMALIZAR TEXTO PARA BUSQUEDAS
// ======================================================

function normalizarBusquedaCosto(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("es")
    .trim();
}

// ======================================================
// APLICAR FILTROS A LOS COSTOS DE CURSOS
// ======================================================

export function filtrarCostosCursos(
  cursos: readonly CostoCursoResumen[],

  filtros: FiltrosCostosCursos = {},
): CostoCursoResumen[] {
  const busqueda = normalizarBusquedaCosto(filtros.busqueda ?? "");

  return cursos.filter((curso) => {
    if (filtros.semestre_id && curso.semestre_id !== filtros.semestre_id) {
      return false;
    }

    if (filtros.facultad_id && curso.facultad_id !== filtros.facultad_id) {
      return false;
    }

    if (filtros.escuela_id && curso.escuela_id !== filtros.escuela_id) {
      return false;
    }

    if (filtros.ciclo !== undefined && curso.ciclo !== filtros.ciclo) {
      return false;
    }

    if (filtros.tramo && curso.tramo !== filtros.tramo) {
      return false;
    }

    if (
      filtros.estado_economico &&
      filtros.estado_economico !== "todos" &&
      curso.estado_economico !== filtros.estado_economico
    ) {
      return false;
    }

    if (busqueda) {
      const contenido = normalizarBusquedaCosto(
        [
          curso.curso_nombre,
          curso.facultad_nombre,
          curso.escuela_nombre,
          curso.semestre_codigo,
          curso.tarifario_nombre ?? "",
        ].join(" "),
      );

      if (!contenido.includes(busqueda)) {
        return false;
      }
    }

    return true;
  });
}

// ======================================================
// VALIDAR CONSISTENCIA DEL RESUMEN ECONOMICO
// ======================================================

function validarResumenEconomicoCurso(curso: CostoCursoResumen): void {
  if (
    !Number.isSafeInteger(curso.cantidad_componentes) ||
    curso.cantidad_componentes < 0
  ) {
    throw new Error(
      `Cantidad de componentes inválida ` +
        `en el curso ${curso.curso_nombre}.`,
    );
  }

  if (
    !Number.isSafeInteger(curso.cantidad_componentes_protegidos) ||
    curso.cantidad_componentes_protegidos < 0 ||
    curso.cantidad_componentes_protegidos > curso.cantidad_componentes
  ) {
    throw new Error(
      `Cantidad de componentes protegidos ` +
        `inválida en el curso ${curso.curso_nombre}.`,
    );
  }

  const estadoEsperado =
    curso.cantidad_componentes > 0 ? "configurado" : "sin_configurar";

  if (curso.estado_economico !== estadoEsperado) {
    throw new Error(
      `Estado económico inconsistente ` + `en el curso ${curso.curso_nombre}.`,
    );
  }

  const costoReal = normalizarImporteEconomico(curso.costo_real);

  if (curso.cantidad_componentes === 0 && costoReal !== "0.00") {
    throw new Error(
      `El curso ${curso.curso_nombre} ` +
        "no tiene componentes, pero presenta " +
        "un costo económico registrado.",
    );
  }
}

// ======================================================
// CALCULAR INDICADORES ECONOMICOS GENERALES
// ======================================================

export function calcularIndicadoresCostosCursos(
  cursos: readonly CostoCursoResumen[],
): IndicadoresCostosCursos {
  const identificadores = new Set<string>();

  const importes: ImporteEconomico[] = [];

  let cursosConfigurados = 0;
  let cursosSinConfigurar = 0;

  let totalComponentes = 0;
  let totalComponentesProtegidos = 0;

  for (const curso of cursos) {
    const id = validarUUIDCostoCurso(
      curso.curso_semestre_id,

      "Curso por semestre",
    );

    if (identificadores.has(id)) {
      throw new Error(
        `El curso ${curso.curso_nombre} ` +
          "está duplicado en el resumen económico.",
      );
    }

    identificadores.add(id);

    validarResumenEconomicoCurso(curso);

    if (curso.estado_economico === "configurado") {
      cursosConfigurados++;
    } else {
      cursosSinConfigurar++;
    }

    totalComponentes += curso.cantidad_componentes;

    totalComponentesProtegidos += curso.cantidad_componentes_protegidos;

    if (
      !Number.isSafeInteger(totalComponentes) ||
      !Number.isSafeInteger(totalComponentesProtegidos)
    ) {
      throw new Error(
        "La cantidad consolidada de componentes " +
          "supera el límite numérico permitido.",
      );
    }

    importes.push(curso.costo_real);
  }

  return {
    total_cursos: cursos.length,

    cursos_configurados: cursosConfigurados,

    cursos_sin_configurar: cursosSinConfigurar,

    total_componentes: totalComponentes,

    total_componentes_protegidos: totalComponentesProtegidos,

    costo_total: sumarCostosEconomicos(importes),
  };
}

// ======================================================
// CALCULAR RESUMEN ECONOMICO POR TRAMO
// ======================================================

export function calcularResumenCostosPorTramo(
  cursos: readonly CostoCursoResumen[],
): ResumenCostosPorTramo[] {
  calcularIndicadoresCostosCursos(cursos);

  return TRAMOS_CREDITOS.map((tramo) => {
    const cursosTramo = cursos.filter((curso) => curso.tramo === tramo);

    const indicadores = calcularIndicadoresCostosCursos(cursosTramo);

    return {
      tramo,

      total_cursos: indicadores.total_cursos,

      cursos_configurados: indicadores.cursos_configurados,

      cursos_sin_configurar: indicadores.cursos_sin_configurar,

      total_componentes: indicadores.total_componentes,

      costo_total: indicadores.costo_total,
    };
  });
}

// ======================================================
// IDENTIFICAR CURSOS SIN TRAMO TARIFARIO VALIDO
// ======================================================

export function listarCursosSinTramoEconomico(
  cursos: readonly CostoCursoResumen[],
): CostoCursoResumen[] {
  return cursos.filter((curso) => curso.tramo === null);
}

// ======================================================
// IDENTIFICAR CURSOS SIN TARIFARIO ASOCIADO
// ======================================================

export function listarCursosSinTarifarioEconomico(
  cursos: readonly CostoCursoResumen[],
): CostoCursoResumen[] {
  return cursos.filter((curso) => curso.tarifario_id === null);
}

// ======================================================
// IDENTIFICAR CURSOS PENDIENTES DE CONFIGURACION
// ======================================================

export function listarCursosPendientesConfiguracion(
  cursos: readonly CostoCursoResumen[],
): CostoCursoResumen[] {
  return cursos.filter((curso) => curso.estado_economico === "sin_configurar");
}

// ======================================================
// IDENTIFICAR CURSOS POTENCIALMENTE ELEGIBLES
// PARA CONFIGURACION MASIVA
// ======================================================

export function listarCursosElegiblesConfiguracionMasiva(
  cursos: readonly CostoCursoResumen[],

  semestreId: string,

  tarifarioId: string,
): CostoCursoResumen[] {
  const semestre = validarUUIDCostoCurso(
    semestreId,

    "Semestre",
  );

  const tarifario = validarUUIDCostoCurso(
    tarifarioId,

    "Tarifario",
  );

  calcularIndicadoresCostosCursos(cursos);

  return cursos.filter(
    (curso) =>
      curso.semestre_id === semestre &&
      curso.tarifario_id === tarifario &&
      curso.tramo !== null &&
      curso.estado_economico === "sin_configurar",
  );
}
