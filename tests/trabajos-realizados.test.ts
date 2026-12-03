import { test } from "node:test";
import assert from "node:assert/strict";

import {
  validarIdTrabajoRealizado,
  validarCantidadTrabajo,
  validarHorasTrabajo,
  normalizarObservacionTrabajo,
  validarCantidadAcumuladaTrabajo,
  calcularCantidadPendienteTrabajo,
  validarDisponibilidadTrabajo,
  obtenerEstadoCumplimientoTrabajo,
  calcularRemuneracionBaseTrabajo,
  calcularResumenEconomicoTrabajo,
  validarVersionTrabajo,
  validarCrearTrabajoRealizado,
  validarActualizarTrabajoRealizado,
  validarEliminarTrabajoRealizado,
} from "../src/utils/trabajos-realizados.ts";

const ID = "12345678-1234-1234-1234-123456789abc";

const VERSION = "2026-12-02T15:30:00.123456+00:00";

// =============================================
// IDENTIFICADORES
// =============================================

test("01 - Aceptar UUID valido", () => {
  assert.equal(validarIdTrabajoRealizado(ID), ID);
});

test("02 - Normalizar UUID en mayusculas", () => {
  assert.equal(validarIdTrabajoRealizado(ID.toUpperCase()), ID);
});

test("03 - Rechazar UUID invalido", () => {
  assert.throws(() => validarIdTrabajoRealizado("incorrecto"));
});

// =============================================
// CANTIDADES
// =============================================

test("04 - Aceptar cantidad positiva", () => {
  assert.equal(validarCantidadTrabajo(3), 3);
});

test("05 - Rechazar cantidad cero", () => {
  assert.throws(() => validarCantidadTrabajo(0));
});

test("06 - Rechazar cantidad negativa", () => {
  assert.throws(() => validarCantidadTrabajo(-1));
});

test("07 - Rechazar cantidad fraccionaria", () => {
  assert.throws(() => validarCantidadTrabajo(1.5));
});

test("08 - Rechazar cantidad como texto", () => {
  assert.throws(() => validarCantidadTrabajo("3"));
});

test("09 - Rechazar cantidad superior al limite", () => {
  assert.throws(() => validarCantidadTrabajo(100_000_000));
});

test("10 - Aceptar cantidad maxima", () => {
  assert.equal(validarCantidadTrabajo(99_999_999), 99_999_999);
});

// =============================================
// HORAS
// =============================================

test("11 - Aceptar cero horas", () => {
  assert.equal(validarHorasTrabajo(0), 0);
});

test("12 - Aceptar horas decimales", () => {
  assert.equal(validarHorasTrabajo(4.25), 4.25);
});

test("13 - Rechazar horas negativas", () => {
  assert.throws(() => validarHorasTrabajo(-2));
});

test("14 - Rechazar mas de dos decimales", () => {
  assert.throws(() => validarHorasTrabajo(4.125));
});

test("15 - Rechazar horas no finitas", () => {
  assert.throws(() => validarHorasTrabajo(Infinity));
});

// =============================================
// OBSERVACIONES
// =============================================

test("16 - Normalizar espacios de observacion", () => {
  assert.equal(
    normalizarObservacionTrabajo("  Entrega parcial  "),
    "Entrega parcial",
  );
});

test("17 - Convertir observacion vacia a null", () => {
  assert.equal(normalizarObservacionTrabajo("   "), null);
});

test("18 - Aceptar observacion nula", () => {
  assert.equal(normalizarObservacionTrabajo(null), null);
});

test("19 - Rechazar observacion numerica", () => {
  assert.throws(() => normalizarObservacionTrabajo(123));
});

// =============================================
// CANTIDADES ACUMULADAS
// =============================================

test("20 - Aceptar acumulado cero", () => {
  assert.equal(validarCantidadAcumuladaTrabajo(0), 0);
});

test("21 - Rechazar acumulado negativo", () => {
  assert.throws(() => validarCantidadAcumuladaTrabajo(-1));
});

test("22 - Calcular cantidad pendiente", () => {
  assert.equal(calcularCantidadPendienteTrabajo(8, 3), 5);
});

test("23 - Calcular cantidad completada", () => {
  assert.equal(calcularCantidadPendienteTrabajo(8, 8), 0);
});

test("24 - Rechazar acumulado superior al requerido", () => {
  assert.throws(() => calcularCantidadPendienteTrabajo(8, 9));
});

