import test from "node:test";
import assert from "node:assert/strict";

import type { CostoCursoResumen } from "../src/types/costo-curso.ts";

import {
  filtrarCostosCursos,
  calcularIndicadoresCostosCursos,
  calcularResumenCostosPorTramo,
  listarCursosSinTramoEconomico,
  listarCursosSinTarifarioEconomico,
  listarCursosPendientesConfiguracion,
  listarCursosElegiblesConfiguracionMasiva,
} from "../src/utils/indicadores-costos.ts";

// ======================================================
// IDENTIFICADORES FICTICIOS
// ======================================================

function generarUUID(numero: number): string {
  return "aaaaaaaa-0000-4000-8000-" + String(numero).padStart(12, "0");
}

const SEMESTRE_2026 = generarUUID(1);
const SEMESTRE_2027 = generarUUID(2);

const TARIFARIO_2026 = generarUUID(3);
const TARIFARIO_2027 = generarUUID(4);

const FACULTAD_EMPRESARIAL = generarUUID(5);
const FACULTAD_SALUD = generarUUID(6);

const ESCUELA_ADMINISTRACION = generarUUID(7);
const ESCUELA_CONTABILIDAD = generarUUID(8);
const ESCUELA_PSICOLOGIA = generarUUID(9);

// ======================================================
// GENERAR CURSOS FICTICIOS
// ======================================================

function crearCurso(
  numero: number,

  cambios: Partial<CostoCursoResumen> = {},
): CostoCursoResumen {
  return {
    curso_semestre_id: generarUUID(100 + numero),

    curso_id: generarUUID(200 + numero),

    curso_nombre: `Curso ${numero}`,

    creditos: 4,

    ciclo: 1,

    semestre_id: SEMESTRE_2026,

    semestre_codigo: "2026-2",

    facultad_id: FACULTAD_EMPRESARIAL,

    facultad_nombre: "Ciencias Empresariales",

    escuela_id: ESCUELA_ADMINISTRACION,

    escuela_nombre: "Administración",

    tarifario_id: TARIFARIO_2026,

    tarifario_nombre: "Tarifario 2026-2",

    tarifario_protegido: false,

    tramo: "3_a_5",

    estado_economico: "sin_configurar",

    cantidad_componentes: 0,

    cantidad_componentes_protegidos: 0,

    costo_real: "0.00",

    ...cambios,
  };
}

// ======================================================
// DATOS DE PRUEBA
// ======================================================

const CURSO_A = crearCurso(1, {
  curso_nombre: "Contabilidad Financiera",

  escuela_id: ESCUELA_CONTABILIDAD,

  escuela_nombre: "Contabilidad",

  ciclo: 3,

  estado_economico: "configurado",

  cantidad_componentes: 4,

  cantidad_componentes_protegidos: 2,

  costo_real: "2440.00",

  tarifario_protegido: true,
});

const CURSO_B = crearCurso(2, {
  curso_nombre: "Administración General",

  creditos: 2,

  tramo: "hasta_2",

  estado_economico: "configurado",

  cantidad_componentes: 3,

  cantidad_componentes_protegidos: 1,

  costo_real: "1140.00",

  tarifario_protegido: true,
});

const CURSO_C = crearCurso(3, {
  curso_nombre: "Matemática Básica",

  tarifario_protegido: true,
});

const CURSO_D = crearCurso(4, {
  curso_nombre: "Investigación Aplicada",

  facultad_id: FACULTAD_SALUD,

  facultad_nombre: "Ciencias de la Salud",

  escuela_id: ESCUELA_PSICOLOGIA,

  escuela_nombre: "Psicología",

  creditos: 6,

  ciclo: 6,

  tramo: "6_o_mas",

  estado_economico: "configurado",

  cantidad_componentes: 6,

  cantidad_componentes_protegidos: 0,

  costo_real: "3390.00",

  tarifario_protegido: true,
});

