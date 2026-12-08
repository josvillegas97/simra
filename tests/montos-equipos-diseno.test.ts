import test from "node:test";
import assert from "node:assert/strict";

import type { MontoEquipoDiseno } from "../src/types/monto-equipo-diseno.ts";

import {
  validarConceptoEquipoDiseno,
  validarMontoEquipoDiseno,
  normalizarMontoEquipoDiseno,
  validarObservacionEquipoDiseno,
  validarCrearMontoEquipoDisenoInput,
  validarActualizarMontoEquipoDisenoInput,
  validarAjusteMontoEquipoDiseno,
  obtenerEstadoConfiguracionEquipoDiseno,
  calcularMontosEquiposDiseno,
  calcularDiferenciaMontoEquipoDiseno,
  obtenerMontoEquipoPorConcepto,
  consolidarMontosEquiposDiseno,
} from "../src/utils/montos-equipos-diseno.ts";

// =============================================
// DATOS DE PRUEBA
// =============================================

const SEMESTRE_1 = "661ab5a5-4ad6-4b04-a691-cdf962fe48d0";

const SEMESTRE_2 = "cf4d23db-d960-4c9b-a404-00a9daf1e6d3";

const MONTO_ID = "b6499cbd-6413-4657-a137-8f35ac97f441";

const VERSION = "2026-12-05T04:50:16.881786+00:00";

function crearRegistro(
  datos: Partial<MontoEquipoDiseno> = {},
): MontoEquipoDiseno {
  return {
    id: MONTO_ID,
    semestre_id: SEMESTRE_1,
    concepto: "equipo_extras",
    monto_asignado: "1000.00",
    observacion: "Asignacion inicial TEST",
    created_at: VERSION,
    updated_at: VERSION,
    ...datos,
  };
}

const REGISTROS: MontoEquipoDiseno[] = [
  crearRegistro(),

  crearRegistro({
    id: "e46583d2-f0a6-4671-83b4-1f164ae60e9d",
    concepto: "disenadores_externos",
    monto_asignado: "400.00",
  }),

  crearRegistro({
    id: "0c7f384c-c317-4ca4-8627-f8fab7f57e13",
    semestre_id: SEMESTRE_2,
    monto_asignado: "2000.00",
  }),

  crearRegistro({
    id: "874ed4e6-16d5-44ae-be69-05adbab23318",
    semestre_id: SEMESTRE_2,
    concepto: "disenadores_externos",
    monto_asignado: "600.00",
  }),
];

// =============================================
// VALIDACION DE CONCEPTOS
// =============================================

test("MED-01. Acepta concepto equipo extras", () => {
  assert.equal(validarConceptoEquipoDiseno("equipo_extras"), "equipo_extras");
});

test("MED-02. Acepta concepto diseñadores externos", () => {
  assert.equal(
    validarConceptoEquipoDiseno("disenadores_externos"),
    "disenadores_externos",
  );
});

test("MED-03. Rechaza conceptos invalidos", () => {
  for (const valor of [
    null,
    undefined,
    "",
    "docentes",
    "asesores",
    "Equipo extras",
    123,
  ]) {
    assert.throws(
      () => validarConceptoEquipoDiseno(valor),
      /CONCEPTO_EQUIPO_DISENO_INVALIDO/,
    );
  }
});

// =============================================
// VALIDACIONES MONETARIAS
// =============================================

test("MED-04. Convierte importes a centimos", () => {
  assert.equal(validarMontoEquipoDiseno("49900.00"), 4990000n);
});

test("MED-05. Permite monto cero", () => {
  assert.equal(validarMontoEquipoDiseno("0.00"), 0n);
});

test("MED-06. Rechaza monto negativo", () => {
  assert.throws(
    () => validarMontoEquipoDiseno("-100.00"),
    /MONTO_EQUIPO_DISENO_INVALIDO/,
  );
});

