import test from "node:test";
import assert from "node:assert/strict";

import type {
  ResultadoGuardarCostoCurso,
  ResultadoConfigurarCostosCursosMasivo,
} from "../src/types/costo-curso.ts";

import {
  validarResultadoGuardarCostoCurso,
  validarResultadoConfigurarCostosCursosMasivo,
} from "../src/utils/resultados-costos.ts";

import { sumarCostosEconomicos } from "../src/utils/costos-curso.ts";

// ======================================================
// IDENTIFICADORES FICTICIOS
// ======================================================

function uuid(numero: number): string {
  return "aaaaaaaa-0000-4000-8000-" + String(numero).padStart(12, "0");
}

const SEMESTRE_ID = uuid(1);
const TARIFARIO_ID = uuid(2);

const CURSO_A = uuid(3);
const CURSO_B = uuid(4);
const CURSO_C = uuid(5);
const CURSO_D = uuid(6);

const OTRO_SEMESTRE_ID = uuid(7);
const OTRO_TARIFARIO_ID = uuid(8);

// ======================================================
// GENERAR RESPUESTA INDIVIDUAL
// ======================================================

function crearResultadoIndividual(
  cambios: Partial<ResultadoGuardarCostoCurso> = {},
): ResultadoGuardarCostoCurso {
  return {
    curso_semestre_id: CURSO_A,

    semestre_id: SEMESTRE_ID,

    tarifario_id: TARIFARIO_ID,

    creditos: 4,

    tramo: "3_a_5",

    componentes_insertados: 3,

    componentes_actualizados: 0,

    componentes_eliminados: 0,

    componentes_conservados: 0,

    total_componentes: 3,

    costo_total: "2500.00",

    ...cambios,
  };
}

// ======================================================
// GENERAR RESPUESTA MASIVA
// ======================================================

function crearResultadoMasivo(
  cambios: Partial<ResultadoConfigurarCostosCursosMasivo> = {},
): ResultadoConfigurarCostosCursosMasivo {
  const detalles = [
    crearResultadoIndividual({
      curso_semestre_id: CURSO_A,
      creditos: 2,
      tramo: "hasta_2",
      costo_total: "2200.00",
    }),

    crearResultadoIndividual({
      curso_semestre_id: CURSO_B,
      creditos: 4,
      tramo: "3_a_5",
      costo_total: "2500.00",
    }),

    crearResultadoIndividual({
      curso_semestre_id: CURSO_C,
      creditos: 6,
      tramo: "6_o_mas",
      costo_total: "2800.00",
    }),
  ];

  return {
    semestre_id: SEMESTRE_ID,

    tarifario_id: TARIFARIO_ID,

    cursos_solicitados: 4,

    cursos_configurados: 3,

    cursos_omitidos: 1,

    total_componentes: 9,

    costo_total: "7500.00",

    detalles,

    omitidos: [
      {
        curso_semestre_id: CURSO_D,

        motivo: "CURSO_YA_CONFIGURADO",
      },
    ],

    ...cambios,
  };
}

// ======================================================
// GRUPO A: RESPUESTAS RPC INDIVIDUALES
// ======================================================

test("A01 - acepta resultado de configuración inicial", () => {
  const respuesta = crearResultadoIndividual();

  assert.deepEqual(validarResultadoGuardarCostoCurso(respuesta), respuesta);
});

test("A02 - acepta configuración con distintas operaciones", () => {
  const respuesta = crearResultadoIndividual({
    componentes_insertados: 1,
    componentes_actualizados: 1,
    componentes_eliminados: 2,
    componentes_conservados: 1,
    total_componentes: 3,
  });

  assert.deepEqual(validarResultadoGuardarCostoCurso(respuesta), respuesta);
});

test("A03 - acepta componentes conservados sin modificaciones", () => {
  const respuesta = crearResultadoIndividual({
    componentes_insertados: 0,
    componentes_conservados: 3,
  });

  assert.deepEqual(validarResultadoGuardarCostoCurso(respuesta), respuesta);
});

test("A04 - acepta costo económico cero", () => {
  const respuesta = crearResultadoIndividual({
    costo_total: "0.00",
  });

  assert.equal(
    validarResultadoGuardarCostoCurso(respuesta).costo_total,
    "0.00",
  );
});

test("A05 - conserva importes monetarios grandes", () => {
  const respuesta = crearResultadoIndividual({
    costo_total: "999999999999999999.99",
  });

  assert.equal(
    validarResultadoGuardarCostoCurso(respuesta).costo_total,
    "999999999999999999.99",
  );
});

