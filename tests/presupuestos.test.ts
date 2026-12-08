import test from "node:test";
import assert from "node:assert/strict";

import {
  validarImportePresupuestario,
  validarMontoPresupuesto,
  normalizarObservacionPresupuesto,
  obtenerAnioSemestre,
  validarAnioPresupuestario,
  calcularPorcentajeEjecucion,
  obtenerEstadoPresupuesto,
  calcularPresupuesto,
  sumarImportesPresupuestarios,
  calcularPresupuestoAnual,
  validarCrearPresupuestoInput,
  validarActualizarPresupuestoInput,
  validarAjustePresupuesto,
} from "../src/utils/presupuestos.ts";

import type {
  DatosCalculoPresupuesto,
  PresupuestoSemestral,
} from "../src/types/presupuesto.ts";

// =============================================
// DATOS DE PRUEBA
// =============================================

const SEMESTRE_ID = "661ab5a5-4ad6-4b04-a691-cdf962fe48d0";

const PRESUPUESTO_ID = "b6499cbd-6413-4657-a137-8f35ac97f441";

const VERSION = "2026-12-05T04:50:16.881786+00:00";

const DATOS_BASE: DatosCalculoPresupuesto = {
  monto_asignado: "350000.00",

  pago_docentes: "250000.00",

  pago_asesores: "40000.00",

  trabajos_extras: "10000.00",

  disenadores_externos: "20000.00",
};

// =============================================
// VALIDACIONES MONETARIAS
// =============================================

test("01. Convierte importes a centimos", () => {
  assert.equal(validarImportePresupuestario("350000.00"), 35000000n);
});

test("02. Permite presupuesto cero", () => {
  assert.equal(validarMontoPresupuesto("0.00"), 0n);
});

test("03. Rechaza presupuesto negativo", () => {
  assert.throws(
    () => validarMontoPresupuesto("-100"),
    /MONTO_PRESUPUESTO_INVALIDO/,
  );
});

test("04. Rechaza tres decimales", () => {
  assert.throws(
    () => validarMontoPresupuesto("100.125"),
    /MONTO_PRESUPUESTO_INVALIDO/,
  );
});

test("05. Acepta importe maximo", () => {
  assert.equal(validarMontoPresupuesto("999999999999.99"), 99999999999999n);
});

test("06. Rechaza importe superior al maximo", () => {
  assert.throws(
    () => validarMontoPresupuesto("1000000000000.00"),
    /MONTO_PRESUPUESTO_INVALIDO/,
  );
});

test("07. Rechaza valores no monetarios", () => {
  for (const valor of [null, undefined, "", "texto", NaN, Infinity, {}]) {
    assert.throws(
      () => validarImportePresupuestario(valor),
      /IMPORTE_PRESUPUESTARIO_INVALIDO/,
    );
  }
});

// =============================================
// OBSERVACIONES Y PERIODOS
// =============================================

test("08. Normaliza observaciones", () => {
  assert.equal(
    normalizarObservacionPresupuesto("  Ajuste TEST  "),
    "Ajuste TEST",
  );
});

test("09. Convierte observacion vacia en null", () => {
  assert.equal(normalizarObservacionPresupuesto("   "), null);
});

test("10. Rechaza observacion invalida", () => {
  assert.throws(
    () => normalizarObservacionPresupuesto(123),
    /OBSERVACION_PRESUPUESTO_INVALIDA/,
  );
});

test("11. Obtiene anio academico", () => {
  assert.equal(obtenerAnioSemestre("2027-1"), 2027);
});

test("12. Rechaza codigo academico invalido", () => {
  assert.throws(() => obtenerAnioSemestre("2027"), /CODIGO_SEMESTRE_INVALIDO/);
});

test("13. Valida anio presupuestario", () => {
  assert.equal(validarAnioPresupuestario(2027), 2027);

  assert.throws(
    () => validarAnioPresupuestario(2027.5),
    /ANIO_PRESUPUESTARIO_INVALIDO/,
  );
});

