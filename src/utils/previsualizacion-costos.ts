import { TRAMOS_CREDITOS } from "../types/tarifario.ts";

import type {
  ImporteEconomico,
  CostoCursoResumen,
  CostoCursoDetalle,
  ComponenteCursoDetalle,
  MaterialConfiguracionIndividual,
  MaterialConfiguracionMasiva,
  ConfigurarMaterialMasivoInput,
  CursoPrevisualizacionMasiva,
  PrevisualizacionCostosPorTramo,
} from "../types/costo-curso.ts";

import {
  validarUUIDCostoCurso,
  obtenerTramoCreditoCostoCurso,
  validarCantidadComponente,
  normalizarImporteEconomico,
  normalizarMontoUnitarioCosto,
  calcularSubtotalComponenteCosto,
  calcularCostoRealCurso,
  sumarCostosEconomicos,
  validarMaterialesConfiguracionMasiva,
} from "./costos-curso.ts";

import { calcularIndicadoresCostosCursos } from "./indicadores-costos.ts";

// ======================================================
// CONSTRUIR MATERIALES PARA EL FORMULARIO INDIVIDUAL
// ======================================================

export function construirMaterialesConfiguracionIndividual(
  detalle: CostoCursoDetalle,
): MaterialConfiguracionIndividual[] {
  if (!detalle.tarifario || !detalle.tramo) {
    return [];
  }

  if (
    detalle.tarifario.id !== detalle.tarifario_id ||
    obtenerTramoCreditoCostoCurso(detalle.creditos) !== detalle.tramo
  ) {
    throw new Error(
      "La configuración tarifaria del curso " + "es inconsistente.",
    );
  }

  const materiales: MaterialConfiguracionIndividual[] = [];

  const componentesPorResponsabilidad = new Map<
    string,
    ComponenteCursoDetalle
  >();

  const responsabilidadesProcesadas = new Set<string>();

  for (const componente of detalle.componentes) {
    if (componente.curso_semestre_id !== detalle.curso_semestre_id) {
      throw new Error(
        "Se encontró un componente " + "perteneciente a otro curso.",
      );
    }

    if (componentesPorResponsabilidad.has(componente.responsabilidad_id)) {
      throw new Error(
        "El curso contiene componentes " +
          "duplicados para una responsabilidad.",
      );
    }

    componentesPorResponsabilidad.set(
      componente.responsabilidad_id,

      componente,
    );
  }

  for (const tarifa of detalle.tarifas_disponibles) {
    if (
      tarifa.tarifario_id !== detalle.tarifario.id ||
      tarifa.tramo !== detalle.tramo
    ) {
      throw new Error(
        "Se encontró una tarifa incompatible " +
          "con la configuración del curso.",
      );
    }

    if (responsabilidadesProcesadas.has(tarifa.responsabilidad_id)) {
      throw new Error(
        "Se encontraron tarifas duplicadas " + "para un mismo material.",
      );
    }

    const componente = componentesPorResponsabilidad.get(
      tarifa.responsabilidad_id,
    );

    if (
      componente &&
      (componente.tarifa_id !== tarifa.tarifa_id ||
        componente.tramo !== detalle.tramo)
    ) {
      throw new Error(
        "La tarifa del componente histórico " +
          "no coincide con el tarifario del curso.",
      );
    }

    const cantidadReferencia = validarCantidadComponente(
      tarifa.cantidad_referencia,
    );

    const cantidad = validarCantidadComponente(
      componente ? componente.cantidad : cantidadReferencia,
    );

    const montoUnitario = normalizarMontoUnitarioCosto(
      componente ? componente.monto_unitario : tarifa.monto_unitario,
    );

    const seleccionado = Boolean(componente);

    materiales.push({
      responsabilidad_id: tarifa.responsabilidad_id,

      responsabilidad_nombre: tarifa.responsabilidad_nombre,

      tarifa_id: tarifa.tarifa_id,

      seleccionado,

      cantidad_referencia: cantidadReferencia,

      cantidad,

      monto_unitario: montoUnitario,

      subtotal: seleccionado
        ? calcularSubtotalComponenteCosto(
            montoUnitario,

            cantidad,
          )
        : "0.00",

      componente_id: componente?.id ?? null,

      protegido: Boolean(
        componente?.protegido ||
        componente?.tiene_trabajos_realizados ||
        (componente?.cantidad_trabajos_realizados ?? 0) > 0,
      ),

      cantidad_trabajos_realizados:
        componente?.cantidad_trabajos_realizados ?? 0,
    });

    responsabilidadesProcesadas.add(tarifa.responsabilidad_id);
  }

  // No ocultar componentes historicos.

  for (const componente of detalle.componentes) {
    if (!responsabilidadesProcesadas.has(componente.responsabilidad_id)) {
      throw new Error(
        `El material ${componente.responsabilidad_nombre} ` +
          "pertenece a una configuración histórica " +
          "que requiere revisión antes de editarse.",
      );
    }
  }

  return materiales.sort((a, b) =>
    a.responsabilidad_nombre.localeCompare(
      b.responsabilidad_nombre,

      "es",

      { sensitivity: "base" },
    ),
  );
}

