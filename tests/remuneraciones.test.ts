import test from "node:test";
import assert from "node:assert/strict";

import {
  validarModalidadCalculo,
  validarEstadoAdministrativo,
  validarMontoBase,
  validarMontoRemuneracion,
  validarPorcentajeDescuento,
  normalizarTextoRemuneracion,
  calcularDescuentoPorcentualCentimos,
  calcularRemuneracion,
  calcularSaldoPendienteRemuneracion,
  obtenerEstadoPagoRemuneracion,
  validarCrearRemuneracionInput,
  validarActualizarRemuneracionInput,
  validarActualizarEstadoRemuneracionInput,
} from "../src/utils/remuneraciones.ts";

import type { DatosCalculoRemuneracion } from "../src/types/remuneracion.ts";

// =============================================
// DATOS DE REFERENCIA
// =============================================

const TRABAJO_ID = "84d4b0d4-d5a1-455e-9d1b-7cab3935a2eb";

const REMUNERACION_ID = "d75707ba-cf99-451a-8203-9beac440029f";

const VERSION = "2026-12-03T10:00:00.000000+00:00";

const DATOS_BASE: DatosCalculoRemuneracion = {
  monto_base: "300.00",
  modalidad_calculo: "completo",
  porcentaje_descuento: null,
  monto_personalizado: null,
  justificacion_ajuste: null,
  monto_desembolsado: "0.00",
};

// =============================================
// MODALIDADES Y ESTADOS
// =============================================

test("01. Valida modalidad completa", () => {
  assert.equal(validarModalidadCalculo("completo"), "completo");
});

test("02. Valida modalidad porcentual", () => {
  assert.equal(validarModalidadCalculo("porcentual"), "porcentual");
});

test("03. Valida modalidad personalizada", () => {
  assert.equal(validarModalidadCalculo("personalizado"), "personalizado");
});

test("04. Rechaza modalidad desconocida", () => {
  assert.throws(
    () => validarModalidadCalculo("otro"),
    /MODALIDAD_REMUNERACION_INVALIDA/,
  );
});

test("05. Valida los tres estados administrativos", () => {
  for (const estado of ["Pendiente", "En proceso", "Aprobado"]) {
    assert.equal(validarEstadoAdministrativo(estado), estado);
  }
});

test("06. Rechaza estado administrativo desconocido", () => {
  assert.throws(
    () => validarEstadoAdministrativo("Pagado"),
    /ESTADO_ADMINISTRATIVO_INVALIDO/,
  );
});

// =============================================
// IMPORTES Y PORCENTAJES
// =============================================

test("07. Convierte el importe base a centimos", () => {
  assert.equal(validarMontoBase("300.00"), 30000n);
});

test("08. Permite importe cero", () => {
  assert.equal(validarMontoRemuneracion("0.00"), 0n);
});

test("09. Rechaza importe negativo", () => {
  assert.throws(
    () => validarMontoRemuneracion("-1.00"),
    /MONTO_REMUNERACION_INVALIDO/,
  );
});

test("10. Rechaza importes con tres decimales", () => {
  assert.throws(
    () => validarMontoRemuneracion("10.123"),
    /MONTO_REMUNERACION_INVALIDO/,
  );
});

test("11. Respeta el limite monetario de Supabase", () => {
  assert.equal(validarMontoRemuneracion("9999999999.99"), 999999999999n);
});

test("12. Rechaza importes superiores al limite", () => {
  assert.throws(
    () => validarMontoRemuneracion("10000000000.00"),
    /MONTO_REMUNERACION_INVALIDO/,
  );
});

test("13. Permite descuento del 100 por ciento", () => {
  assert.equal(validarPorcentajeDescuento(100), 100);
});

test("14. Permite porcentajes con dos decimales", () => {
  assert.equal(validarPorcentajeDescuento(12.55), 12.55);
});

test("15. Rechaza porcentajes invalidos", () => {
  for (const porcentaje of [0, -10, 101, 12.555, NaN, Infinity]) {
    assert.throws(
      () => validarPorcentajeDescuento(porcentaje),
      /PORCENTAJE_DESCUENTO_INVALIDO/,
    );
  }
});

// =============================================
// NORMALIZACION DE TEXTO
// =============================================

test("16. Normaliza espacios en observaciones", () => {
  assert.equal(normalizarTextoRemuneracion("  Observacion  "), "Observacion");
});