test("25 - Aceptar nueva entrega disponible", () => {
  assert.doesNotThrow(() => validarDisponibilidadTrabajo(8, 3, 5));
});

test("26 - Rechazar nueva entrega excesiva", () => {
  assert.throws(() => validarDisponibilidadTrabajo(8, 3, 6));
});

// =============================================
// ESTADOS DE CUMPLIMIENTO
// =============================================

test("27 - Estado pendiente", () => {
  assert.equal(obtenerEstadoCumplimientoTrabajo(8, 0), "pendiente");
});

test("28 - Estado parcial", () => {
  assert.equal(obtenerEstadoCumplimientoTrabajo(8, 3), "parcial");
});

test("29 - Estado completado", () => {
  assert.equal(obtenerEstadoCumplimientoTrabajo(8, 8), "completado");
});

// =============================================
// CALCULOS ECONOMICOS
// =============================================

test("30 - Calcular remuneracion base de videos", () => {
  assert.equal(calcularRemuneracionBaseTrabajo("150.00", 3), "450.00");
});

test("31 - Remuneracion sin trabajos realizados", () => {
  assert.equal(calcularRemuneracionBaseTrabajo("150.00", 0), "0.00");
});

test("32 - Mantener precision monetaria", () => {
  assert.equal(calcularRemuneracionBaseTrabajo("0.10", 3), "0.30");
});

test("33 - Aceptar tarifa cero", () => {
  assert.equal(calcularRemuneracionBaseTrabajo("0.00", 3), "0.00");
});

test("34 - Rechazar tarifa negativa", () => {
  assert.throws(() => calcularRemuneracionBaseTrabajo("-150.00", 3));
});

test("35 - Calcular resumen economico completo", () => {
  assert.deepEqual(calcularResumenEconomicoTrabajo(8, 3, "150.00"), {
    cantidad_requerida: 8,
    cantidad_realizada: 3,
    cantidad_pendiente: 5,
    monto_unitario: "150.00",
    costo_real: "1200.00",
    remuneracion_base: "450.00",
    importe_pendiente_ejecucion: "750.00",
    estado_cumplimiento: "parcial",
  });
});

// =============================================
// CONTROL DE VERSIONES
// =============================================

test("36 - Aceptar version PostgreSQL valida", () => {
  assert.equal(validarVersionTrabajo(VERSION), VERSION);
});

test("37 - Rechazar version vacia", () => {
  assert.throws(() => validarVersionTrabajo(""));
});

test("38 - Rechazar version inexistente", () => {
  assert.throws(() => validarVersionTrabajo(undefined));
});

test("39 - Rechazar version invalida", () => {
  assert.throws(() => validarVersionTrabajo("fecha incorrecta"));
});

// =============================================
// OPERACIONES DE REGISTRO
// =============================================

test("40 - Validar creacion de trabajo", () => {
  const resultado = validarCrearTrabajoRealizado({
    asignacion_id: ID,
    componente_id: ID,
    cantidad: 2,
    horas: 4.5,
    observacion: "Entrega parcial",
  });

  assert.equal(resultado.cantidad, 2);
  assert.equal(resultado.horas, 4.5);
});

test("41 - Rechazar creacion sin asignacion", () => {
  assert.throws(() =>
    validarCrearTrabajoRealizado({
      componente_id: ID,
      cantidad: 2,
      horas: 4,
    }),
  );
});

test("42 - Validar actualizacion con version", () => {
  const resultado = validarActualizarTrabajoRealizado({
    id: ID,
    updated_at_esperado: VERSION,
    cantidad: 3,
    horas: 6,
    observacion: null,
  });

  assert.equal(resultado.cantidad, 3);
  assert.equal(resultado.updated_at_esperado, VERSION);
});

test("43 - Rechazar actualizacion sin version", () => {
  assert.throws(() =>
    validarActualizarTrabajoRealizado({
      id: ID,
      cantidad: 3,
      horas: 6,
    }),
  );
});

test("44 - Validar eliminacion con version", () => {
  assert.deepEqual(
    validarEliminarTrabajoRealizado({
      id: ID,
      updated_at_esperado: VERSION,
    }),
    {
      id: ID,
      updated_at_esperado: VERSION,
    },
  );
});

test("45 - Rechazar eliminacion sin version", () => {
  assert.throws(() =>
    validarEliminarTrabajoRealizado({
      id: ID,
    }),
  );
});