// =============================================
// CALCULOS PRESUPUESTARIOS
// =============================================

test("14. Calcula gasto total", () => {
  const resultado = calcularPresupuesto(DATOS_BASE);

  assert.equal(resultado.gasto_proyecto, "320000.00");
});

test("15. Calcula saldo disponible", () => {
  const resultado = calcularPresupuesto(DATOS_BASE);

  assert.equal(resultado.saldo_presupuestario, "30000.00");

  assert.equal(resultado.estado, "disponible");
});

test("16. Calcula ejecucion presupuestaria", () => {
  const resultado = calcularPresupuesto(DATOS_BASE);

  assert.equal(resultado.porcentaje_ejecucion, "91.43");
});

test("17. Calcula deficit presupuestario", () => {
  const resultado = calcularPresupuesto({
    ...DATOS_BASE,

    monto_asignado: "300000.00",
  });

  assert.equal(resultado.saldo_presupuestario, "-20000.00");

  assert.equal(resultado.estado, "deficit");

  assert.equal(resultado.porcentaje_ejecucion, "106.67");
});

test("18. Identifica presupuesto agotado", () => {
  const resultado = calcularPresupuesto({
    ...DATOS_BASE,

    monto_asignado: "320000.00",
  });

  assert.equal(resultado.estado, "agotado");

  assert.equal(resultado.saldo_presupuestario, "0.00");

  assert.equal(resultado.porcentaje_ejecucion, "100.00");
});

test("19. Presupuesto cero no tiene porcentaje", () => {
  const resultado = calcularPresupuesto({
    ...DATOS_BASE,

    monto_asignado: "0.00",
  });

  assert.equal(resultado.porcentaje_ejecucion, null);

  assert.equal(resultado.estado, "deficit");
});

test("20. Distingue presupuesto no registrado", () => {
  const resultado = calcularPresupuesto({
    ...DATOS_BASE,

    monto_asignado: null,
  });

  assert.equal(resultado.estado, "sin_presupuesto");

  assert.equal(resultado.saldo_presupuestario, null);

  assert.equal(resultado.gasto_proyecto, "320000.00");
});

test("21. Conserva gastos desconocidos", () => {
  const resultado = calcularPresupuesto({
    monto_asignado: "11200.00",

    pago_docentes: "740.00",

    pago_asesores: null,

    trabajos_extras: null,

    disenadores_externos: null,
  });

  assert.equal(resultado.gasto_conocido, "740.00");

  assert.equal(resultado.gasto_proyecto, null);

  assert.equal(resultado.saldo_presupuestario, null);

  assert.equal(resultado.porcentaje_ejecucion, null);

  assert.equal(resultado.integracion_completa, false);

  assert.equal(resultado.estado, "pendiente_integracion");
});

test("22. Distingue gastos cero de desconocidos", () => {
  const resultado = calcularPresupuesto({
    monto_asignado: "5000.00",

    pago_docentes: "740.00",

    pago_asesores: "0.00",

    trabajos_extras: "0.00",

    disenadores_externos: "0.00",
  });

  assert.equal(resultado.integracion_completa, true);

  assert.equal(resultado.gasto_proyecto, "740.00");

  assert.equal(resultado.saldo_presupuestario, "4260.00");
});

test("23. Suma importes con precision exacta", () => {
  assert.equal(sumarImportesPresupuestarios(["0.10", "0.20", "0.30"]), "0.60");
});

test("24. Calcula porcentajes con redondeo", () => {
  assert.equal(calcularPorcentajeEjecucion(300n, 100n), "33.33");

  assert.equal(calcularPorcentajeEjecucion(300n, 200n), "66.67");
});

test("25. Determina estados presupuestarios", () => {
  assert.equal(obtenerEstadoPresupuesto(null, 100n), "sin_presupuesto");

  assert.equal(obtenerEstadoPresupuesto(100n, null), "pendiente_integracion");

  assert.equal(obtenerEstadoPresupuesto(200n, 100n), "disponible");

  assert.equal(obtenerEstadoPresupuesto(100n, 100n), "agotado");

  assert.equal(obtenerEstadoPresupuesto(100n, 200n), "deficit");
});