test("17. Convierte texto vacio en null", () => {
  assert.equal(normalizarTextoRemuneracion("   "), null);
});

test("18. Rechaza texto no valido", () => {
  assert.throws(
    () => normalizarTextoRemuneracion(123),
    /TEXTO_REMUNERACION_INVALIDO/,
  );
});

// =============================================
// PRECISION MONETARIA
// =============================================

test("19. Calcula descuento porcentual exacto", () => {
  assert.equal(calcularDescuentoPorcentualCentimos(30000n, 20), 6000n);
});

test("20. Redondea medio centimo hacia arriba", () => {
  assert.equal(calcularDescuentoPorcentualCentimos(1n, 50), 1n);
});

test("21. Calcula descuentos con porcentajes decimales", () => {
  assert.equal(calcularDescuentoPorcentualCentimos(30000n, 12.55), 3765n);
});

// =============================================
// CALCULO DE REMUNERACIONES
// =============================================

test("22. Reconoce el importe completo de un MDI", () => {
  const resultado = calcularRemuneracion(DATOS_BASE);

  assert.equal(resultado.monto_base, "300.00");
  assert.equal(resultado.monto_final, "300.00");
  assert.equal(resultado.monto_descuento, "0.00");
  assert.equal(resultado.saldo_pendiente, "300.00");
});

test("23. Aplica descuento del 20 por ciento", () => {
  const resultado = calcularRemuneracion({
    ...DATOS_BASE,
    modalidad_calculo: "porcentual",
    porcentaje_descuento: 20,
    justificacion_ajuste: "Cumplimiento parcial",
  });

  assert.equal(resultado.monto_final, "240.00");
  assert.equal(resultado.monto_descuento, "60.00");
});

test("24. Aplica descuento del 50 por ciento", () => {
  const resultado = calcularRemuneracion({
    ...DATOS_BASE,
    modalidad_calculo: "porcentual",
    porcentaje_descuento: 50,
    justificacion_ajuste: "MDI incompleto",
  });

  assert.equal(resultado.monto_final, "150.00");
  assert.equal(resultado.monto_descuento, "150.00");
});

test("25. Reconoce un monto personalizado", () => {
  const resultado = calcularRemuneracion({
    ...DATOS_BASE,
    modalidad_calculo: "personalizado",
    monto_personalizado: "200.00",
    justificacion_ajuste: "Ajuste por revision",
  });

  assert.equal(resultado.monto_final, "200.00");
  assert.equal(resultado.monto_descuento, "100.00");
});

test("26. Permite descuento total justificado", () => {
  const resultado = calcularRemuneracion({
    ...DATOS_BASE,
    modalidad_calculo: "porcentual",
    porcentaje_descuento: 100,
    justificacion_ajuste: "Material no aprobado",
  });

  assert.equal(resultado.monto_final, "0.00");
  assert.equal(resultado.monto_descuento, "300.00");
  assert.equal(resultado.estado_pago, "sin_importe");
});

test("27. Rechaza descuento sin justificacion", () => {
  assert.throws(
    () =>
      calcularRemuneracion({
        ...DATOS_BASE,
        modalidad_calculo: "porcentual",
        porcentaje_descuento: 20,
      }),
    /JUSTIFICACION_AJUSTE_REQUERIDA/,
  );
});

test("28. Rechaza monto superior al importe base", () => {
  assert.throws(
    () =>
      calcularRemuneracion({
        ...DATOS_BASE,
        modalidad_calculo: "personalizado",
        monto_personalizado: "350.00",
      }),
    /MONTO_REMUNERACION_INVALIDO/,
  );
});

test("29. Protege el dinero desembolsado", () => {
  assert.throws(
    () =>
      calcularRemuneracion({
        ...DATOS_BASE,
        modalidad_calculo: "personalizado",
        monto_personalizado: "100.00",
        monto_desembolsado: "150.00",
        justificacion_ajuste: "Ajuste",
      }),
    /MONTO_INFERIOR_A_DESEMBOLSADO/,
  );
});

test("30. Permite ajustar hasta el importe desembolsado", () => {
  const resultado = calcularRemuneracion({
    ...DATOS_BASE,
    modalidad_calculo: "personalizado",
    monto_personalizado: "150.00",
    monto_desembolsado: "150.00",
    justificacion_ajuste: "Ajuste final",
  });

  assert.equal(resultado.saldo_pendiente, "0.00");
  assert.equal(resultado.estado_pago, "pagado");
});