const CURSO_E = crearCurso(5, {
  curso_nombre: "Psicología General",

  facultad_id: FACULTAD_SALUD,

  facultad_nombre: "Ciencias de la Salud",

  escuela_id: ESCUELA_PSICOLOGIA,

  escuela_nombre: "Psicología",

  creditos: 3,

  ciclo: 2,

  tarifario_protegido: true,
});

const CURSOS = [CURSO_A, CURSO_B, CURSO_C, CURSO_D, CURSO_E];

// ======================================================
// GRUPO A: INDICADORES ECONOMICOS
// ======================================================

test("A01 - calcula indicadores de lista vacía", () => {
  assert.deepEqual(calcularIndicadoresCostosCursos([]), {
    total_cursos: 0,
    cursos_configurados: 0,
    cursos_sin_configurar: 0,
    total_componentes: 0,
    total_componentes_protegidos: 0,
    costo_total: "0.00",
  });
});

test("A02 - calcula indicadores de cinco cursos", () => {
  assert.deepEqual(calcularIndicadoresCostosCursos(CURSOS), {
    total_cursos: 5,
    cursos_configurados: 3,
    cursos_sin_configurar: 2,
    total_componentes: 13,
    total_componentes_protegidos: 3,
    costo_total: "6970.00",
  });
});

test("A03 - calcula cursos sin configuración", () => {
  const resultado = calcularIndicadoresCostosCursos([CURSO_C, CURSO_E]);

  assert.equal(resultado.total_cursos, 2);
  assert.equal(resultado.cursos_configurados, 0);
  assert.equal(resultado.cursos_sin_configurar, 2);
  assert.equal(resultado.costo_total, "0.00");
});

test("A04 - distingue curso configurado con costo cero", () => {
  const curso = crearCurso(10, {
    estado_economico: "configurado",

    cantidad_componentes: 1,

    costo_real: "0.00",
  });

  const resultado = calcularIndicadoresCostosCursos([curso]);

  assert.equal(resultado.cursos_configurados, 1);
  assert.equal(resultado.cursos_sin_configurar, 0);
  assert.equal(resultado.costo_total, "0.00");
});

test("A05 - rechaza cursos duplicados", () => {
  assert.throws(() => calcularIndicadoresCostosCursos([CURSO_A, CURSO_A]));
});

test("A06 - rechaza UUID duplicados con mayúsculas", () => {
  assert.throws(() =>
    calcularIndicadoresCostosCursos([
      CURSO_A,
      {
        ...CURSO_A,
        curso_semestre_id: CURSO_A.curso_semestre_id.toUpperCase(),
      },
    ]),
  );
});

test("A07 - rechaza cantidad negativa de componentes", () => {
  assert.throws(() =>
    calcularIndicadoresCostosCursos([
      crearCurso(11, {
        cantidad_componentes: -1,
      }),
    ]),
  );
});

test("A08 - rechaza cantidad fraccionaria", () => {
  assert.throws(() =>
    calcularIndicadoresCostosCursos([
      crearCurso(12, {
        cantidad_componentes: 1.5,
      }),
    ]),
  );
});

test("A09 - rechaza exceso de componentes protegidos", () => {
  assert.throws(() =>
    calcularIndicadoresCostosCursos([
      {
        ...CURSO_A,
        cantidad_componentes_protegidos: 5,
      },
    ]),
  );
});

test("A10 - rechaza estado económico inconsistente", () => {
  assert.throws(() =>
    calcularIndicadoresCostosCursos([
      {
        ...CURSO_A,
        estado_economico: "sin_configurar",
      },
    ]),
  );
});

test("A11 - rechaza costo registrado sin componentes", () => {
  assert.throws(() =>
    calcularIndicadoresCostosCursos([
      crearCurso(13, {
        costo_real: "300.00",
      }),
    ]),
  );
});