test("A06 - normaliza UUID recibidos", () => {
  const respuesta = crearResultadoIndividual({
    curso_semestre_id: CURSO_A.toUpperCase(),
    semestre_id: SEMESTRE_ID.toUpperCase(),
    tarifario_id: TARIFARIO_ID.toUpperCase(),
  });

  const resultado = validarResultadoGuardarCostoCurso(respuesta);

  assert.equal(resultado.curso_semestre_id, CURSO_A);
  assert.equal(resultado.semestre_id, SEMESTRE_ID);
  assert.equal(resultado.tarifario_id, TARIFARIO_ID);
});

test("A07 - rechaza estructuras de respuesta inválidas", () => {
  for (const valor of [null, undefined, [], "respuesta", 123]) {
    assert.throws(() => validarResultadoGuardarCostoCurso(valor));
  }
});

test("A08 - rechaza identificadores inválidos", () => {
  for (const campo of [
    "curso_semestre_id",
    "semestre_id",
    "tarifario_id",
  ] as const) {
    const respuesta = {
      ...crearResultadoIndividual(),

      [campo]: "INVALIDO",
    };

    assert.throws(() => validarResultadoGuardarCostoCurso(respuesta));
  }
});

test("A09 - rechaza créditos enviados como texto", () => {
  assert.throws(() =>
    validarResultadoGuardarCostoCurso({
      ...crearResultadoIndividual(),

      creditos: "4",
    }),
  );
});

test("A10 - rechaza créditos incompatibles", () => {
  for (const creditos of [0, -1, 2.5, 5.5, NaN, Infinity]) {
    assert.throws(() =>
      validarResultadoGuardarCostoCurso({
        ...crearResultadoIndividual(),

        creditos,
      }),
    );
  }
});

test("A11 - rechaza tramo desconocido", () => {
  assert.throws(() =>
    validarResultadoGuardarCostoCurso({
      ...crearResultadoIndividual(),

      tramo: "tramo_desconocido",
    }),
  );
});

test("A12 - rechaza tramo incompatible con créditos", () => {
  assert.throws(() =>
    validarResultadoGuardarCostoCurso(
      crearResultadoIndividual({
        creditos: 4,
        tramo: "hasta_2",
      }),
    ),
  );
});

test("A13 - rechaza contadores negativos", () => {
  for (const campo of [
    "componentes_insertados",
    "componentes_actualizados",
    "componentes_eliminados",
    "componentes_conservados",
    "total_componentes",
  ] as const) {
    assert.throws(() =>
      validarResultadoGuardarCostoCurso({
        ...crearResultadoIndividual(),

        [campo]: -1,
      }),
    );
  }
});

test("A14 - rechaza contadores fraccionarios o inválidos", () => {
  for (const valor of [
    1.5,
    "3",
    null,
    undefined,
    NaN,
    Infinity,
    Number.MAX_SAFE_INTEGER + 1,
  ]) {
    assert.throws(() =>
      validarResultadoGuardarCostoCurso({
        ...crearResultadoIndividual(),

        componentes_insertados: valor,
      }),
    );
  }
});

test("A15 - rechaza total de componentes inconsistente", () => {
  assert.throws(() =>
    validarResultadoGuardarCostoCurso(
      crearResultadoIndividual({
        total_componentes: 5,
      }),
    ),
  );
});

test("A16 - rechaza configuración final sin componentes", () => {
  assert.throws(() =>
    validarResultadoGuardarCostoCurso(
      crearResultadoIndividual({
        componentes_insertados: 0,
        total_componentes: 0,
        costo_total: "0.00",
      }),
    ),
  );
});

test("A17 - rechaza importes con formato incorrecto", () => {
  for (const costo of [
    2500,
    "2500",
    "2500.0",
    "2500.001",
    "2,500.00",
    "-2500.00",
    "NaN",
    "1e3",
    null,
  ]) {
    assert.throws(() =>
      validarResultadoGuardarCostoCurso({
        ...crearResultadoIndividual(),

        costo_total: costo,
      }),
    );
  }
});

test("A18 - no modifica la respuesta original", () => {
  const respuesta = crearResultadoIndividual();

  const original = structuredClone(respuesta);

  validarResultadoGuardarCostoCurso(respuesta);

  assert.deepEqual(respuesta, original);
});

// ======================================================
// GRUPO B: RESPUESTAS RPC MASIVAS
// ======================================================

