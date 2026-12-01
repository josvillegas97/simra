import { test } from "node:test";

import assert from "node:assert/strict";

import {
  solesACentimos,
  centimosASolesTexto,
  centimosASoles,
  formatearCentimos,
  formatearMoneda,
  validarCantidadEntera,
  calcularSubtotalCentimos,
  sumarImportesCentimos,
  restarImportesCentimos,
} from "../src/utils/moneda.ts";

// =============================================
// 1. CONVERSIÓN DE SOLES A CÉNTIMOS
// =============================================

test("Convertir soles enteros a céntimos", () => {
  assert.equal(solesACentimos(300), BigInt(30000));
});

test("Convertir soles con decimales a céntimos", () => {
  assert.equal(solesACentimos(150.25), BigInt(15025));
});

test("Convertir importes recibidos como texto", () => {
  assert.equal(solesACentimos("150.25"), BigInt(15025));
});

test("Convertir un importe igual a cero", () => {
  assert.equal(solesACentimos(0), BigInt(0));
});

test("Convertir importes negativos", () => {
  assert.equal(solesACentimos("-50.25"), BigInt(-5025));
});

// =============================================
// 2. CONVERSIÓN DE CÉNTIMOS A SOLES
// =============================================

test("Convertir céntimos a texto decimal", () => {
  assert.equal(centimosASolesTexto(BigInt(15025)), "150.25");
});

test("Conservar los dos decimales monetarios", () => {
  assert.equal(centimosASolesTexto(BigInt(30000)), "300.00");
});

test("Convertir un importe negativo a texto", () => {
  assert.equal(centimosASolesTexto(BigInt(-25)), "-0.25");
});

test("Convertir céntimos a número", () => {
  assert.equal(centimosASoles(BigInt(15025)), 150.25);
});

// =============================================
// 3. CÁLCULO DE SUBTOTALES
// =============================================

test("Calcular subtotal de cuatro videos", () => {
  assert.equal(calcularSubtotalCentimos(150, 4), BigInt(60000));
});

test("Calcular subtotal con precisión decimal", () => {
  assert.equal(calcularSubtotalCentimos(150.25, 4), BigInt(60100));
});

test("Aceptar un monto unitario igual a cero", () => {
  assert.equal(calcularSubtotalCentimos(0, 4), BigInt(0));
});

// =============================================
// 4. SUMAS Y DIFERENCIAS MONETARIAS
// =============================================

test("Sumar 0.10 y 0.20 sin pérdida de precisión", () => {
  assert.equal(sumarImportesCentimos([0.1, 0.2]), BigInt(30));
});

test("Sumar múltiples importes monetarios", () => {
  assert.equal(sumarImportesCentimos([240, 300, 500]), BigInt(104000));
});

test("Calcular una diferencia económica", () => {
  assert.equal(restarImportesCentimos(300, 90), BigInt(21000));
});

test("Permitir una diferencia económica negativa", () => {
  assert.equal(restarImportesCentimos(100, 150), BigInt(-5000));
});

// =============================================
// 5. COSTOS REFERENCIALES INSTITUCIONALES
// =============================================

test("Costo referencial hasta 2 créditos", () => {
  const importes = [
    calcularSubtotalCentimos(240, 1),

    calcularSubtotalCentimos(300, 1),

    calcularSubtotalCentimos(1000, 1),

    calcularSubtotalCentimos(500, 1),

    calcularSubtotalCentimos(150, 1),

    calcularSubtotalCentimos(150, 4),
  ];

  const total = importes.reduce(
    (acumulado, importe) => acumulado + importe,

    BigInt(0),
  );

  assert.equal(total, BigInt(279000));
});

test("Costo referencial de 3 a 5 créditos", () => {
  const total = sumarImportesCentimos([240, 300, 1300, 500, 150, 600]);

  assert.equal(total, BigInt(309000));
});

test("Costo referencial de 6 o más créditos", () => {
  const total = sumarImportesCentimos([240, 300, 1600, 500, 150, 600]);

  assert.equal(total, BigInt(339000));
});

// =============================================
// 6. VALIDACIÓN DE IMPORTES INVÁLIDOS
// =============================================

test("Rechazar importes con más de dos decimales", () => {
  assert.throws(() => {
    solesACentimos("150.255");
  });
});

test("Rechazar importes vacíos", () => {
  assert.throws(() => {
    solesACentimos("");
  });
});

test("Rechazar importes no numéricos", () => {
  assert.throws(() => {
    solesACentimos("importe inválido");
  });
});

test("Rechazar valores NaN", () => {
  assert.throws(() => {
    solesACentimos(Number.NaN);
  });
});

test("Rechazar valores infinitos", () => {
  assert.throws(() => {
    solesACentimos(Number.POSITIVE_INFINITY);
  });
});

test("Rechazar montos unitarios negativos", () => {
  assert.throws(() => {
    calcularSubtotalCentimos(-150, 4);
  });
});

// =============================================
// 7. VALIDACIÓN DE CANTIDADES
// =============================================

test("Aceptar cantidades enteras positivas", () => {
  assert.doesNotThrow(() => {
    validarCantidadEntera(4);
  });
});

test("Rechazar cantidades iguales a cero", () => {
  assert.throws(() => {
    validarCantidadEntera(0);
  });
});

test("Rechazar cantidades negativas", () => {
  assert.throws(() => {
    validarCantidadEntera(-1);
  });
});

test("Rechazar cantidades fraccionarias", () => {
  assert.throws(() => {
    validarCantidadEntera(1.5);
  });
});

// =============================================
// 8. FORMATO MONETARIO
// =============================================

test("Formatear correctamente la moneda peruana", () => {
  const esperado = new Intl.NumberFormat("es-PE", {
    style: "currency",

    currency: "PEN",

    minimumFractionDigits: 2,

    maximumFractionDigits: 2,
  }).format(150.25);

  assert.equal(formatearMoneda(150.25), esperado);
});

test("Formatear directamente desde céntimos", () => {
  assert.equal(
    formatearCentimos(BigInt(15025)),

    formatearMoneda(150.25),
  );
});

// =============================================
// 9. IMPORTES DE GRAN MAGNITUD
// =============================================

test("Conservar precisión en importes elevados", () => {
  const importe = "999999999999999.99";

  const centimos = solesACentimos(importe);

  assert.equal(
    centimosASolesTexto(centimos),

    importe,
  );
});

test("Rechazar conversiones numéricas inseguras", () => {
  assert.throws(() => {
    centimosASoles(BigInt("999999999999999999"));
  });
});

test("Calcular subtotales elevados sin perder precisión", () => {
  const resultado = calcularSubtotalCentimos(
    "9999999999.99",

    2147483647,
  );

  const esperado = BigInt("999999999999") * BigInt("2147483647");

  assert.equal(resultado, esperado);
});
