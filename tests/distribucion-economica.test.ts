import test from "node:test";
import assert from "node:assert/strict";

import {
  validarImporteDistribucion,
  validarGruposDistribucion,
  distribuirImporteProporcional,
  distribuirImporteEntreCursos,
  obtenerMapaDistribucion,
  sumarImportesDistribuidos,
} from "../src/utils/distribucion-economica.ts";

// =============================================
// VALIDACIONES MONETARIAS
// =============================================

test("DE-01. Convierte soles a centimos", () => {
  assert.equal(validarImporteDistribucion("49900.00"), 4990000n);
});

test("DE-02. Permite importe cero", () => {
  assert.equal(validarImporteDistribucion("0.00"), 0n);
});

test("DE-03. Rechaza importe negativo", () => {
  assert.throws(
    () => validarImporteDistribucion("-1.00"),
    /IMPORTE_DISTRIBUCION_INVALIDO/,
  );
});

test("DE-04. Rechaza mas de dos decimales", () => {
  assert.throws(
    () => validarImporteDistribucion("1.125"),
    /IMPORTE_DISTRIBUCION_INVALIDO/,
  );
});

test("DE-05. Rechaza importes invalidos", () => {
  for (const valor of [null, undefined, "", "texto", NaN, Infinity, {}]) {
    assert.throws(
      () => validarImporteDistribucion(valor),
      /IMPORTE_DISTRIBUCION_INVALIDO/,
    );
  }
});

// =============================================
// VALIDACION DE GRUPOS
// =============================================

test("DE-06. Acepta grupos validos", () => {
  assert.deepEqual(
    validarGruposDistribucion([
      { id: "A", peso: 1 },
      { id: "B", peso: 2 },
    ]),
    [
      { id: "A", peso: 1 },
      { id: "B", peso: 2 },
    ],
  );
});

test("DE-07. Rechaza identificadores duplicados", () => {
  assert.throws(
    () =>
      validarGruposDistribucion([
        { id: "A", peso: 1 },
        { id: "A", peso: 2 },
      ]),
    /GRUPO_DISTRIBUCION_DUPLICADO/,
  );
});

test("DE-08. Rechaza identificador vacio", () => {
  assert.throws(
    () => validarGruposDistribucion([{ id: "", peso: 1 }]),
    /IDENTIFICADOR_DISTRIBUCION_INVALIDO/,
  );
});

test("DE-09. Rechaza peso negativo", () => {
  assert.throws(
    () => validarGruposDistribucion([{ id: "A", peso: -1 }]),
    /PESO_DISTRIBUCION_INVALIDO/,
  );
});

test("DE-10. Rechaza peso fraccionario", () => {
  assert.throws(
    () => validarGruposDistribucion([{ id: "A", peso: 1.5 }]),
    /PESO_DISTRIBUCION_INVALIDO/,
  );
});

test("DE-11. Permite peso cero", () => {
  assert.deepEqual(validarGruposDistribucion([{ id: "A", peso: 0 }]), [
    { id: "A", peso: 0 },
  ]);
});

// =============================================
// DISTRIBUCION PROPORCIONAL
// =============================================

test("DE-12. Distribuye importes iguales", () => {
  const resultado = distribuirImporteProporcional("100.00", [
    { id: "A", peso: 1 },
    { id: "B", peso: 1 },
  ]);

  assert.deepEqual(
    resultado.grupos.map((g) => g.monto),
    ["50.00", "50.00"],
  );

  assert.equal(resultado.monto_distribuido, "100.00");
});

test("DE-13. Distribuye pesos diferentes", () => {
  const resultado = distribuirImporteProporcional("100.00", [
    { id: "A", peso: 1 },
    { id: "B", peso: 3 },
  ]);

  assert.deepEqual(
    resultado.grupos.map((g) => g.monto),
    ["25.00", "75.00"],
  );
});

test("DE-14. Ajusta diferencia de un centimo", () => {
  const resultado = distribuirImporteProporcional("100.00", [
    { id: "A", peso: 1 },
    { id: "B", peso: 1 },
    { id: "C", peso: 1 },
  ]);

  assert.deepEqual(
    resultado.grupos.map((g) => g.monto),
    ["33.34", "33.33", "33.33"],
  );

  assert.equal(resultado.monto_distribuido, "100.00");
});

test("DE-15. Prioriza el mayor residuo", () => {
  const resultado = distribuirImporteProporcional("0.05", [
    { id: "A", peso: 1 },
    { id: "B", peso: 2 },
  ]);

  assert.deepEqual(
    resultado.grupos.map((g) => g.monto),
    ["0.02", "0.03"],
  );
});

test("DE-16. Distribuye un centimo entre tres grupos", () => {
  const resultado = distribuirImporteEntreCursos("0.01", ["A", "B", "C"]);

  assert.deepEqual(
    resultado.grupos.map((g) => g.monto),
    ["0.01", "0.00", "0.00"],
  );
});