test("MED-07. Rechaza mas de dos decimales", () => {
  assert.throws(
    () => validarMontoEquipoDiseno("100.125"),
    /MONTO_EQUIPO_DISENO_INVALIDO/,
  );
});

test("MED-08. Permite monto maximo", () => {
  assert.equal(validarMontoEquipoDiseno("999999999999.99"), 99999999999999n);
});

test("MED-09. Rechaza monto superior al maximo", () => {
  assert.throws(
    () => validarMontoEquipoDiseno("1000000000000.00"),
    /MONTO_EQUIPO_DISENO_INVALIDO/,
  );
});

test("MED-10. Rechaza valores no monetarios", () => {
  for (const valor of [null, undefined, "", "texto", NaN, Infinity, {}, []]) {
    assert.throws(
      () => validarMontoEquipoDiseno(valor),
      /MONTO_EQUIPO_DISENO_INVALIDO/,
    );
  }
});

test("MED-11. Normaliza importe a dos decimales", () => {
  assert.equal(normalizarMontoEquipoDiseno("1000"), "1000.00");

  assert.equal(normalizarMontoEquipoDiseno("1000.5"), "1000.50");
});

// =============================================
// OBSERVACIONES Y JUSTIFICACIONES
// =============================================

test("MED-12. Normaliza observacion", () => {
  assert.equal(
    validarObservacionEquipoDiseno("  Asignacion TEST  "),
    "Asignacion TEST",
  );
});

test("MED-13. Rechaza observacion vacia", () => {
  for (const valor of ["", "   ", null, undefined]) {
    assert.throws(
      () => validarObservacionEquipoDiseno(valor),
      /JUSTIFICACION_MONTO_EQUIPO_REQUERIDA/,
    );
  }
});

test("MED-14. Rechaza observacion no textual", () => {
  assert.throws(
    () => validarObservacionEquipoDiseno(123),
    /JUSTIFICACION_MONTO_EQUIPO_REQUERIDA/,
  );
});

test("MED-15. Permite observacion de 2000 caracteres", () => {
  const observacion = "A".repeat(2000);

  assert.equal(validarObservacionEquipoDiseno(observacion), observacion);
});

test("MED-16. Rechaza observacion superior a 2000 caracteres", () => {
  assert.throws(
    () => validarObservacionEquipoDiseno("A".repeat(2001)),
    /JUSTIFICACION_MONTO_EQUIPO_REQUERIDA/,
  );
});

// =============================================
// OPERACIONES DE CREACION Y ACTUALIZACION
// =============================================

test("MED-17. Valida creacion de monto asignado", () => {
  const resultado = validarCrearMontoEquipoDisenoInput({
    semestre_id: SEMESTRE_1,
    concepto: "equipo_extras",
    monto_asignado: "1000",
    observacion: "Asignacion TEST",
  });

  assert.equal(resultado.semestre_id, SEMESTRE_1);

  assert.equal(resultado.concepto, "equipo_extras");

  assert.equal(resultado.monto_asignado, "1000.00");
});

test("MED-18. Rechaza semestre invalido", () => {
  assert.throws(() =>
    validarCrearMontoEquipoDisenoInput({
      semestre_id: "invalido",
      concepto: "equipo_extras",
      monto_asignado: "1000",
      observacion: "Asignacion TEST",
    }),
  );
});

test("MED-19. Valida actualizacion de monto", () => {
  const resultado = validarActualizarMontoEquipoDisenoInput({
    monto_equipo_id: MONTO_ID,
    updated_at_esperado: VERSION,
    monto_asignado: "1200",
    observacion: "Ampliacion TEST",
  });

  assert.equal(resultado.monto_equipo_id, MONTO_ID);

  assert.equal(resultado.updated_at_esperado, VERSION);

  assert.equal(resultado.monto_asignado, "1200.00");
});

