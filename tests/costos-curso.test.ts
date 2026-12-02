import test from "node:test";
import assert from "node:assert/strict";

import {
  validarUUIDCostoCurso,
  obtenerTramoCreditoCostoCurso,
  validarCantidadComponente,
  normalizarImporteEconomico,
  normalizarMontoUnitarioCosto,
  calcularSubtotalComponenteCosto,
  sumarCostosEconomicos,
  calcularCostoRealCurso,
  validarObjetoCosto,
  validarComponentesCostoCurso,
  validarGuardarCostoCursoInput,
  validarCursosConfiguracionMasiva,
  validarMaterialesConfiguracionMasiva,
  validarConfigurarCostosCursosMasivoInput,
} from "../src/utils/costos-curso.ts";

// ======================================================
// IDENTIFICADORES FICTICIOS PARA LAS PRUEBAS
// ======================================================

const SEMESTRE_ID = "aaaaaaaa-0000-4000-8000-000000000001";

const TARIFARIO_ID = "aaaaaaaa-0000-4000-8000-000000000002";

const CURSO_A = "aaaaaaaa-0000-4000-8000-000000000003";

const CURSO_B = "aaaaaaaa-0000-4000-8000-000000000004";

const MDI_ID = "aaaaaaaa-0000-4000-8000-000000000005";

const GUIA_ID = "aaaaaaaa-0000-4000-8000-000000000006";

const VIDEOS_ID = "aaaaaaaa-0000-4000-8000-000000000007";

// ======================================================
// GRUPO A: VALIDACION DE UUID
// ======================================================

test("A01 - acepta UUID válido", () => {
  assert.equal(validarUUIDCostoCurso(CURSO_A, "Curso"), CURSO_A);
});

test("A02 - normaliza UUID a minúsculas", () => {
  assert.equal(validarUUIDCostoCurso(CURSO_A.toUpperCase(), "Curso"), CURSO_A);
});

test("A03 - elimina espacios del UUID", () => {
  assert.equal(validarUUIDCostoCurso(`  ${CURSO_A}  `, "Curso"), CURSO_A);
});

test("A04 - rechaza UUID incorrectos", () => {
  for (const valor of ["", "INVALIDO", null, undefined, 123, {}, "12345678"]) {
    assert.throws(() => validarUUIDCostoCurso(valor, "Curso"));
  }
});

// ======================================================
// GRUPO B: TRAMOS DE CREDITOS
// ======================================================

test("B01 - determina tramo hasta 2 créditos", () => {
  for (const creditos of [0.5, 1, 1.5, 2]) {
    assert.equal(obtenerTramoCreditoCostoCurso(creditos), "hasta_2");
  }
});

test("B02 - determina tramo de 3 a 5 créditos", () => {
  for (const creditos of [3, 3.5, 4, 4.5, 5]) {
    assert.equal(obtenerTramoCreditoCostoCurso(creditos), "3_a_5");
  }
});

test("B03 - determina tramo de 6 o más créditos", () => {
  for (const creditos of [6, 7, 8, 10, 9999.99]) {
    assert.equal(obtenerTramoCreditoCostoCurso(creditos), "6_o_mas");
  }
});

test("B04 - rechaza tramos no definidos", () => {
  for (const creditos of [2.01, 2.5, 5.01, 5.5]) {
    assert.throws(() => obtenerTramoCreditoCostoCurso(creditos));
  }
});

test("B05 - rechaza créditos inválidos", () => {
  for (const creditos of [0, -1, NaN, Infinity, -Infinity, 10000]) {
    assert.throws(() => obtenerTramoCreditoCostoCurso(creditos));
  }
});

// ======================================================
// GRUPO C: CANTIDADES
// ======================================================

test("C01 - acepta cantidades enteras válidas", () => {
  for (const cantidad of [1, 4, 6, 99999999]) {
    assert.equal(validarCantidadComponente(cantidad), cantidad);
  }
});

test("C02 - rechaza cantidades fuera de rango", () => {
  for (const cantidad of [0, -1, 100000000, Number.MAX_SAFE_INTEGER]) {
    assert.throws(() => validarCantidadComponente(cantidad));
  }
});