test("A12 - rechaza costo negativo", () => {
  assert.throws(() =>
    calcularIndicadoresCostosCursos([
      {
        ...CURSO_A,
        costo_real: "-10.00",
      },
    ]),
  );
});

test("A13 - consolida importes monetarios exactos", () => {
  const resultado = calcularIndicadoresCostosCursos([
    {
      ...CURSO_A,
      costo_real: "0.10",
    },

    {
      ...CURSO_B,
      costo_real: "0.20",
    },
  ]);

  assert.equal(resultado.costo_total, "0.30");
});

test("A14 - conserva importes superiores al límite de Number", () => {
  const resultado = calcularIndicadoresCostosCursos([
    {
      ...CURSO_A,
      costo_real: "999999999999999999.99",
    },

    {
      ...CURSO_B,
      costo_real: "0.01",
    },
  ]);

  assert.equal(resultado.costo_total, "1000000000000000000.00");
});

test("A15 - rechaza desbordamiento de contadores", () => {
  assert.throws(() =>
    calcularIndicadoresCostosCursos([
      {
        ...CURSO_A,
        cantidad_componentes: Number.MAX_SAFE_INTEGER,
      },

      CURSO_B,
    ]),
  );
});

// ======================================================
// GRUPO B: RESUMEN POR TRAMO
// ======================================================

test("B01 - devuelve siempre los tres tramos", () => {
  const resultado = calcularResumenCostosPorTramo([]);

  assert.equal(resultado.length, 3);

  assert.deepEqual(
    resultado.map((item) => item.tramo),
    ["hasta_2", "3_a_5", "6_o_mas"],
  );
});

test("B02 - devuelve indicadores cero para tramos vacíos", () => {
  const resultado = calcularResumenCostosPorTramo([]);

  for (const item of resultado) {
    assert.equal(item.total_cursos, 0);
    assert.equal(item.cursos_configurados, 0);
    assert.equal(item.cursos_sin_configurar, 0);
    assert.equal(item.total_componentes, 0);
    assert.equal(item.costo_total, "0.00");
  }
});

test("B03 - consolida tramo hasta 2 créditos", () => {
  const resultado = calcularResumenCostosPorTramo(CURSOS);

  assert.deepEqual(resultado[0], {
    tramo: "hasta_2",
    total_cursos: 1,
    cursos_configurados: 1,
    cursos_sin_configurar: 0,
    total_componentes: 3,
    costo_total: "1140.00",
  });
});

test("B04 - consolida tramo de 3 a 5 créditos", () => {
  const resultado = calcularResumenCostosPorTramo(CURSOS);

  assert.deepEqual(resultado[1], {
    tramo: "3_a_5",
    total_cursos: 3,
    cursos_configurados: 1,
    cursos_sin_configurar: 2,
    total_componentes: 4,
    costo_total: "2440.00",
  });
});

test("B05 - consolida tramo de 6 o más créditos", () => {
  const resultado = calcularResumenCostosPorTramo(CURSOS);

  assert.deepEqual(resultado[2], {
    tramo: "6_o_mas",
    total_cursos: 1,
    cursos_configurados: 1,
    cursos_sin_configurar: 0,
    total_componentes: 6,
    costo_total: "3390.00",
  });
});

test("B06 - excluye cursos sin tramo de subtotales", () => {
  const cursoSinTramo = crearCurso(20, {
    creditos: 2.5,

    tramo: null,
  });

  const cursos = [...CURSOS, cursoSinTramo];

  const indicadores = calcularIndicadoresCostosCursos(cursos);

  const resumen = calcularResumenCostosPorTramo(cursos);

  assert.equal(indicadores.total_cursos, 6);

  assert.equal(
    resumen.reduce((total, item) => total + item.total_cursos, 0),
    5,
  );
});

test("B07 - rechaza duplicados antes de agrupar", () => {
  assert.throws(() => calcularResumenCostosPorTramo([CURSO_A, CURSO_A]));
});