test("MED-20. Rechaza version invalida", () => {
  assert.throws(() =>
    validarActualizarMontoEquipoDisenoInput({
      monto_equipo_id: MONTO_ID,
      updated_at_esperado: "invalido",
      monto_asignado: "1200",
      observacion: "Ampliacion TEST",
    }),
  );
});

test("MED-21. Rechaza estructuras invalidas", () => {
  for (const valor of [null, [], "texto", 123]) {
    assert.throws(
      () => validarCrearMontoEquipoDisenoInput(valor),
      /DATOS_MONTO_EQUIPO_DISENO_INVALIDOS/,
    );

    assert.throws(
      () => validarActualizarMontoEquipoDisenoInput(valor),
      /DATOS_MONTO_EQUIPO_DISENO_INVALIDOS/,
    );
  }
});

// =============================================
// AJUSTES ECONOMICOS
// =============================================

test("MED-22. Permite incremento justificado", () => {
  assert.doesNotThrow(() =>
    validarAjusteMontoEquipoDiseno("800.00", "1000.00", "Ampliacion TEST"),
  );
});

test("MED-23. Permite reduccion justificada", () => {
  assert.doesNotThrow(() =>
    validarAjusteMontoEquipoDiseno("750.00", "600.00", "Reasignacion TEST"),
  );
});

test("MED-24. Rechaza ajuste sin justificacion", () => {
  assert.throws(
    () => validarAjusteMontoEquipoDiseno("800.00", "1000.00", ""),
    /JUSTIFICACION_MONTO_EQUIPO_REQUERIDA/,
  );
});

test("MED-25. Rechaza ajuste sin cambio monetario", () => {
  assert.throws(
    () => validarAjusteMontoEquipoDiseno("1000.00", "1000", "Observacion TEST"),
    /MONTO_EQUIPO_DISENO_SIN_CAMBIOS/,
  );
});

test("MED-26. Calcula diferencia positiva", () => {
  assert.equal(
    calcularDiferenciaMontoEquipoDiseno("800.00", "1000.00"),
    "200.00",
  );
});

test("MED-27. Calcula diferencia negativa", () => {
  assert.equal(
    calcularDiferenciaMontoEquipoDiseno("750.00", "600.00"),
    "-150.00",
  );
});

test("MED-28. Calcula diferencia cero", () => {
  assert.equal(
    calcularDiferenciaMontoEquipoDiseno("1000.00", "1000.00"),
    "0.00",
  );
});

// =============================================
// ESTADOS DE CONFIGURACION
// =============================================

test("MED-29. Identifica semestre sin configurar", () => {
  assert.equal(
    obtenerEstadoConfiguracionEquipoDiseno({
      equipo_extras: null,
      disenadores_externos: null,
    }),
    "sin_configurar",
  );
});

test("MED-30. Identifica configuracion parcial", () => {
  assert.equal(
    obtenerEstadoConfiguracionEquipoDiseno({
      equipo_extras: "1000.00",
      disenadores_externos: null,
    }),
    "configuracion_parcial",
  );
});

test("MED-31. Identifica configuracion completa", () => {
  assert.equal(
    obtenerEstadoConfiguracionEquipoDiseno({
      equipo_extras: "1000.00",
      disenadores_externos: "400.00",
    }),
    "configurado",
  );
});

// =============================================
// CALCULOS ECONOMICOS
// =============================================

test("MED-32. Calcula total asignado", () => {
  const resultado = calcularMontosEquiposDiseno({
    equipo_extras: "49900.00",
    disenadores_externos: "19980.00",
  });

  assert.equal(resultado.monto_registrado, "69880.00");

  assert.equal(resultado.monto_total, "69880.00");

  assert.equal(resultado.configuracion_completa, true);
});

test("MED-33. Conserva configuracion incompleta", () => {
  const resultado = calcularMontosEquiposDiseno({
    equipo_extras: "1000.00",
    disenadores_externos: null,
  });

  assert.equal(resultado.monto_registrado, "1000.00");

  assert.equal(resultado.monto_total, null);

  assert.equal(resultado.configuracion_completa, false);
});