test("C03 - rechaza cantidades fraccionarias", () => {
  for (const cantidad of [0.5, 1.5, 4.01]) {
    assert.throws(() => validarCantidadComponente(cantidad));
  }
});

test("C04 - rechaza cantidades de tipos incorrectos", () => {
  for (const cantidad of [
    "4",
    "",
    null,
    undefined,
    {},
    [],
    true,
    NaN,
    Infinity,
  ]) {
    assert.throws(() => validarCantidadComponente(cantidad));
  }
});

// ======================================================
// GRUPO D: IMPORTES MONETARIOS
// ======================================================

test("D01 - normaliza importes a dos decimales", () => {
  assert.equal(normalizarImporteEconomico(240), "240.00");

  assert.equal(normalizarImporteEconomico("150.5"), "150.50");

  assert.equal(normalizarImporteEconomico("0"), "0.00");
});

test("D02 - acepta precio unitario cero", () => {
  assert.equal(normalizarMontoUnitarioCosto(0), "0.00");
});

test("D03 - acepta monto unitario máximo", () => {
  assert.equal(normalizarMontoUnitarioCosto("9999999999.99"), "9999999999.99");
});

test("D04 - rechaza monto superior al máximo", () => {
  assert.throws(() => normalizarMontoUnitarioCosto("10000000000.00"));
});

test("D05 - rechaza importes negativos", () => {
  assert.throws(() => normalizarImporteEconomico("-0.01"));
});

test("D06 - rechaza precisión monetaria inválida", () => {
  assert.throws(() => normalizarImporteEconomico("150.001"));
});

test("D07 - conserva importes grandes como texto", () => {
  assert.equal(
    normalizarImporteEconomico("999999999999999999.99"),
    "999999999999999999.99",
  );
});

// ======================================================
// GRUPO E: CALCULOS ECONOMICOS
// ======================================================

test("E01 - calcula subtotal de cuatro videos", () => {
  assert.equal(calcularSubtotalComponenteCosto(150, 4), "600.00");
});

test("E02 - calcula subtotal de seis videos", () => {
  assert.equal(calcularSubtotalComponenteCosto("150.00", 6), "900.00");
});

test("E03 - calcula subtotales con céntimos exactos", () => {
  assert.equal(calcularSubtotalComponenteCosto("0.10", 3), "0.30");
});

test("E04 - calcula subtotal con precio cero", () => {
  assert.equal(calcularSubtotalComponenteCosto(0, 10), "0.00");
});

test("E05 - suma importes sin pérdida de precisión", () => {
  assert.equal(sumarCostosEconomicos(["0.10", "0.20"]), "0.30");
});

test("E06 - devuelve cero para una sumatoria vacía", () => {
  assert.equal(sumarCostosEconomicos([]), "0.00");
});

test("E07 - calcula costo referencial hasta 2 créditos", () => {
  assert.equal(
    calcularCostoRealCurso([
      { monto_unitario: 240, cantidad: 1 },
      { monto_unitario: 300, cantidad: 1 },
      { monto_unitario: 1000, cantidad: 1 },
      { monto_unitario: 500, cantidad: 1 },
      { monto_unitario: 150, cantidad: 1 },
      { monto_unitario: 150, cantidad: 4 },
    ]),
    "2790.00",
  );
});

test("E08 - calcula costo referencial de 3 a 5 créditos", () => {
  assert.equal(
    calcularCostoRealCurso([
      { monto_unitario: 240, cantidad: 1 },
      { monto_unitario: 300, cantidad: 1 },
      { monto_unitario: 1300, cantidad: 1 },
      { monto_unitario: 500, cantidad: 1 },
      { monto_unitario: 150, cantidad: 1 },
      { monto_unitario: 150, cantidad: 4 },
    ]),
    "3090.00",
  );
});

test("E09 - calcula costo referencial de 6 o más créditos", () => {
  assert.equal(
    calcularCostoRealCurso([
      { monto_unitario: 240, cantidad: 1 },
      { monto_unitario: 300, cantidad: 1 },
      { monto_unitario: 1600, cantidad: 1 },
      { monto_unitario: 500, cantidad: 1 },
      { monto_unitario: 150, cantidad: 1 },
      { monto_unitario: 150, cantidad: 4 },
    ]),
    "3390.00",
  );
});