// ======================================================
// GRUPO C: FILTROS ECONOMICOS
// ======================================================

test("C01 - devuelve todos los cursos sin filtros", () => {
  assert.equal(filtrarCostosCursos(CURSOS).length, 5);
});

test("C02 - filtra por semestre", () => {
  assert.equal(
    filtrarCostosCursos(CURSOS, {
      semestre_id: SEMESTRE_2026,
    }).length,
    5,
  );

  assert.equal(
    filtrarCostosCursos(CURSOS, {
      semestre_id: SEMESTRE_2027,
    }).length,
    0,
  );
});

test("C03 - filtra por facultad", () => {
  assert.equal(
    filtrarCostosCursos(CURSOS, {
      facultad_id: FACULTAD_EMPRESARIAL,
    }).length,
    3,
  );
});

test("C04 - filtra por escuela", () => {
  assert.equal(
    filtrarCostosCursos(CURSOS, {
      escuela_id: ESCUELA_PSICOLOGIA,
    }).length,
    2,
  );
});

test("C05 - filtra por ciclo", () => {
  assert.equal(
    filtrarCostosCursos(CURSOS, {
      ciclo: 1,
    }).length,
    2,
  );
});

test("C06 - filtra por tramo", () => {
  assert.equal(
    filtrarCostosCursos(CURSOS, {
      tramo: "3_a_5",
    }).length,
    3,
  );
});

test("C07 - filtra cursos configurados", () => {
  assert.equal(
    filtrarCostosCursos(CURSOS, {
      estado_economico: "configurado",
    }).length,
    3,
  );
});

test("C08 - filtra cursos sin configurar", () => {
  assert.equal(
    filtrarCostosCursos(CURSOS, {
      estado_economico: "sin_configurar",
    }).length,
    2,
  );
});

test("C09 - busca sin distinguir mayúsculas", () => {
  const resultado = filtrarCostosCursos(CURSOS, {
    busqueda: "CONTABILIDAD FINANCIERA",
  });

  assert.equal(resultado.length, 1);

  assert.equal(resultado[0].curso_semestre_id, CURSO_A.curso_semestre_id);
});

test("C10 - busca sin distinguir tildes", () => {
  const resultado = filtrarCostosCursos(CURSOS, {
    busqueda: "matematica basica",
  });

  assert.equal(resultado.length, 1);

  assert.equal(resultado[0].curso_semestre_id, CURSO_C.curso_semestre_id);
});

test("C11 - permite buscar por escuela profesional", () => {
  assert.equal(
    filtrarCostosCursos(CURSOS, {
      busqueda: "psicologia",
    }).length,
    2,
  );
});

test("C12 - combina filtros académicos y económicos", () => {
  const resultado = filtrarCostosCursos(CURSOS, {
    semestre_id: SEMESTRE_2026,

    facultad_id: FACULTAD_EMPRESARIAL,

    escuela_id: ESCUELA_ADMINISTRACION,

    estado_economico: "sin_configurar",
  });

  assert.equal(resultado.length, 1);

  assert.equal(resultado[0].curso_semestre_id, CURSO_C.curso_semestre_id);
});

test("C13 - calcula indicadores sobre resultados filtrados", () => {
  const filtrados = filtrarCostosCursos(CURSOS, {
    facultad_id: FACULTAD_EMPRESARIAL,
  });

  const resultado = calcularIndicadoresCostosCursos(filtrados);

  assert.equal(resultado.total_cursos, 3);
  assert.equal(resultado.cursos_configurados, 2);
  assert.equal(resultado.cursos_sin_configurar, 1);
  assert.equal(resultado.total_componentes, 7);
  assert.equal(resultado.costo_total, "3580.00");
});

