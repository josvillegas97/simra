import test from "node:test";
import assert from "node:assert/strict";

import {
  validarModalidadPago,
  obtenerFechaActualPeru,
  validarFechaDesembolso,
  validarMontoDesembolso,
  validarDisponibilidadDesembolso,
  calcularDesembolso,
  sumarDesembolsos,
  verificarHistorialDesembolsos,
  validarRegistrarDesembolsoInput,
} from "../src/utils/desembolsos.ts";

import type { DatosCalculoDesembolso } from "../src/types/desembolso.ts";

// =============================================
// DATOS DE PRUEBA
// =============================================

const DATOS_BASE: DatosCalculoDesembolso = {
  monto_remuneracion: "240.00",
  monto_desembolsado: "0.00",
  modalidad_pago: "completo",
  monto_parcial: null,
};

const REGISTRO_BASE = {
  remuneracion_id: "874ed4e6-16d5-44ae-be69-05adbab23318",

  updated_at_esperado: "2026-12-04T10:00:00.000000+00:00",

  operacion_id: "f2da960e-a9a4-4e32-a05a-5482e7297e38",

  fecha: "2026-12-01",

  monto: "100.00",

  referencia: "TEST-001",

  observacion: null,
};

// =============================================
// MODALIDADES DE PAGO
// =============================================

test("01. Valida pago completo", () => {
  assert.equal(validarModalidadPago("completo"), "completo");
});

test("02. Valida pago parcial", () => {
  assert.equal(validarModalidadPago("parcial"), "parcial");
});

test("03. Rechaza modalidades invalidas", () => {
  for (const valor of ["otro", null, 123]) {
    assert.throws(() => validarModalidadPago(valor), /MODALIDAD_PAGO_INVALIDA/);
  }
});

// =============================================
// VALIDACION DE FECHAS
// =============================================

test("04. Obtiene la fecha segun horario peruano", () => {
  assert.equal(
    obtenerFechaActualPeru(new Date("2026-12-05T02:00:00Z")),
    "2026-12-04",
  );
});

test("05. Acepta fecha actual", () => {
  assert.equal(
    validarFechaDesembolso("2026-12-04", "2026-12-04"),
    "2026-12-04",
  );
});

test("06. Acepta fecha anterior", () => {
  assert.equal(
    validarFechaDesembolso("2026-12-01", "2026-12-04"),
    "2026-12-01",
  );
});

test("07. Rechaza fecha futura", () => {
  assert.throws(
    () => validarFechaDesembolso("2026-12-05", "2026-12-04"),
    /FECHA_DESEMBOLSO_INVALIDA/,
  );
});

test("08. Rechaza fechas inexistentes", () => {
  for (const fecha of [
    "2026-02-30",
    "2026-13-01",
    "2026-04-31",
    "0000-01-01",
  ]) {
    assert.throws(
      () => validarFechaDesembolso(fecha, "2026-12-04"),
      /FECHA_DESEMBOLSO_INVALIDA/,
    );
  }
});

test("09. Rechaza formatos de fecha invalidos", () => {
  for (const fecha of ["", "04/12/2026", "2026-1-1", null]) {
    assert.throws(
      () => validarFechaDesembolso(fecha),
      /FECHA_DESEMBOLSO_INVALIDA/,
    );
  }
});

// =============================================
// VALIDACION MONETARIA
// =============================================

test("10. Convierte desembolso a centimos", () => {
  assert.equal(validarMontoDesembolso("100.00"), 10000n);
});

test("11. Acepta un centimo", () => {
  assert.equal(validarMontoDesembolso("0.01"), 1n);
});

test("12. Rechaza desembolso cero", () => {
  assert.throws(
    () => validarMontoDesembolso("0.00"),
    /MONTO_DESEMBOLSO_INVALIDO/,
  );
});

test("13. Rechaza desembolsos negativos", () => {
  assert.throws(
    () => validarMontoDesembolso("-10.00"),
    /MONTO_DESEMBOLSO_INVALIDO/,
  );
});