// =============================================
// DATOS SEMESTRALES
// =============================================

function crearSemestre(
  id: string,

  codigo: string,

  monto: string | null,

  docentes: string,

  asesores: string | null = "0.00",
): PresupuestoSemestral {
  const gastos = {
    pago_docentes: docentes,

    pago_asesores: asesores,

    trabajos_extras: "0.00",

    disenadores_externos: "0.00",
  };

  return {
    ...gastos,

    ...calcularPresupuesto({
      monto_asignado: monto,

      ...gastos,
    }),

    semestre_id: id,

    semestre_codigo: codigo,

    anio: obtenerAnioSemestre(codigo),

    inicio: "2090-01-01",

    fin: "2090-07-31",

    presupuesto_id: monto === null ? null : PRESUPUESTO_ID,

    presupuesto_updated_at: monto === null ? null : VERSION,

    costo_materiales: "1740.00",

    desembolsado_docentes: "0.00",

    pendiente_docentes: docentes,

    desembolsado_asesores: "0.00",

    pendiente_asesores: asesores ?? "0.00",

    observacion: null,
  };
}

const SEMESTRE_1 = crearSemestre("semestre-1", "2090-1", "5200.00", "500.00");

const SEMESTRE_2 = crearSemestre("semestre-2", "2090-2", "6000.00", "240.00");

// =============================================
// CONSOLIDACION ANUAL
// =============================================

test("26. Consolida presupuestos anuales", () => {
  const resultado = calcularPresupuestoAnual(2090, [SEMESTRE_1, SEMESTRE_2]);

  assert.equal(resultado.monto_asignado, "11200.00");

  assert.equal(resultado.pago_docentes, "740.00");

  assert.equal(resultado.costo_materiales, "3480.00");

  assert.equal(resultado.presupuesto_completo, true);
});

test("27. Calcula porcentaje anual ponderado", () => {
  const resultado = calcularPresupuestoAnual(2090, [SEMESTRE_1, SEMESTRE_2]);

  assert.equal(resultado.porcentaje_ejecucion, "6.61");
});

test("28. Detecta presupuesto anual incompleto", () => {
  const resultado = calcularPresupuestoAnual(
    2090,

    [SEMESTRE_1, crearSemestre("semestre-2", "2090-2", null, "240.00")],
  );

  assert.equal(resultado.monto_asignado, null);

  assert.equal(resultado.presupuesto_registrado, "5200.00");

  assert.equal(resultado.presupuesto_completo, false);

  assert.equal(resultado.semestres_sin_presupuesto, 1);
});

test("29. Conserva integracion anual pendiente", () => {
  const resultado = calcularPresupuestoAnual(
    2090,

    [
      SEMESTRE_1,

      crearSemestre("semestre-2", "2090-2", "6000.00", "240.00", null),
    ],
  );

  assert.equal(resultado.gasto_proyecto, null);

  assert.equal(resultado.integracion_completa, false);
});

test("30. Rechaza semestres duplicados", () => {
  assert.throws(
    () => calcularPresupuestoAnual(2090, [SEMESTRE_1, SEMESTRE_1]),

    /SEMESTRE_DUPLICADO_EN_PRESUPUESTO/,
  );
});

test("31. Excluye semestres de otros anios", () => {
  const resultado = calcularPresupuestoAnual(
    2090,

    [
      SEMESTRE_1,

      SEMESTRE_2,

      crearSemestre("otro-semestre", "2091-1", "8000.00", "1000.00"),
    ],
  );

  assert.equal(resultado.total_semestres, 2);

  assert.equal(resultado.monto_asignado, "11200.00");
});

test("32. Rechaza anio sin semestres", () => {
  assert.throws(
    () => calcularPresupuestoAnual(2092, [SEMESTRE_1]),

    /ANIO_SIN_SEMESTRES_REGISTRADOS/,
  );
});

