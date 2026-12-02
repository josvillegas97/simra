import type { TramoCredito } from "../types/tarifario.ts";

import {
  LIMITE_CURSOS_CONFIGURACION_MASIVA,
  type ImporteEconomico,
  type ResultadoGuardarCostoCurso,
  type ResultadoConfigurarCostosCursosMasivo,
  type CursoOmitidoConfiguracionMasiva,
} from "../types/costo-curso.ts";

import {
  validarUUIDCostoCurso,
  validarObjetoCosto,
  obtenerTramoCreditoCostoCurso,
  normalizarImporteEconomico,
  sumarCostosEconomicos,
} from "./costos-curso.ts";

import { solesACentimos } from "./moneda.ts";

// ======================================================
// VALIDAR CONTADORES DEVUELTOS POR LAS RPC
// ======================================================

function validarContadorResultadoCosto(valor: unknown, campo: string): number {
  if (typeof valor !== "number" || !Number.isSafeInteger(valor) || valor < 0) {
    throw new Error(`Resultado económico inválido: ${campo}.`);
  }

  return valor;
}

// ======================================================
// VALIDAR TRAMO DEVUELTO POR LAS RPC
// ======================================================

function validarTramoResultadoCosto(valor: unknown): TramoCredito {
  if (valor !== "hasta_2" && valor !== "3_a_5" && valor !== "6_o_mas") {
    throw new Error("La operación devolvió un tramo " + "tarifario inválido.");
  }

  return valor;
}

// ======================================================
// VALIDAR IMPORTE DEVUELTO POR LAS RPC
// ======================================================

function validarImporteResultadoCosto(
  valor: unknown,
  campo: string,
): ImporteEconomico {
  if (typeof valor !== "string" || !/^\d+\.\d{2}$/.test(valor)) {
    throw new Error(`Importe económico inválido: ${campo}.`);
  }

  return normalizarImporteEconomico(valor);
}

// ======================================================
// VALIDAR RESPUESTA DE LA RPC INDIVIDUAL
// ======================================================

export function validarResultadoGuardarCostoCurso(
  datos: unknown,
): ResultadoGuardarCostoCurso {
  const resultado = validarObjetoCosto(
    datos,
    "Resultado de configuración económica",
  );

  const cursoSemestreId = validarUUIDCostoCurso(
    resultado.curso_semestre_id,
    "Curso por semestre",
  );

  const semestreId = validarUUIDCostoCurso(resultado.semestre_id, "Semestre");

  const tarifarioId = validarUUIDCostoCurso(
    resultado.tarifario_id,
    "Tarifario",
  );

  const creditos = resultado.creditos;

  if (typeof creditos !== "number") {
    throw new Error("La operación devolvió créditos inválidos.");
  }

  const tramo = validarTramoResultadoCosto(resultado.tramo);

  if (obtenerTramoCreditoCostoCurso(creditos) !== tramo) {
    throw new Error(
      "El tramo tarifario devuelto no coincide " +
        "con los créditos del curso.",
    );
  }

  const componentesInsertados = validarContadorResultadoCosto(
    resultado.componentes_insertados,
    "Componentes insertados",
  );

  const componentesActualizados = validarContadorResultadoCosto(
    resultado.componentes_actualizados,
    "Componentes actualizados",
  );

  const componentesEliminados = validarContadorResultadoCosto(
    resultado.componentes_eliminados,
    "Componentes eliminados",
  );

  const componentesConservados = validarContadorResultadoCosto(
    resultado.componentes_conservados,
    "Componentes conservados",
  );

  const totalComponentes = validarContadorResultadoCosto(
    resultado.total_componentes,
    "Total de componentes",
  );

  const totalEsperado =
    componentesInsertados + componentesActualizados + componentesConservados;

  if (
    !Number.isSafeInteger(totalEsperado) ||
    totalComponentes !== totalEsperado ||
    totalComponentes === 0
  ) {
    throw new Error(
      "El resultado contiene una cantidad " +
        "inconsistente de componentes económicos.",
    );
  }

  const costoTotal = validarImporteResultadoCosto(
    resultado.costo_total,
    "Costo económico total",
  );

  return {
    curso_semestre_id: cursoSemestreId,

    semestre_id: semestreId,

    tarifario_id: tarifarioId,

    creditos,

    tramo,

    componentes_insertados: componentesInsertados,

    componentes_actualizados: componentesActualizados,

    componentes_eliminados: componentesEliminados,

    componentes_conservados: componentesConservados,

    total_componentes: totalComponentes,

    costo_total: costoTotal,
  };
}

// ======================================================
// VALIDAR CURSO OMITIDO EN CONFIGURACION MASIVA
// ======================================================

function validarCursoOmitidoConfiguracionMasiva(
  datos: unknown,
): CursoOmitidoConfiguracionMasiva {
  const curso = validarObjetoCosto(datos, "Curso omitido");

  const cursoSemestreId = validarUUIDCostoCurso(
    curso.curso_semestre_id,
    "Curso por semestre",
  );

  if (curso.motivo !== "CURSO_YA_CONFIGURADO") {
    throw new Error(
      "La operación devolvió un motivo " + "de omisión desconocido.",
    );
  }

  return {
    curso_semestre_id: cursoSemestreId,

    motivo: "CURSO_YA_CONFIGURADO",
  };
}

// ======================================================
// VALIDAR RESULTADO DE LA RPC MASIVA
// ======================================================