test("14. Rechaza precision superior a dos decimales", () => {
  assert.throws(
    () => validarMontoDesembolso("100.125"),
    /MONTO_DESEMBOLSO_INVALIDO/,
  );
});

test("15. Rechaza importes superiores al limite", () => {
  assert.throws(
    () => validarMontoDesembolso("10000000000.00"),
    /MONTO_DESEMBOLSO_INVALIDO/,
  );
});

test("16. Rechaza importes no numericos", () => {
  for (const valor of ["", "texto", null, NaN, Infinity]) {
    assert.throws(
      () => validarMontoDesembolso(valor),
      /MONTO_DESEMBOLSO_INVALIDO/,
    );
  }
});

// =============================================
// CALCULOS DE DESEMBOLSOS
// =============================================

test("17. Calcula desembolso completo", () => {
  const resultado = calcularDesembolso(DATOS_BASE);

  assert.equal(resultado.monto_desembolso, "240.00");
  assert.equal(resultado.monto_desembolsado_final, "240.00");
  assert.equal(resultado.saldo_pendiente_final, "0.00");
  assert.equal(resultado.pago_completado, true);
});

test("18. Calcula primer desembolso parcial", () => {
  const resultado = calcularDesembolso({
    ...DATOS_BASE,
    modalidad_pago: "parcial",
    monto_parcial: "100.00",
  });

  assert.equal(resultado.monto_desembolso, "100.00");
  assert.equal(resultado.monto_desembolsado_final, "100.00");
  assert.equal(resultado.saldo_pendiente_final, "140.00");
  assert.equal(resultado.pago_completado, false);
});

test("19. Calcula segundo desembolso parcial", () => {
  const resultado = calcularDesembolso({
    ...DATOS_BASE,
    monto_desembolsado: "100.00",
    modalidad_pago: "parcial",
    monto_parcial: "50.00",
  });

  assert.equal(resultado.monto_desembolsado_final, "150.00");
  assert.equal(resultado.saldo_pendiente_final, "90.00");
});

test("20. Pago completo utiliza solamente el saldo", () => {
  const resultado = calcularDesembolso({
    ...DATOS_BASE,
    monto_desembolsado: "150.00",
  });

  assert.equal(resultado.monto_desembolso, "90.00");
  assert.equal(resultado.monto_desembolsado_final, "240.00");
  assert.equal(resultado.saldo_pendiente_final, "0.00");
});

test("21. Pago parcial igual al saldo completa el pago", () => {
  const resultado = calcularDesembolso({
    ...DATOS_BASE,
    monto_desembolsado: "150.00",
    modalidad_pago: "parcial",
    monto_parcial: "90.00",
  });

  assert.equal(resultado.pago_completado, true);
});

test("22. Rechaza desembolso superior al saldo", () => {
  assert.throws(
    () =>
      calcularDesembolso({
        ...DATOS_BASE,
        monto_desembolsado: "150.00",
        modalidad_pago: "parcial",
        monto_parcial: "100.00",
      }),
    /DESEMBOLSO_SUPERA_SALDO_PENDIENTE/,
  );
});

test("23. Rechaza desembolso sobre remuneracion pagada", () => {
  assert.throws(
    () =>
      calcularDesembolso({
        ...DATOS_BASE,
        monto_desembolsado: "240.00",
      }),
    /REMUNERACION_SIN_SALDO_PENDIENTE/,
  );
});

test("24. Rechaza desembolso sobre remuneracion cero", () => {
  assert.throws(
    () =>
      calcularDesembolso({
        ...DATOS_BASE,
        monto_remuneracion: "0.00",
      }),
    /REMUNERACION_SIN_SALDO_PENDIENTE/,
  );
});

test("25. Rechaza saldo financiero inconsistente", () => {
  assert.throws(
    () =>
      calcularDesembolso({
        ...DATOS_BASE,
        monto_desembolsado: "250.00",
      }),
    /SALDO_DESEMBOLSO_INCONSISTENTE/,
  );
});

