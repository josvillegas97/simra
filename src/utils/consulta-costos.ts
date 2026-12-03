import type {
  CursoCostoConsulta,
  CursoCostoFiltrado,
  FiltrosConsultaCostos,
  IndicadoresConsultaCostos,
} from "../types/costo-curso.ts";

import { sumarCostosEconomicos } from "./costos-curso.ts";

function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

// ======================================================
// FILTRAR CURSOS Y MATERIALES
// ======================================================

export function filtrarConsultaCostos(
  cursos: readonly CursoCostoConsulta[],
  filtros: FiltrosConsultaCostos = {},
): CursoCostoFiltrado[] {
  const resultado: CursoCostoFiltrado[] = [];

  const busqueda = normalizar(filtros.busqueda ?? "");

  for (const curso of cursos) {
    if (filtros.semestre_id && curso.semestre_id !== filtros.semestre_id)
      continue;

    if (filtros.facultad_id && curso.facultad_id !== filtros.facultad_id)
      continue;

    if (filtros.escuela_id && curso.escuela_id !== filtros.escuela_id) continue;

    if (filtros.ciclo !== undefined && curso.ciclo !== filtros.ciclo) continue;

    if (filtros.tramo && curso.tramo !== filtros.tramo) continue;

    if (filtros.estado && curso.estado_valorizacion !== filtros.estado)
      continue;

    const texto = normalizar(
      [
        curso.curso_nombre,
        curso.facultad_nombre,
        curso.escuela_nombre,
        curso.semestre_codigo,
        curso.tarifario_nombre ?? "",
        ...curso.materiales.map(
          (material) =>
            `${material.docente_nombre} ${material.responsabilidad_nombre}`,
        ),
      ].join(" "),
    );

    if (busqueda && !texto.includes(busqueda)) continue;

    const materiales = curso.materiales.filter((material) => {
      if (filtros.docente_id && material.docente_id !== filtros.docente_id)
        return false;

      if (
        filtros.responsabilidad_id &&
        material.responsabilidad_id !== filtros.responsabilidad_id
      )
        return false;

      return true;
    });

    const tieneFiltroMaterial =
      !!filtros.docente_id || !!filtros.responsabilidad_id;

    if (tieneFiltroMaterial && materiales.length === 0) continue;

    const costoFiltrado =
      curso.costo_real === null
        ? null
        : sumarCostosEconomicos(
            materiales.map((material) => material.subtotal!),
          );

    resultado.push({
      curso,
      materiales,
      costo_filtrado: costoFiltrado,
    });
  }

  return resultado;
}

// ======================================================
// INDICADORES CONSOLIDADOS
// ======================================================

export function calcularIndicadoresConsultaCostos(
  resultados: readonly CursoCostoFiltrado[],
): IndicadoresConsultaCostos {
  const docentes = new Set<string>();

  let totalMateriales = 0;

  for (const resultado of resultados) {
    totalMateriales += resultado.materiales.length;

    for (const material of resultado.materiales) {
      docentes.add(material.docente_id);
    }
  }

  return {
    total_cursos: resultados.length,

    cursos_valorizados: resultados.filter(
      ({ curso }) => curso.estado_valorizacion === "valorizado",
    ).length,

    cursos_sin_asignaciones: resultados.filter(
      ({ curso }) => curso.estado_valorizacion === "sin_asignaciones",
    ).length,

    cursos_pendientes: resultados.filter(
      ({ curso }) => curso.estado_valorizacion === "pendiente_tarifario",
    ).length,

    cursos_inconsistentes: resultados.filter(
      ({ curso }) => curso.estado_valorizacion === "inconsistente",
    ).length,

    total_materiales: totalMateriales,

    total_docentes: docentes.size,

    costo_total: sumarCostosEconomicos(
      resultados.flatMap((resultado) =>
        resultado.costo_filtrado === null ? [] : [resultado.costo_filtrado],
      ),
    ),
  };
}