test("MED-34. Distingue cero de monto desconocido", () => {
  const resultado = calcularMontosEquiposDiseno({
    equipo_extras: "0.00",
    disenadores_externos: "0.00",
  });

  assert.equal(resultado.monto_total, "0.00");

  assert.equal(resultado.configuracion_completa, true);

  assert.equal(resultado.estado, "configurado");
});

test("MED-35. Conserva ausencia de ambos montos", () => {
  const resultado = calcularMontosEquiposDiseno({
    equipo_extras: null,
    disenadores_externos: null,
  });

  assert.equal(resultado.monto_registrado, "0.00");

  assert.equal(resultado.monto_total, null);

  assert.equal(resultado.estado, "sin_configurar");
});

test("MED-36. Mantiene precision monetaria", () => {
  const resultado = calcularMontosEquiposDiseno({
    equipo_extras: "0.10",
    disenadores_externos: "0.20",
  });

  assert.equal(resultado.monto_total, "0.30");
});

test("MED-37. Rechaza importes invalidos en calculos", () => {
  assert.throws(
    () =>
      calcularMontosEquiposDiseno({
        equipo_extras: "-100.00",
        disenadores_externos: "400.00",
      }),
    /MONTO_EQUIPO_DISENO_INVALIDO/,
  );
});

// =============================================
// CONSULTAS Y CONSOLIDACION SEMESTRAL
// =============================================

test("MED-38. Obtiene monto por concepto", () => {
  const resultado = obtenerMontoEquipoPorConcepto(
    REGISTROS,
    SEMESTRE_1,
    "equipo_extras",
  );

  assert.equal(resultado?.monto_asignado, "1000.00");
});

test("MED-39. Devuelve null cuando no existe registro", () => {
  const resultado = obtenerMontoEquipoPorConcepto(
    [],
    SEMESTRE_1,
    "equipo_extras",
  );

  assert.equal(resultado, null);
});

test("MED-40. Detecta conceptos duplicados", () => {
  assert.throws(
    () =>
      obtenerMontoEquipoPorConcepto(
        [REGISTROS[0], REGISTROS[0]],
        SEMESTRE_1,
        "equipo_extras",
      ),
    /MONTO_EQUIPO_DISENO_DUPLICADO/,
  );
});

test("MED-41. Consolida semestre 2090-1", () => {
  const resultado = consolidarMontosEquiposDiseno(REGISTROS, SEMESTRE_1);

  assert.equal(resultado.equipo_extras, "1000.00");

  assert.equal(resultado.disenadores_externos, "400.00");

  assert.equal(resultado.monto_total, "1400.00");
});

test("MED-42. Consolida semestre 2090-2", () => {
  const resultado = consolidarMontosEquiposDiseno(REGISTROS, SEMESTRE_2);

  assert.equal(resultado.equipo_extras, "2000.00");

  assert.equal(resultado.disenadores_externos, "600.00");

  assert.equal(resultado.monto_total, "2600.00");
});

test("MED-43. No mezcla montos de diferentes semestres", () => {
  const resultado = consolidarMontosEquiposDiseno(REGISTROS, SEMESTRE_1);

  assert.notEqual(resultado.monto_total, "4000.00");

  assert.equal(resultado.monto_total, "1400.00");
});

test("MED-44. Consolida semestre sin registros", () => {
  const resultado = consolidarMontosEquiposDiseno([], SEMESTRE_1);

  assert.equal(resultado.estado, "sin_configurar");

  assert.equal(resultado.monto_total, null);
});

test("MED-45. Consolida semestre parcialmente configurado", () => {
  const resultado = consolidarMontosEquiposDiseno([REGISTROS[0]], SEMESTRE_1);

  assert.equal(resultado.estado, "configuracion_parcial");

  assert.equal(resultado.monto_registrado, "1000.00");

  assert.equal(resultado.monto_total, null);
});