test("26. Mantiene precision exacta en centimos", () => {
  const resultado = calcularDesembolso({
    ...DATOS_BASE,
    monto_remuneracion: "0.30",
    monto_desembolsado: "0.10",
    modalidad_pago: "parcial",
    monto_parcial: "0.20",
  });

  assert.equal(resultado.monto_desembolsado_final, "0.30");
  assert.equal(resultado.saldo_pendiente_final, "0.00");
});

// =============================================
// DISPONIBILIDAD FINANCIERA
// =============================================

test("27. Valida desembolso dentro del saldo", () => {
  assert.doesNotThrow(() =>
    validarDisponibilidadDesembolso("240.00", "150.00", "90.00"),
  );
});

test("28. Rechaza desembolso sin saldo suficiente", () => {
  assert.throws(
    () => validarDisponibilidadDesembolso("240.00", "150.00", "91.00"),
    /DESEMBOLSO_SUPERA_SALDO_PENDIENTE/,
  );
});

// =============================================
// HISTORIAL FINANCIERO
// =============================================

test("29. Suma correctamente varios desembolsos", () => {
  assert.equal(
    sumarDesembolsos([
      { monto: "100.00" },
      { monto: "50.00" },
      { monto: "90.00" },
    ]),
    "240.00",
  );
});

test("30. Historial vacio devuelve cero", () => {
  assert.equal(sumarDesembolsos([]), "0.00");
});

test("31. Verifica historial consistente", () => {
  assert.doesNotThrow(() =>
    verificarHistorialDesembolsos(
      [{ monto: "100.00" }, { monto: "50.00" }],
      "150.00",
    ),
  );
});

test("32. Rechaza historial inconsistente", () => {
  assert.throws(
    () =>
      verificarHistorialDesembolsos(
        [{ monto: "100.00" }, { monto: "50.00" }],
        "160.00",
      ),
    /HISTORIAL_DESEMBOLSOS_INCONSISTENTE/,
  );
});

test("33. Rechaza importes invalidos en historial", () => {
  assert.throws(
    () => sumarDesembolsos([{ monto: "-100.00" }]),
    /MONTO_DESEMBOLSO_INVALIDO/,
  );
});

// =============================================
// VALIDACION DE SOLICITUDES
// =============================================

test("34. Valida solicitud completa de desembolso", () => {
  const resultado = validarRegistrarDesembolsoInput(REGISTRO_BASE);

  assert.equal(resultado.remuneracion_id, REGISTRO_BASE.remuneracion_id);

  assert.equal(resultado.operacion_id, REGISTRO_BASE.operacion_id);

  assert.equal(resultado.monto, "100.00");
});

test("35. Normaliza importes y referencias", () => {
  const resultado = validarRegistrarDesembolsoInput({
    ...REGISTRO_BASE,
    monto: "100",
    referencia: "  TEST-002  ",
    observacion: "   ",
  });

  assert.equal(resultado.monto, "100.00");
  assert.equal(resultado.referencia, "TEST-002");
  assert.equal(resultado.observacion, null);
});

test("36. Rechaza identificador de remuneracion invalido", () => {
  assert.throws(() =>
    validarRegistrarDesembolsoInput({
      ...REGISTRO_BASE,
      remuneracion_id: "invalido",
    }),
  );
});

test("37. Rechaza identificador de operacion invalido", () => {
  assert.throws(() =>
    validarRegistrarDesembolsoInput({
      ...REGISTRO_BASE,
      operacion_id: "invalido",
    }),
  );
});

test("38. Rechaza version invalida", () => {
  assert.throws(() =>
    validarRegistrarDesembolsoInput({
      ...REGISTRO_BASE,
      updated_at_esperado: "invalido",
    }),
  );
});

test("39. Rechaza monto invalido en solicitud", () => {
  assert.throws(
    () =>
      validarRegistrarDesembolsoInput({
        ...REGISTRO_BASE,
        monto: "0.00",
      }),
    /MONTO_DESEMBOLSO_INVALIDO/,
  );
});

test("40. Rechaza estructuras de solicitud invalidas", () => {
  for (const valor of [null, [], "texto", 123]) {
    assert.throws(
      () => validarRegistrarDesembolsoInput(valor),
      /DATOS_DESEMBOLSO_INVALIDOS/,
    );
  }
});