test("B01 - acepta resultado masivo válido", () => {
  const respuesta = crearResultadoMasivo();

  assert.deepEqual(
    validarResultadoConfigurarCostosCursosMasivo(respuesta),
    respuesta,
  );
});

test("B02 - acepta operación sin cursos omitidos", () => {
  const respuesta = crearResultadoMasivo({
    cursos_solicitados: 3,
    cursos_omitidos: 0,
    omitidos: [],
  });

  const resultado = validarResultadoConfigurarCostosCursosMasivo(respuesta);

  assert.equal(resultado.cursos_configurados, 3);
  assert.equal(resultado.cursos_omitidos, 0);
  assert.equal(resultado.costo_total, "7500.00");
});

test("B03 - acepta operación con todos los cursos omitidos", () => {
  const respuesta = crearResultadoMasivo({
    cursos_solicitados: 2,
    cursos_configurados: 0,
    cursos_omitidos: 2,
    total_componentes: 0,
    costo_total: "0.00",
    detalles: [],

    omitidos: [
      {
        curso_semestre_id: CURSO_A,
        motivo: "CURSO_YA_CONFIGURADO",
      },

      {
        curso_semestre_id: CURSO_B,
        motivo: "CURSO_YA_CONFIGURADO",
      },
    ],
  });

  assert.deepEqual(
    validarResultadoConfigurarCostosCursosMasivo(respuesta),
    respuesta,
  );
});

test("B04 - acepta costo consolidado cero", () => {
  const respuesta = crearResultadoMasivo();

  respuesta.detalles = respuesta.detalles.map((detalle) => ({
    ...detalle,
    costo_total: "0.00",
  }));

  respuesta.costo_total = "0.00";

  assert.equal(
    validarResultadoConfigurarCostosCursosMasivo(respuesta).costo_total,
    "0.00",
  );
});

test("B05 - valida sumatoria monetaria exacta", () => {
  const respuesta = crearResultadoMasivo();

  respuesta.detalles[0].costo_total = "0.10";
  respuesta.detalles[1].costo_total = "0.20";
  respuesta.detalles[2].costo_total = "0.30";

  respuesta.costo_total = "0.60";

  assert.equal(
    validarResultadoConfigurarCostosCursosMasivo(respuesta).costo_total,
    "0.60",
  );
});

test("B06 - conserva importes superiores al límite seguro", () => {
  const respuesta = crearResultadoMasivo();

  respuesta.detalles[0].costo_total = "999999999999999999.99";

  respuesta.detalles[1].costo_total = "0.01";
  respuesta.detalles[2].costo_total = "0.00";

  respuesta.costo_total = "1000000000000000000.00";

  assert.equal(
    validarResultadoConfigurarCostosCursosMasivo(respuesta).costo_total,
    "1000000000000000000.00",
  );
});

test("B07 - rechaza estructuras inválidas", () => {
  for (const valor of [null, undefined, [], 123, "resultado"]) {
    assert.throws(() => validarResultadoConfigurarCostosCursosMasivo(valor));
  }
});

test("B08 - rechaza semestre o tarifario inválido", () => {
  for (const campo of ["semestre_id", "tarifario_id"] as const) {
    assert.throws(() =>
      validarResultadoConfigurarCostosCursosMasivo({
        ...crearResultadoMasivo(),

        [campo]: "INVALIDO",
      }),
    );
  }
});

test("B09 - rechaza contadores masivos inválidos", () => {
  for (const campo of [
    "cursos_solicitados",
    "cursos_configurados",
    "cursos_omitidos",
    "total_componentes",
  ] as const) {
    for (const valor of [-1, 1.5, "3", null]) {
      assert.throws(() =>
        validarResultadoConfigurarCostosCursosMasivo({
          ...crearResultadoMasivo(),

          [campo]: valor,
        }),
      );
    }
  }
});

test("B10 - rechaza cantidad de cursos fuera del límite", () => {
  for (const cantidad of [0, 501]) {
    assert.throws(() =>
      validarResultadoConfigurarCostosCursosMasivo(
        crearResultadoMasivo({
          cursos_solicitados: cantidad,
        }),
      ),
    );
  }
});

test("B11 - rechaza inconsistencia de cursos solicitados", () => {
  assert.throws(() =>
    validarResultadoConfigurarCostosCursosMasivo(
      crearResultadoMasivo({
        cursos_solicitados: 5,
      }),
    ),
  );
});