export function validarResultadoConfigurarCostosCursosMasivo(
  datos: unknown,
): ResultadoConfigurarCostosCursosMasivo {
  const resultado = validarObjetoCosto(
    datos,
    "Resultado de configuración masiva",
  );

  // 1. Validar identificadores.

  const semestreId = validarUUIDCostoCurso(resultado.semestre_id, "Semestre");

  const tarifarioId = validarUUIDCostoCurso(
    resultado.tarifario_id,
    "Tarifario",
  );

  // 2. Validar contadores.

  const cursosSolicitados = validarContadorResultadoCosto(
    resultado.cursos_solicitados,
    "Cursos solicitados",
  );

  const cursosConfigurados = validarContadorResultadoCosto(
    resultado.cursos_configurados,
    "Cursos configurados",
  );

  const cursosOmitidos = validarContadorResultadoCosto(
    resultado.cursos_omitidos,
    "Cursos omitidos",
  );

  const totalComponentes = validarContadorResultadoCosto(
    resultado.total_componentes,
    "Total de componentes",
  );

  if (
    cursosSolicitados === 0 ||
    cursosSolicitados > LIMITE_CURSOS_CONFIGURACION_MASIVA
  ) {
    throw new Error(
      "La cantidad de cursos solicitados " +
        "devuelta por la operación no es válida.",
    );
  }

  if (cursosConfigurados + cursosOmitidos !== cursosSolicitados) {
    throw new Error(
      "Los cursos configurados y omitidos " +
        "no coinciden con los cursos solicitados.",
    );
  }

  // 3. Validar importe economico.

  const costoTotal = validarImporteResultadoCosto(
    resultado.costo_total,
    "Costo económico consolidado",
  );

  // 4. Validar estructuras de detalle.

  if (!Array.isArray(resultado.detalles)) {
    throw new Error(
      "La operación no devolvió una lista " + "válida de cursos configurados.",
    );
  }

  if (!Array.isArray(resultado.omitidos)) {
    throw new Error(
      "La operación no devolvió una lista " + "válida de cursos omitidos.",
    );
  }

  if (resultado.detalles.length !== cursosConfigurados) {
    throw new Error(
      "El detalle de cursos configurados " +
        "no coincide con el total informado.",
    );
  }

  if (resultado.omitidos.length !== cursosOmitidos) {
    throw new Error(
      "El detalle de cursos omitidos " + "no coincide con el total informado.",
    );
  }

  // 5. Validar resultados individuales.

  const detalles = resultado.detalles.map((detalle) =>
    validarResultadoGuardarCostoCurso(detalle),
  );

  const omitidos = resultado.omitidos.map((curso) =>
    validarCursoOmitidoConfiguracionMasiva(curso),
  );

  // 6. Verificar cursos configurados.

  const cursosProcesados = new Set<string>();

  let componentesCalculados = 0;

  for (const detalle of detalles) {
    if (
      detalle.semestre_id !== semestreId ||
      detalle.tarifario_id !== tarifarioId
    ) {
      throw new Error(
        "La operación contiene cursos asociados " +
          "a otro semestre o tarifario.",
      );
    }

    if (cursosProcesados.has(detalle.curso_semestre_id)) {
      throw new Error(
        "La operación contiene cursos " + "configurados duplicados.",
      );
    }

    if (
      detalle.componentes_actualizados !== 0 ||
      detalle.componentes_eliminados !== 0 ||
      detalle.componentes_conservados !== 0 ||
      detalle.componentes_insertados !== detalle.total_componentes
    ) {
      throw new Error(
        "La configuración masiva devolvió " +
          "modificaciones sobre componentes existentes.",
      );
    }

    cursosProcesados.add(detalle.curso_semestre_id);

    componentesCalculados += detalle.total_componentes;

    if (!Number.isSafeInteger(componentesCalculados)) {
      throw new Error(
        "La cantidad consolidada de componentes " +
          "supera el límite numérico permitido.",
      );
    }
  }

  // 7. Verificar cursos omitidos.

  for (const curso of omitidos) {
    if (cursosProcesados.has(curso.curso_semestre_id)) {
      throw new Error(
        "Un curso aparece más de una vez " +
          "en los resultados de la operación.",
      );
    }

    cursosProcesados.add(curso.curso_semestre_id);
  }

  if (cursosProcesados.size !== cursosSolicitados) {
    throw new Error(
      "La operación no contiene todos " + "los cursos procesados.",
    );
  }

  // 8. Verificar total de componentes.

  if (componentesCalculados !== totalComponentes) {
    throw new Error(
      "La cantidad consolidada de componentes " +
        "no coincide con los resultados individuales.",
    );
  }

  // 9. Verificar costo total exacto.

  const costoCalculado = sumarCostosEconomicos(
    detalles.map((detalle) => detalle.costo_total),
  );

  if (solesACentimos(costoCalculado) !== solesACentimos(costoTotal)) {
    throw new Error(
      "El costo consolidado no coincide " +
        "con la suma de los costos individuales.",
    );
  }

  // 10. Devolver resultado validado.

  return {
    semestre_id: semestreId,

    tarifario_id: tarifarioId,

    cursos_solicitados: cursosSolicitados,

    cursos_configurados: cursosConfigurados,

    cursos_omitidos: cursosOmitidos,

    total_componentes: totalComponentes,

    costo_total: costoTotal,

    detalles,

    omitidos,
  };
}