// ======================================================
// CALCULAR COSTO ESTIMADO DE UN CURSO MASIVO
// ======================================================

export function calcularCostoEstimadoCursoMasivo(
  curso: CostoCursoResumen,

  materialesSeleccionados: readonly ConfigurarMaterialMasivoInput[],

  materialesDisponibles: readonly MaterialConfiguracionMasiva[],
): CursoPrevisualizacionMasiva {
  calcularIndicadoresCostosCursos([curso]);

  if (curso.estado_economico !== "sin_configurar") {
    throw new Error(
      `El curso ${curso.curso_nombre} ` +
        "ya cuenta con configuración económica.",
    );
  }

  const tramo = obtenerTramoCreditoCostoCurso(curso.creditos);

  if (curso.tramo !== tramo || !curso.tarifario_id) {
    throw new Error(
      `El curso ${curso.curso_nombre} ` +
        "no tiene una configuración tarifaria válida.",
    );
  }

  const seleccion = validarMaterialesConfiguracionMasiva(
    materialesSeleccionados,
  );

  const mapaMateriales = new Map<string, MaterialConfiguracionMasiva>();

  for (const material of materialesDisponibles) {
    if (mapaMateriales.has(material.responsabilidad_id)) {
      throw new Error("El catálogo contiene materiales duplicados.");
    }

    mapaMateriales.set(
      material.responsabilidad_id,

      material,
    );
  }

  const componentes: {
    cantidad: number;

    monto_unitario: ImporteEconomico;
  }[] = [];

  for (const materialSeleccionado of seleccion) {
    const material = mapaMateriales.get(
      materialSeleccionado.responsabilidad_id,
    );

    if (!material) {
      throw new Error(
        "Uno de los materiales seleccionados " +
          "no pertenece al catálogo económico disponible.",
      );
    }

    const tarifa = material.tarifas[tramo];

    if (!tarifa) {
      throw new Error(
        `No existe una tarifa para el material ` +
          `${material.responsabilidad_nombre} ` +
          `en el tramo ${tramo}.`,
      );
    }

    if (
      tarifa.tarifario_id !== curso.tarifario_id ||
      tarifa.tramo !== tramo ||
      tarifa.responsabilidad_id !== material.responsabilidad_id
    ) {
      throw new Error(
        "Se encontró una tarifa incompatible " + "con el curso seleccionado.",
      );
    }

    const cantidad =
      materialSeleccionado.cantidad === null
        ? validarCantidadComponente(tarifa.cantidad_referencia)
        : validarCantidadComponente(materialSeleccionado.cantidad);

    componentes.push({
      cantidad,

      monto_unitario: normalizarMontoUnitarioCosto(tarifa.monto_unitario),
    });
  }

  return {
    curso_semestre_id: curso.curso_semestre_id,

    curso_nombre: curso.curso_nombre,

    creditos: curso.creditos,

    tramo,

    cantidad_componentes: componentes.length,

    costo_estimado: calcularCostoRealCurso(componentes),
  };
}

// ======================================================
// CALCULAR PREVISUALIZACION CONSOLIDADA POR TRAMO
// ======================================================

export function calcularPrevisualizacionCostosPorTramo(
  cursos: readonly CursoPrevisualizacionMasiva[],
): PrevisualizacionCostosPorTramo[] {
  const identificadores = new Set<string>();

  for (const curso of cursos) {
    const id = validarUUIDCostoCurso(
      curso.curso_semestre_id,

      "Curso por semestre",
    );

    if (identificadores.has(id)) {
      throw new Error("La previsualización contiene cursos duplicados.");
    }

    identificadores.add(id);

    if (obtenerTramoCreditoCostoCurso(curso.creditos) !== curso.tramo) {
      throw new Error("La previsualización contiene un tramo inválido.");
    }

    validarCantidadComponente(curso.cantidad_componentes);

    normalizarImporteEconomico(curso.costo_estimado);
  }

  return TRAMOS_CREDITOS.map((tramo) => {
    const cursosTramo = cursos.filter((curso) => curso.tramo === tramo);

    const cantidadComponentes = cursosTramo.reduce(
      (total, curso) => total + curso.cantidad_componentes,

      0,
    );

    if (!Number.isSafeInteger(cantidadComponentes)) {
      throw new Error(
        "La cantidad consolidada de componentes " +
          "supera el límite numérico permitido.",
      );
    }

    return {
      tramo,

      cantidad_cursos: cursosTramo.length,

      cantidad_componentes: cantidadComponentes,

      costo_estimado: sumarCostosEconomicos(
        cursosTramo.map((curso) => curso.costo_estimado),
      ),
    };
  });
}
