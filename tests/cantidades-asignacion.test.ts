import { test } from "node:test";
import assert from "node:assert/strict";

import { validarCantidadPersonalizadaAsignacion } from "../src/utils/cantidades-asignacion.ts";

// =============================================
// CANTIDADES PERMITIDAS
// =============================================

const cantidadesValidas = [null, 1, 2, 4, 8, 100, 99_999_999];

for (const cantidad of cantidadesValidas) {
  test(`Acepta cantidad: ${cantidad}`, () => {
    assert.equal(validarCantidadPersonalizadaAsignacion(cantidad), cantidad);
  });
}

// =============================================
// CANTIDADES NO PERMITIDAS
// =============================================

const cantidadesInvalidas: unknown[] = [
  0,
  -1,
  -100,
  0.5,
  1.5,
  4.25,
  99_999_999.5,
  100_000_000,
  Number.MAX_SAFE_INTEGER,
  NaN,
  Infinity,
  -Infinity,
  "4",
  "8",
  "",
  "null",
  undefined,
  true,
  false,
  {},
  [],
  [4],
];

for (const [indice, cantidad] of cantidadesInvalidas.entries()) {
  test(`Rechaza cantidad inválida ${indice + 1}: ${String(cantidad)}`, () => {
    assert.throws(
      () => validarCantidadPersonalizadaAsignacion(cantidad),
      /La cantidad personalizada debe ser/,
    );
  });
}