// =============================================
// OPERACIONES PRESUPUESTARIAS
// =============================================

test("33. Valida creacion de presupuesto", () => {
  const resultado = validarCrearPresupuestoInput({
    semestre_id: SEMESTRE_ID,

    monto_asignado: "5000",

    observacion: "Inicial",
  });

  assert.equal(resultado.monto_asignado, "5000.00");
});

test("34. Valida actualizacion presupuestaria", () => {
  const resultado = validarActualizarPresupuestoInput({
    id: PRESUPUESTO_ID,

    updated_at_esperado: VERSION,

    monto_asignado: "5200",

    observacion: "Ajuste",
  });

  assert.equal(resultado.monto_asignado, "5200.00");

  assert.equal(resultado.updated_at_esperado, VERSION);
});

test("35. Rechaza identificador invalido", () => {
  assert.throws(() =>
    validarCrearPresupuestoInput({
      semestre_id: "invalido",

      monto_asignado: "5000",
    }),
  );
});

test("36. Rechaza version invalida", () => {
  assert.throws(() =>
    validarActualizarPresupuestoInput({
      id: PRESUPUESTO_ID,

      updated_at_esperado: "invalido",

      monto_asignado: "5200",
    }),
  );
});

test("37. Exige justificacion cuando cambia el importe", () => {
  assert.throws(
    () => validarAjustePresupuesto("5000.00", "5200.00", null),

    /JUSTIFICACION_PRESUPUESTO_REQUERIDA/,
  );
});

test("38. Permite ajuste justificado", () => {
  assert.doesNotThrow(() =>
    validarAjustePresupuesto("5000.00", "5200.00", "Ampliacion"),
  );
});

test("39. Permite mismo importe sin justificacion", () => {
  assert.doesNotThrow(() =>
    validarAjustePresupuesto("5000.00", "5000.00", null),
  );
});

test("40. Rechaza estructuras de entrada invalidas", () => {
  for (const valor of [null, [], "texto", 123]) {
    assert.throws(
      () => validarCrearPresupuestoInput(valor),

      /DATOS_PRESUPUESTO_INVALIDOS/,
    );
  }
});

// =============================================
// INTEGRACION PRESUPUESTARIA DE ASESORES
// =============================================

test("41. Consolida importes reconocidos de asesores", () => {
  const primero = crearSemestre(
    "semestre-1",
    "2090-1",
    "10000.00",
    "500.00",
    "3200.00",
  );

  const segundo = crearSemestre(
    "semestre-2",
    "2090-2",
    "10000.00",
    "240.00",
    "4800.00",
  );

  const resultado = calcularPresupuestoAnual(2090, [primero, segundo]);

  assert.equal(resultado.pago_asesores, "8000.00");
  assert.equal(resultado.gasto_proyecto, "8740.00");
  assert.equal(resultado.saldo_presupuestario, "11260.00");
});

test("42. Consolida desembolsos y pendientes de asesores", () => {
  const primero = {
    ...crearSemestre("semestre-1", "2090-1", "10000.00", "500.00", "3200.00"),
    desembolsado_asesores: "2000.00",
    pendiente_asesores: "1200.00",
  };

  const segundo = {
    ...crearSemestre("semestre-2", "2090-2", "10000.00", "240.00", "4800.00"),
    desembolsado_asesores: "3000.00",
    pendiente_asesores: "1800.00",
  };

  const resultado = calcularPresupuestoAnual(2090, [primero, segundo]);

  assert.equal(resultado.pago_asesores, "8000.00");
  assert.equal(resultado.desembolsado_asesores, "5000.00");
  assert.equal(resultado.pendiente_asesores, "3000.00");
});