test("B12 - rechaza estructura incorrecta de detalles", () => {
  assert.throws(() =>
    validarResultadoConfigurarCostosCursosMasivo({
      ...crearResultadoMasivo(),

      detalles: null,
    }),
  );
});

test("B13 - rechaza estructura incorrecta de omitidos", () => {
  assert.throws(() =>
    validarResultadoConfigurarCostosCursosMasivo({
      ...crearResultadoMasivo(),

      omitidos: {},
    }),
  );
});

test("B14 - rechaza cantidad de detalles inconsistente", () => {
  const respuesta = crearResultadoMasivo();

  respuesta.detalles.pop();

  assert.throws(() => validarResultadoConfigurarCostosCursosMasivo(respuesta));
});

test("B15 - rechaza cantidad de omitidos inconsistente", () => {
  const respuesta = crearResultadoMasivo();

  respuesta.omitidos = [];

  assert.throws(() => validarResultadoConfigurarCostosCursosMasivo(respuesta));
});

test("B16 - rechaza cursos configurados duplicados", () => {
  const respuesta = crearResultadoMasivo();

  respuesta.detalles[1].curso_semestre_id = CURSO_A;

  assert.throws(() => validarResultadoConfigurarCostosCursosMasivo(respuesta));
});

test("B17 - rechaza curso duplicado entre configurados y omitidos", () => {
  const respuesta = crearResultadoMasivo();

  respuesta.omitidos[0].curso_semestre_id = CURSO_A;

  assert.throws(() => validarResultadoConfigurarCostosCursosMasivo(respuesta));
});

test("B18 - rechaza cursos omitidos duplicados", () => {
  const respuesta = crearResultadoMasivo({
    cursos_solicitados: 5,
    cursos_omitidos: 2,

    omitidos: [
      {
        curso_semestre_id: CURSO_D,
        motivo: "CURSO_YA_CONFIGURADO",
      },

      {
        curso_semestre_id: CURSO_D,
        motivo: "CURSO_YA_CONFIGURADO",
      },
    ],
  });

  assert.throws(() => validarResultadoConfigurarCostosCursosMasivo(respuesta));
});

test("B19 - rechaza motivo de omisión desconocido", () => {
  const respuesta = {
    ...crearResultadoMasivo(),

    omitidos: [
      {
        curso_semestre_id: CURSO_D,
        motivo: "MOTIVO_DESCONOCIDO",
      },
    ],
  };

  assert.throws(() => validarResultadoConfigurarCostosCursosMasivo(respuesta));
});

test("B20 - rechaza detalles de otro semestre o tarifario", () => {
  for (const cambio of [
    { semestre_id: OTRO_SEMESTRE_ID },

    { tarifario_id: OTRO_TARIFARIO_ID },
  ]) {
    const respuesta = crearResultadoMasivo();

    respuesta.detalles[0] = {
      ...respuesta.detalles[0],

      ...cambio,
    };

    assert.throws(() =>
      validarResultadoConfigurarCostosCursosMasivo(respuesta),
    );
  }
});

test("B21 - rechaza modificaciones de componentes existentes", () => {
  for (const cambio of [
    {
      componentes_insertados: 2,
      componentes_actualizados: 1,
    },

    {
      componentes_insertados: 2,
      componentes_conservados: 1,
    },

    {
      componentes_eliminados: 1,
    },
  ]) {
    const respuesta = crearResultadoMasivo();

    respuesta.detalles[0] = {
      ...respuesta.detalles[0],

      ...cambio,
    };

    assert.throws(() =>
      validarResultadoConfigurarCostosCursosMasivo(respuesta),
    );
  }
});

test("B22 - valida consistencia de componentes, costos e inmutabilidad", () => {
  const respuesta = crearResultadoMasivo();

  const original = structuredClone(respuesta);

  const resultado = validarResultadoConfigurarCostosCursosMasivo(respuesta);

  assert.equal(resultado.total_componentes, 9);

  assert.equal(
    sumarCostosEconomicos(
      resultado.detalles.map((detalle) => detalle.costo_total),
    ),
    "7500.00",
  );

  assert.deepEqual(respuesta, original);

  assert.throws(() =>
    validarResultadoConfigurarCostosCursosMasivo({
      ...respuesta,

      total_componentes: 10,
    }),
  );

  assert.throws(() =>
    validarResultadoConfigurarCostosCursosMasivo({
      ...respuesta,

      costo_total: "7500.01",
    }),
  );
});