test("E10 - calcula curso con solamente cuatro materiales", () => {
  assert.equal(
    calcularCostoRealCurso([
      { monto_unitario: 240, cantidad: 1 },
      { monto_unitario: 300, cantidad: 1 },
      { monto_unitario: 1300, cantidad: 1 },
      { monto_unitario: 150, cantidad: 4 },
    ]),
    "2440.00",
  );
});

test("E11 - calcula curso sin componentes", () => {
  assert.equal(calcularCostoRealCurso([]), "0.00");
});

test("E12 - calcula subtotal superior al límite seguro de Number", () => {
  assert.equal(
    calcularSubtotalComponenteCosto("9999999999.99", 99999999),
    "999999989999000000.01",
  );
});

test("E13 - calcula costo consolidado superior al límite seguro", () => {
  assert.equal(
    sumarCostosEconomicos(["999999999999999999.99", "0.01"]),
    "1000000000000000000.00",
  );
});

test("E14 - rechaza componentes con cantidades inválidas", () => {
  assert.throws(() =>
    calcularCostoRealCurso([{ monto_unitario: 150, cantidad: 0 }]),
  );
});

// ======================================================
// GRUPO F: VALIDACION INDIVIDUAL
// ======================================================

test("F01 - acepta configuración individual válida", () => {
  const resultado = validarGuardarCostoCursoInput({
    curso_semestre_id: CURSO_A,

    tarifario_esperado_id: TARIFARIO_ID,

    componentes: [
      {
        responsabilidad_id: MDI_ID,
        cantidad: 1,
      },
      {
        responsabilidad_id: VIDEOS_ID,
        cantidad: 4,
      },
    ],
  });

  assert.equal(resultado.componentes.length, 2);

  assert.equal(resultado.curso_semestre_id, CURSO_A);
});

test("F02 - rechaza configuración sin materiales", () => {
  assert.throws(() => validarComponentesCostoCurso([]));
});

test("F03 - rechaza materiales duplicados", () => {
  assert.throws(() =>
    validarComponentesCostoCurso([
      {
        responsabilidad_id: MDI_ID,
        cantidad: 1,
      },
      {
        responsabilidad_id: MDI_ID.toUpperCase(),
        cantidad: 2,
      },
    ]),
  );
});

test("F04 - ignora precios enviados desde el navegador", () => {
  const resultado = validarComponentesCostoCurso([
    {
      responsabilidad_id: MDI_ID,
      cantidad: 1,
      monto_unitario: 0.01,
      subtotal: 0.01,
      costo_total: 0.01,
    },
  ]);

  assert.deepEqual(resultado, [
    {
      responsabilidad_id: MDI_ID,
      cantidad: 1,
    },
  ]);
});

test("F05 - rechaza curso con identificador inválido", () => {
  assert.throws(() =>
    validarGuardarCostoCursoInput({
      curso_semestre_id: "INVALIDO",
      tarifario_esperado_id: TARIFARIO_ID,
      componentes: [
        {
          responsabilidad_id: MDI_ID,
          cantidad: 1,
        },
      ],
    }),
  );
});

test("F06 - rechaza tarifario inválido", () => {
  assert.throws(() =>
    validarGuardarCostoCursoInput({
      curso_semestre_id: CURSO_A,
      tarifario_esperado_id: null,
      componentes: [
        {
          responsabilidad_id: MDI_ID,
          cantidad: 1,
        },
      ],
    }),
  );
});

test("F07 - rechaza estructuras inválidas", () => {
  for (const valor of [null, undefined, [], 123, "texto"]) {
    assert.throws(() => validarObjetoCosto(valor, "Configuración"));
  }
});

test("F08 - rechaza cantidad referencial en guardado individual", () => {
  assert.throws(() =>
    validarComponentesCostoCurso([
      {
        responsabilidad_id: MDI_ID,
        cantidad: null,
      },
    ]),
  );
});

// ======================================================
// GRUPO G: VALIDACION MASIVA
// ======================================================