test("43. No duplica desembolsos en el gasto del proyecto", () => {
  const semestre = {
    ...crearSemestre("semestre-1", "2090-1", "10000.00", "500.00", "3200.00"),
    desembolsado_asesores: "2000.00",
    pendiente_asesores: "1200.00",
  };

  const resultado = calcularPresupuestoAnual(2090, [semestre]);

  assert.equal(resultado.gasto_proyecto, "3700.00");
  assert.equal(resultado.saldo_presupuestario, "6300.00");
});

test("44. Excluye asesorias de otros anios", () => {
  const primero = crearSemestre(
    "semestre-1",
    "2090-1",
    "10000.00",
    "500.00",
    "3200.00",
  );

  const otro = crearSemestre(
    "otro-semestre",
    "2091-1",
    "10000.00",
    "500.00",
    "4800.00",
  );

  const resultado = calcularPresupuestoAnual(2090, [primero, otro]);

  assert.equal(resultado.pago_asesores, "3200.00");
  assert.equal(resultado.pendiente_asesores, "3200.00");
});

test("45. Integra asesores sin determinar gastos desconocidos", () => {
  const resultado = calcularPresupuesto({
    monto_asignado: "10000.00",
    pago_docentes: "500.00",
    pago_asesores: "3200.00",
    trabajos_extras: null,
    disenadores_externos: null,
  });

  assert.equal(resultado.gasto_conocido, "3700.00");
  assert.equal(resultado.gasto_proyecto, null);
  assert.equal(resultado.saldo_presupuestario, null);
  assert.equal(resultado.integracion_completa, false);
  assert.equal(resultado.estado, "pendiente_integracion");
});

// =============================================
// PROYECCION ECONOMICA DE EQUIPOS DE DISENO
// =============================================

const DATOS_PROYECCION: DatosCalculoPresupuesto = {
  monto_asignado: "400000.00",

  pago_docentes: "259410.00",

  pago_asesores: "29900.00",

  trabajos_extras: null,

  disenadores_externos: null,

  monto_equipo_extras: "49900.00",

  monto_disenadores_externos: "19980.00",
};

test("46. Consolida montos asignados a diseño", () => {
  const resultado = calcularPresupuesto(DATOS_PROYECCION);

  assert.equal(resultado.monto_equipo_extras, "49900.00");

  assert.equal(resultado.monto_disenadores_externos, "19980.00");

  assert.equal(resultado.total_asignado_diseno, "69880.00");
});

test("47. Calcula gasto proyectado", () => {
  const resultado = calcularPresupuesto(DATOS_PROYECCION);

  assert.equal(resultado.gasto_conocido, "289310.00");

  assert.equal(resultado.gasto_proyectado, "359190.00");

  assert.equal(resultado.proyeccion_completa, true);
});

test("48. Calcula saldo y porcentaje proyectados", () => {
  const resultado = calcularPresupuesto(DATOS_PROYECCION);

  assert.equal(resultado.saldo_proyectado, "40810.00");

  assert.equal(resultado.porcentaje_proyectado, "89.80");
});

test("49. No convierte montos asignados en gastos reconocidos", () => {
  const resultado = calcularPresupuesto(DATOS_PROYECCION);

  assert.equal(resultado.gasto_proyecto, null);

  assert.equal(resultado.saldo_presupuestario, null);

  assert.equal(resultado.porcentaje_ejecucion, null);

  assert.equal(resultado.integracion_completa, false);

  assert.equal(resultado.estado, "pendiente_integracion");
});

test("50. Conserva proyeccion incompleta", () => {
  const resultado = calcularPresupuesto({
    ...DATOS_PROYECCION,

    monto_disenadores_externos: null,
  });

  assert.equal(resultado.monto_equipo_extras, "49900.00");

  assert.equal(resultado.total_asignado_diseno, null);

  assert.equal(resultado.gasto_proyectado, null);

  assert.equal(resultado.saldo_proyectado, null);

  assert.equal(resultado.proyeccion_completa, false);
});