test("31. Pago completo elimina datos del descuento", () => {
  const resultado = calcularRemuneracion({
    ...DATOS_BASE,
    porcentaje_descuento: 20,
    justificacion_ajuste: "Descuento anterior",
  });

  assert.equal(resultado.porcentaje_descuento, null);
  assert.equal(resultado.justificacion_ajuste, null);
  assert.equal(resultado.monto_descuento, "0.00");
});

test("32. Permite remuneracion base cero", () => {
  const resultado = calcularRemuneracion({
    ...DATOS_BASE,
    monto_base: "0.00",
  });

  assert.equal(resultado.monto_final, "0.00");
  assert.equal(resultado.estado_pago, "sin_importe");
});

// =============================================
// SALDOS Y ESTADOS DE PAGO
// =============================================

test("33. Calcula saldo pendiente correctamente", () => {
  assert.equal(
    calcularSaldoPendienteRemuneracion("300.00", "100.00"),
    "200.00",
  );
});

test("34. Rechaza desembolso superior al reconocido", () => {
  assert.throws(
    () => calcularSaldoPendienteRemuneracion("100.00", "150.00"),
    /MONTO_INFERIOR_A_DESEMBOLSADO/,
  );
});

test("35. Identifica remuneracion sin desembolso", () => {
  assert.equal(
    obtenerEstadoPagoRemuneracion("300.00", "0.00"),
    "sin_desembolso",
  );
});

test("36. Identifica pago parcial", () => {
  assert.equal(obtenerEstadoPagoRemuneracion("300.00", "100.00"), "parcial");
});

test("37. Identifica pago completo", () => {
  assert.equal(obtenerEstadoPagoRemuneracion("300.00", "300.00"), "pagado");
});

test("38. Identifica remuneracion sin importe", () => {
  assert.equal(obtenerEstadoPagoRemuneracion("0.00", "0.00"), "sin_importe");
});

// =============================================
// VALIDACION DE OPERACIONES
// =============================================

test("39. Valida creacion de remuneracion", () => {
  const resultado = validarCrearRemuneracionInput({
    trabajo_id: TRABAJO_ID,
    trabajo_updated_at_esperado: VERSION,
    modalidad_calculo: "completo",
    observacion: "Registro inicial",
  });

  assert.equal(resultado.trabajo_id, TRABAJO_ID);
  assert.equal(resultado.modalidad_calculo, "completo");
  assert.equal(resultado.porcentaje_descuento, null);
});

test("40. Valida ajuste economico personalizado", () => {
  const resultado = validarActualizarRemuneracionInput({
    id: REMUNERACION_ID,
    updated_at_esperado: VERSION,
    modalidad_calculo: "personalizado",
    monto_personalizado: "150",
    justificacion_ajuste: "MDI incompleto",
  });

  assert.equal(resultado.monto_personalizado, "150.00");
});

test("41. Rechaza identificador de trabajo invalido", () => {
  assert.throws(() =>
    validarCrearRemuneracionInput({
      trabajo_id: "invalido",
      trabajo_updated_at_esperado: VERSION,
      modalidad_calculo: "completo",
    }),
  );
});

test("42. Rechaza version invalida", () => {
  assert.throws(() =>
    validarActualizarRemuneracionInput({
      id: REMUNERACION_ID,
      updated_at_esperado: "invalido",
      modalidad_calculo: "completo",
    }),
  );
});

test("43. Valida cambio de estado administrativo", () => {
  const resultado = validarActualizarEstadoRemuneracionInput({
    id: REMUNERACION_ID,
    updated_at_esperado: VERSION,
    estado_administrativo: "Aprobado",
  });

  assert.equal(resultado.estado_administrativo, "Aprobado");
});

test("44. Rechaza estado de pago como estado administrativo", () => {
  assert.throws(
    () =>
      validarActualizarEstadoRemuneracionInput({
        id: REMUNERACION_ID,
        updated_at_esperado: VERSION,
        estado_administrativo: "Pagado",
      }),
    /ESTADO_ADMINISTRATIVO_INVALIDO/,
  );
});

test("45. Rechaza datos de entrada no validos", () => {
  for (const valor of [null, [], "texto", 123]) {
    assert.throws(
      () => validarCrearRemuneracionInput(valor),
      /DATOS_REMUNERACION_INVALIDOS/,
    );
  }
});