test("DE-17. No asigna importes a pesos cero", () => {
  const resultado = distribuirImporteProporcional("100.00", [
    { id: "A", peso: 0 },
    { id: "B", peso: 1 },
  ]);

  assert.deepEqual(
    resultado.grupos.map((g) => g.monto),
    ["0.00", "100.00"],
  );
});

test("DE-18. Distribuye monto cero", () => {
  const resultado = distribuirImporteEntreCursos("0.00", ["A", "B"]);

  assert.equal(resultado.monto_distribuido, "0.00");

  assert.equal(resultado.distribucion_completa, true);
});

// =============================================
// IMPORTES NO DISTRIBUIDOS
// =============================================

test("DE-19. Conserva importe sin grupos", () => {
  const resultado = distribuirImporteEntreCursos("2000.00", []);

  assert.equal(resultado.monto_distribuido, "0.00");

  assert.equal(resultado.monto_no_distribuido, "2000.00");

  assert.equal(resultado.distribucion_completa, false);
});

test("DE-20. Conserva importe sin pesos positivos", () => {
  const resultado = distribuirImporteProporcional("100.00", [
    { id: "A", peso: 0 },
    { id: "B", peso: 0 },
  ]);

  assert.equal(resultado.monto_no_distribuido, "100.00");

  assert.equal(resultado.distribucion_completa, false);
});

test("DE-21. Permite importe cero sin cursos", () => {
  const resultado = distribuirImporteEntreCursos("0.00", []);

  assert.equal(resultado.monto_no_distribuido, "0.00");

  assert.equal(resultado.distribucion_completa, true);
});

// =============================================
// CONSISTENCIA Y ORDEN
// =============================================

test("DE-22. Mantiene distribucion al cambiar orden", () => {
  const primero = obtenerMapaDistribucion(
    distribuirImporteEntreCursos("100.00", ["A", "B", "C"]),
  );

  const segundo = obtenerMapaDistribucion(
    distribuirImporteEntreCursos("100.00", ["C", "B", "A"]),
  );

  for (const id of ["A", "B", "C"]) {
    assert.equal(primero.get(id), segundo.get(id));
  }
});

test("DE-23. Conserva precision monetaria", () => {
  assert.equal(sumarImportesDistribuidos(["0.10", "0.20", "0.30"]), "0.60");
});

test("DE-24. Suma importes vacios", () => {
  assert.equal(sumarImportesDistribuidos([]), "0.00");
});

test("DE-25. Rechaza cursos duplicados", () => {
  assert.throws(
    () => distribuirImporteEntreCursos("100.00", ["A", "A"]),
    /GRUPO_DISTRIBUCION_DUPLICADO/,
  );
});

// =============================================
// EJEMPLOS INSTITUCIONALES REFERENCIALES
// =============================================

const CICLOS = [
  { id: "ciclo-2", peso: 7 },
  { id: "ciclo-4", peso: 81 },
  { id: "ciclo-6", peso: 45 },
  { id: "ciclo-8", peso: 12 },
];

test("DE-26. Distribuye monto equipo extras", () => {
  const resultado = distribuirImporteProporcional("49900.00", CICLOS);

  assert.deepEqual(
    resultado.grupos.map((g) => g.monto),
    ["2408.97", "27875.17", "15486.21", "4129.65"],
  );

  assert.equal(resultado.monto_distribuido, "49900.00");
});

test("DE-27. Distribuye monto disenadores externos", () => {
  const resultado = distribuirImporteProporcional("19980.00", CICLOS);

  assert.deepEqual(
    resultado.grupos.map((g) => g.monto),
    ["964.55", "11161.24", "6200.69", "1653.52"],
  );

  assert.equal(resultado.monto_distribuido, "19980.00");
});

test("DE-28. Distribuye entre 145 cursos", () => {
  const cursos = Array.from(
    { length: 145 },
    (_, i) => `curso-${String(i + 1).padStart(3, "0")}`,
  );

  const resultado = distribuirImporteEntreCursos("49900.00", cursos);

  assert.equal(resultado.grupos.length, 145);

  assert.equal(
    sumarImportesDistribuidos(resultado.grupos.map((g) => g.monto)),
    "49900.00",
  );
});

test("DE-29. Conserva total al agrupar cursos", () => {
  const resultado = distribuirImporteEntreCursos("100.00", ["A", "B", "C"]);

  const mapa = obtenerMapaDistribucion(resultado);

  const escuela1 = sumarImportesDistribuidos([mapa.get("A")!, mapa.get("B")!]);

  const escuela2 = sumarImportesDistribuidos([mapa.get("C")!]);

  assert.equal(sumarImportesDistribuidos([escuela1, escuela2]), "100.00");
});

test("DE-30. Conserva importes monetarios elevados", () => {
  const resultado = distribuirImporteEntreCursos("999999999999.99", [
    "A",
    "B",
    "C",
  ]);

  assert.equal(resultado.monto_distribuido, "999999999999.99");

  assert.equal(resultado.monto_no_distribuido, "0.00");
});