test("51. Distingue montos asignados cero de desconocidos", () => {
  const resultado = calcularPresupuesto({
    ...DATOS_PROYECCION,

    monto_equipo_extras: "0.00",

    monto_disenadores_externos: "0.00",
  });

  assert.equal(resultado.total_asignado_diseno, "0.00");

  assert.equal(resultado.gasto_proyectado, "289310.00");

  assert.equal(resultado.proyeccion_completa, true);
});

test("52. Detecta deficit proyectado", () => {
  const resultado = calcularPresupuesto({
    ...DATOS_PROYECCION,

    monto_asignado: "350000.00",
  });

  assert.equal(resultado.saldo_proyectado, "-9190.00");

  assert.equal(resultado.porcentaje_proyectado, "102.63");

  assert.equal(resultado.estado, "pendiente_integracion");
});

test("53. Proyecta gastos aunque no exista presupuesto", () => {
  const resultado = calcularPresupuesto({
    ...DATOS_PROYECCION,

    monto_asignado: null,
  });

  assert.equal(resultado.gasto_proyectado, "359190.00");

  assert.equal(resultado.saldo_proyectado, null);

  assert.equal(resultado.porcentaje_proyectado, null);

  assert.equal(resultado.estado, "sin_presupuesto");
});

test("54. No duplica costos reales de diseño en la proyeccion", () => {
  const resultado = calcularPresupuesto({
    ...DATOS_PROYECCION,

    trabajos_extras: "10000.00",

    disenadores_externos: "5000.00",
  });

  assert.equal(resultado.gasto_proyecto, "304310.00");

  assert.equal(resultado.gasto_proyectado, "359190.00");
});

test("55. Consolida proyeccion anual", () => {
  const primero = {
    ...SEMESTRE_1,

    ...calcularPresupuesto({
      monto_asignado: "5200.00",

      pago_docentes: "500.00",

      pago_asesores: "0.00",

      trabajos_extras: null,

      disenadores_externos: null,

      monto_equipo_extras: "1000.00",

      monto_disenadores_externos: "400.00",
    }),

    trabajos_extras: null,

    disenadores_externos: null,
  };

  const segundo = {
    ...SEMESTRE_2,

    ...calcularPresupuesto({
      monto_asignado: "6000.00",

      pago_docentes: "240.00",

      pago_asesores: "0.00",

      trabajos_extras: null,

      disenadores_externos: null,

      monto_equipo_extras: "2000.00",

      monto_disenadores_externos: "600.00",
    }),

    trabajos_extras: null,

    disenadores_externos: null,
  };

  const resultado = calcularPresupuestoAnual(2090, [primero, segundo]);

  assert.equal(resultado.monto_equipo_extras, "3000.00");

  assert.equal(resultado.monto_disenadores_externos, "1000.00");

  assert.equal(resultado.total_asignado_diseno, "4000.00");

  assert.equal(resultado.gasto_proyectado, "4740.00");

  assert.equal(resultado.saldo_proyectado, "6460.00");

  assert.equal(resultado.gasto_proyecto, null);
});

test("56. Detecta proyeccion anual incompleta", () => {
  const primero = {
    ...SEMESTRE_1,

    monto_equipo_extras: "1000.00",

    monto_disenadores_externos: "400.00",
  };

  const segundo = {
    ...SEMESTRE_2,

    monto_equipo_extras: "2000.00",

    monto_disenadores_externos: null,
  };

  const resultado = calcularPresupuestoAnual(2090, [primero, segundo]);

  assert.equal(resultado.monto_equipo_extras, "3000.00");

  assert.equal(resultado.monto_disenadores_externos, null);

  assert.equal(resultado.total_asignado_diseno, null);

  assert.equal(resultado.gasto_proyectado, null);

  assert.equal(resultado.proyeccion_completa, false);
});

test("57. Rechaza monto asignado negativo", () => {
  assert.throws(
    () =>
      calcularPresupuesto({
        ...DATOS_PROYECCION,

        monto_equipo_extras: "-100.00",
      }),

    /IMPORTE_PRESUPUESTARIO_INVALIDO/,
  );
});