test("C14 - no modifica la lista original", () => {
  const original = structuredClone(CURSOS);

  filtrarCostosCursos(CURSOS, {
    estado_economico: "configurado",
  });

  calcularIndicadoresCostosCursos(CURSOS);

  calcularResumenCostosPorTramo(CURSOS);

  assert.deepEqual(CURSOS, original);
});

// ======================================================
// GRUPO D: ELEGIBILIDAD Y OBSERVACIONES
// ======================================================

test("D01 - identifica cursos pendientes", () => {
  assert.deepEqual(listarCursosPendientesConfiguracion(CURSOS), [
    CURSO_C,
    CURSO_E,
  ]);
});

test("D02 - identifica cursos sin tramo válido", () => {
  const curso = crearCurso(30, {
    creditos: 2.5,

    tramo: null,
  });

  assert.deepEqual(listarCursosSinTramoEconomico([...CURSOS, curso]), [curso]);
});

test("D03 - identifica cursos sin tarifario", () => {
  const curso = crearCurso(31, {
    tarifario_id: null,

    tarifario_nombre: null,
  });

  assert.deepEqual(listarCursosSinTarifarioEconomico([...CURSOS, curso]), [
    curso,
  ]);
});

test("D04 - identifica cursos elegibles para configuración masiva", () => {
  assert.deepEqual(
    listarCursosElegiblesConfiguracionMasiva(
      CURSOS,
      SEMESTRE_2026,
      TARIFARIO_2026,
    ),
    [CURSO_C, CURSO_E],
  );
});

test("D05 - excluye cursos previamente configurados", () => {
  const resultado = listarCursosElegiblesConfiguracionMasiva(
    [CURSO_A, CURSO_B, CURSO_D],
    SEMESTRE_2026,
    TARIFARIO_2026,
  );

  assert.equal(resultado.length, 0);
});

test("D06 - permite cursos con tarifario protegido", () => {
  const resultado = listarCursosElegiblesConfiguracionMasiva(
    [CURSO_C],
    SEMESTRE_2026,
    TARIFARIO_2026,
  );

  assert.equal(resultado.length, 1);

  assert.equal(resultado[0].tarifario_protegido, true);
});

test("D07 - excluye cursos sin tramo o sin tarifario", () => {
  const sinTramo = crearCurso(32, {
    creditos: 5.5,

    tramo: null,
  });

  const sinTarifario = crearCurso(33, {
    tarifario_id: null,

    tarifario_nombre: null,
  });

  assert.equal(
    listarCursosElegiblesConfiguracionMasiva(
      [sinTramo, sinTarifario],
      SEMESTRE_2026,
      TARIFARIO_2026,
    ).length,
    0,
  );
});

test("D08 - excluye cursos de otro semestre", () => {
  const curso = crearCurso(34, {
    semestre_id: SEMESTRE_2027,

    semestre_codigo: "2027-1",

    tarifario_id: TARIFARIO_2027,

    tarifario_nombre: "Tarifario 2027-1",
  });

  assert.deepEqual(
    listarCursosElegiblesConfiguracionMasiva(
      [...CURSOS, curso],
      SEMESTRE_2026,
      TARIFARIO_2026,
    ),
    [CURSO_C, CURSO_E],
  );
});

test("D09 - devuelve lista vacía para semestre sin cursos", () => {
  assert.deepEqual(
    listarCursosElegiblesConfiguracionMasiva([], SEMESTRE_2027, TARIFARIO_2027),
    [],
  );
});

test("D10 - rechaza identificadores inválidos", () => {
  assert.throws(() =>
    listarCursosElegiblesConfiguracionMasiva(
      CURSOS,
      "INVALIDO",
      TARIFARIO_2026,
    ),
  );
});

test("D11 - rechaza cursos duplicados en selección elegible", () => {
  assert.throws(() =>
    listarCursosElegiblesConfiguracionMasiva(
      [CURSO_C, CURSO_C],
      SEMESTRE_2026,
      TARIFARIO_2026,
    ),
  );
});