test("G01 - acepta selección de cursos", () => {
  assert.deepEqual(validarCursosConfiguracionMasiva([CURSO_A, CURSO_B]), [
    CURSO_A,
    CURSO_B,
  ]);
});

test("G02 - ordena identificadores de cursos", () => {
  assert.deepEqual(validarCursosConfiguracionMasiva([CURSO_B, CURSO_A]), [
    CURSO_A,
    CURSO_B,
  ]);
});

test("G03 - rechaza selección vacía", () => {
  assert.throws(() => validarCursosConfiguracionMasiva([]));
});

test("G04 - rechaza cursos duplicados", () => {
  assert.throws(() =>
    validarCursosConfiguracionMasiva([CURSO_A, CURSO_A.toUpperCase()]),
  );
});

test("G05 - acepta el límite de 500 cursos", () => {
  const cursos = Array.from(
    { length: 500 },
    (_, indice) =>
      `aaaaaaaa-0000-4000-8000-${String(indice + 1).padStart(12, "0")}`,
  );

  assert.equal(validarCursosConfiguracionMasiva(cursos).length, 500);
});

test("G06 - rechaza una selección de 501 cursos", () => {
  const cursos = Array.from(
    { length: 501 },
    (_, indice) =>
      `aaaaaaaa-0000-4000-8000-${String(indice + 1).padStart(12, "0")}`,
  );

  assert.throws(() => validarCursosConfiguracionMasiva(cursos));
});

test("G07 - acepta cantidad referencial", () => {
  assert.deepEqual(
    validarMaterialesConfiguracionMasiva([
      {
        responsabilidad_id: MDI_ID,
        cantidad: null,
      },
    ]),
    [
      {
        responsabilidad_id: MDI_ID,
        cantidad: null,
      },
    ],
  );
});

test("G08 - acepta cantidad personalizada", () => {
  const resultado = validarMaterialesConfiguracionMasiva([
    {
      responsabilidad_id: VIDEOS_ID,
      cantidad: 6,
    },
  ]);

  assert.equal(resultado[0].cantidad, 6);
});

test("G09 - rechaza cantidad no especificada", () => {
  assert.throws(() =>
    validarMaterialesConfiguracionMasiva([
      {
        responsabilidad_id: MDI_ID,
      },
    ]),
  );
});

test("G10 - rechaza materiales masivos duplicados", () => {
  assert.throws(() =>
    validarMaterialesConfiguracionMasiva([
      {
        responsabilidad_id: MDI_ID,
        cantidad: null,
      },
      {
        responsabilidad_id: MDI_ID,
        cantidad: 1,
      },
    ]),
  );
});

test("G11 - acepta configuración masiva completa", () => {
  const resultado = validarConfigurarCostosCursosMasivoInput({
    semestre_id: SEMESTRE_ID,

    tarifario_esperado_id: TARIFARIO_ID,

    cursos_semestre_ids: [CURSO_B, CURSO_A],

    materiales: [
      {
        responsabilidad_id: MDI_ID,
        cantidad: null,
      },
      {
        responsabilidad_id: GUIA_ID,
        cantidad: null,
      },
      {
        responsabilidad_id: VIDEOS_ID,
        cantidad: 6,
      },
    ],
  });

  assert.deepEqual(resultado.cursos_semestre_ids, [CURSO_A, CURSO_B]);

  assert.equal(resultado.materiales.length, 3);
});

test("G12 - ignora precios enviados en configuración masiva", () => {
  const resultado = validarMaterialesConfiguracionMasiva([
    {
      responsabilidad_id: VIDEOS_ID,
      cantidad: 6,
      monto_unitario: 1,
      costo_total: 6,
    },
  ]);

  assert.deepEqual(resultado, [
    {
      responsabilidad_id: VIDEOS_ID,
      cantidad: 6,
    },
  ]);
});

test("G13 - rechaza semestre inválido", () => {
  assert.throws(() =>
    validarConfigurarCostosCursosMasivoInput({
      semestre_id: null,
      tarifario_esperado_id: TARIFARIO_ID,
      cursos_semestre_ids: [CURSO_A],
      materiales: [
        {
          responsabilidad_id: MDI_ID,
          cantidad: null,
        },
      ],
    }),
  );
});
