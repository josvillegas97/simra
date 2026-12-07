import test from "node:test";
import assert from "node:assert/strict";

import {
  normalizarTextoAsesor,
  validarTipoAsesor,
  validarModalidadAsesoria,
  validarEstadoAsesor,
  validarCantidadAsesoria,
  validarTarifaAsesoria,
  validarMontoAsesoria,
  validarMontoDesembolsoAsesor,
  obtenerTarifaReferencialAsesoria,
  validarCrearAsesorInput,
  calcularTotalAsesoria,
  calcularAsesoria,
  validarCrearServiciosAsesorMasivoInput,
  calcularTotalServiciosAsesor,
  validarAjusteServicioAsesor,
  calcularDesembolsoAsesor,
  validarRegistrarDesembolsoAsesorInput,
  sumarDesembolsosAsesor,
  verificarHistorialDesembolsosAsesor,
  validarRegistrarDesembolsoAsesorAgrupadoInput,
  calcularDistribucionDesembolsoAsesor,
} from "../src/utils/asesores.ts";

// =============================================
// DATOS DE PRUEBA
// =============================================

const ASESOR_ID = "10000000-0000-4000-8000-000000000001";
const DOCENTE_ID = "10000000-0000-4000-8000-000000000002";
const SEMESTRE_ID = "10000000-0000-4000-8000-000000000003";
const ESCUELA_ID = "10000000-0000-4000-8000-000000000004";

const SERVICIO_1 = "10000000-0000-4000-8000-000000000005";
const SERVICIO_2 = "10000000-0000-4000-8000-000000000006";

const OPERACION_ID = "10000000-0000-4000-8000-000000000007";
const OPERACION_1 = "10000000-0000-4000-8000-000000000008";
const OPERACION_2 = "10000000-0000-4000-8000-000000000009";

const VERSION = "2026-12-05T04:50:16.881786+00:00";
const FECHA = "2026-12-01";

const SERVICIO_BASE = {
  escuela_id: ESCUELA_ID,
  modalidad: "curso",
  cantidad: 4,
  monto_unitario: "800.00",
  descripcion: "Asesoria TEST",
  observacion: null,
};

// =============================================
// VALIDACIONES GENERALES
// =============================================

test("ASE-01. Normaliza textos", () => {
  assert.equal(normalizarTextoAsesor("  TEST  "), "TEST");
  assert.equal(normalizarTextoAsesor("   "), null);
  assert.equal(normalizarTextoAsesor(undefined), null);
});

test("ASE-02. Valida tipos de asesor", () => {
  for (const tipo of ["docente", "persona_externa", "empresa_externa"]) {
    assert.equal(validarTipoAsesor(tipo), tipo);
  }

  assert.throws(() => validarTipoAsesor("otro"), /TIPO_ASESOR_INVALIDO/);
});

test("ASE-03. Valida modalidades", () => {
  assert.equal(validarModalidadAsesoria("curso"), "curso");
  assert.equal(validarModalidadAsesoria("sesion"), "sesion");

  assert.throws(
    () => validarModalidadAsesoria("hora"),
    /MODALIDAD_ASESORIA_INVALIDA/,
  );
});

test("ASE-04. Valida estado activo", () => {
  assert.equal(validarEstadoAsesor(true), true);
  assert.equal(validarEstadoAsesor(false), false);

  assert.throws(() => validarEstadoAsesor("true"), /ESTADO_ASESOR_INVALIDO/);
});

test("ASE-05. Valida cantidades enteras positivas", () => {
  assert.equal(validarCantidadAsesoria(4), 4);

  for (const cantidad of [0, -1, 1.5, "4", null, Infinity]) {
    assert.throws(
      () => validarCantidadAsesoria(cantidad),
      /CANTIDAD_ASESORIA_INVALIDA/,
    );
  }
});

// =============================================
// IDENTIDAD DE ASESORES
// =============================================

test("ASE-06. Registra docente como asesor", () => {
  const resultado = validarCrearAsesorInput({
    tipo_asesor: "docente",
    docente_id: DOCENTE_ID,
  });

  assert.equal(resultado.docente_id, DOCENTE_ID);
  assert.equal(resultado.nombres, null);
  assert.equal(resultado.razon_social, null);
});

test("ASE-07. Registra persona externa", () => {
  const resultado = validarCrearAsesorInput({
    tipo_asesor: "persona_externa",
    nombres: "  Persona  ",
    apellidos: "TEST",
  });

  assert.equal(resultado.nombres, "Persona");
  assert.equal(resultado.apellidos, "TEST");
  assert.equal(resultado.docente_id, null);
});

test("ASE-08. Registra empresa externa", () => {
  const resultado = validarCrearAsesorInput({
    tipo_asesor: "empresa_externa",
    razon_social: "  EMPRESA TEST  ",
  });

  assert.equal(resultado.razon_social, "EMPRESA TEST");
  assert.equal(resultado.docente_id, null);
  assert.equal(resultado.nombres, null);
});

test("ASE-09. Rechaza docente sin identificador", () => {
  assert.throws(
    () =>
      validarCrearAsesorInput({
        tipo_asesor: "docente",
      }),
    /DOCENTE_ASESOR_REQUERIDO/,
  );
});

test("ASE-10. Rechaza persona externa incompleta", () => {
  assert.throws(
    () =>
      validarCrearAsesorInput({
        tipo_asesor: "persona_externa",
        nombres: "TEST",
      }),
    /NOMBRE_ASESOR_REQUERIDO/,
  );
});

test("ASE-11. Rechaza empresa sin razon social", () => {
  assert.throws(
    () =>
      validarCrearAsesorInput({
        tipo_asesor: "empresa_externa",
        razon_social: " ",
      }),
    /RAZON_SOCIAL_REQUERIDA/,
  );
});

// =============================================
// TARIFAS Y CALCULOS
// =============================================

test("ASE-12. Tarifa referencial por curso", () => {
  assert.equal(obtenerTarifaReferencialAsesoria("curso"), "800.00");
});

test("ASE-13. Sesiones sin tarifa predeterminada", () => {
  assert.equal(obtenerTarifaReferencialAsesoria("sesion"), null);
});

test("ASE-14. Convierte tarifas a centimos", () => {
  assert.equal(validarTarifaAsesoria("800.00"), 80000n);
  assert.equal(validarTarifaAsesoria("0.00"), 0n);
});

test("ASE-15. Rechaza tarifas invalidas", () => {
  for (const monto of ["-1", "12.345", "texto", null]) {
    assert.throws(
      () => validarTarifaAsesoria(monto),
      /TARIFA_ASESORIA_INVALIDA/,
    );
  }
});

test("ASE-16. Respeta el limite monetario", () => {
  assert.equal(validarMontoAsesoria("999999999999.99"), 99999999999999n);

  assert.throws(
    () => validarMontoAsesoria("1000000000000.00"),
    /TOTAL_ASESORIA_INVALIDO/,
  );
});

test("ASE-17. Calcula importe por cursos", () => {
  assert.equal(calcularTotalAsesoria(4, "800.00"), "3200.00");
});

test("ASE-18. Calcula importe por sesiones", () => {
  assert.equal(calcularTotalAsesoria(2, "150.00"), "300.00");
});

test("ASE-19. Conserva precision monetaria", () => {
  assert.equal(calcularTotalAsesoria(3, "0.10"), "0.30");
});

test("ASE-20. Rechaza total superior al limite", () => {
  assert.throws(
    () => calcularTotalAsesoria(101, "9999999999.99"),
    /TOTAL_ASESORIA_INVALIDO/,
  );
});

// =============================================
// ESTADOS FINANCIEROS
// =============================================

test("ASE-21. Asesoria sin desembolso", () => {
  const resultado = calcularAsesoria({
    cantidad: 4,
    monto_unitario: "800.00",
    monto_desembolsado: "0.00",
  });

  assert.equal(resultado.monto_total, "3200.00");
  assert.equal(resultado.saldo_pendiente, "3200.00");
  assert.equal(resultado.estado_pago, "sin_desembolso");
});

test("ASE-22. Asesoria con pago parcial", () => {
  const resultado = calcularAsesoria({
    cantidad: 4,
    monto_unitario: "800.00",
    monto_desembolsado: "2000.00",
  });

  assert.equal(resultado.saldo_pendiente, "1200.00");
  assert.equal(resultado.estado_pago, "parcial");
});

test("ASE-23. Asesoria pagada", () => {
  const resultado = calcularAsesoria({
    cantidad: 4,
    monto_unitario: "800.00",
    monto_desembolsado: "3200.00",
  });

  assert.equal(resultado.saldo_pendiente, "0.00");
  assert.equal(resultado.estado_pago, "pagado");
});

test("ASE-24. Asesoria sin importe", () => {
  const resultado = calcularAsesoria({
    cantidad: 1,
    monto_unitario: "0.00",
    monto_desembolsado: "0.00",
  });

  assert.equal(resultado.estado_pago, "sin_importe");
});

test("ASE-25. Rechaza desembolso superior al total", () => {
  assert.throws(
    () =>
      calcularAsesoria({
        cantidad: 1,
        monto_unitario: "800.00",
        monto_desembolsado: "900.00",
      }),
    /TOTAL_ASESORIA_INFERIOR_A_DESEMBOLSADO/,
  );
});

// =============================================
// REGISTRO MULTIPLE
// =============================================

test("ASE-26. Permite registrar un solo servicio", () => {
  const resultado = validarCrearServiciosAsesorMasivoInput({
    operacion_id: OPERACION_ID,
    asesor_id: ASESOR_ID,
    semestre_id: SEMESTRE_ID,
    servicios: [SERVICIO_BASE],
  });

  assert.equal(resultado.operacion_id, OPERACION_ID);
  assert.equal(resultado.servicios.length, 1);
});

test("ASE-27. Permite registrar varios servicios", () => {
  const resultado = validarCrearServiciosAsesorMasivoInput({
    operacion_id: OPERACION_ID,
    asesor_id: ASESOR_ID,
    semestre_id: SEMESTRE_ID,
    servicios: [
      SERVICIO_BASE,
      {
        ...SERVICIO_BASE,
        modalidad: "sesion",
        cantidad: 2,
        monto_unitario: "150.00",
      },
    ],
  });

  assert.equal(resultado.servicios.length, 2);

  assert.equal(calcularTotalServiciosAsesor(resultado.servicios), "3500.00");
});

test("ASE-28. Rechaza registro sin servicios", () => {
  assert.throws(
    () =>
      validarCrearServiciosAsesorMasivoInput({
        operacion_id: OPERACION_ID,
        asesor_id: ASESOR_ID,
        semestre_id: SEMESTRE_ID,
        servicios: [],
      }),
    /CANTIDAD_SERVICIOS_ASESOR_INVALIDA/,
  );
});

test("ASE-29. Exige identificador de operacion", () => {
  assert.throws(() =>
    validarCrearServiciosAsesorMasivoInput({
      asesor_id: ASESOR_ID,
      semestre_id: SEMESTRE_ID,
      servicios: [SERVICIO_BASE],
    }),
  );
});

test("ASE-30. Rechaza mas de cien servicios", () => {
  assert.throws(
    () =>
      validarCrearServiciosAsesorMasivoInput({
        operacion_id: OPERACION_ID,
        asesor_id: ASESOR_ID,
        semestre_id: SEMESTRE_ID,
        servicios: Array(101).fill(SERVICIO_BASE),
      }),
    /CANTIDAD_SERVICIOS_ASESOR_INVALIDA/,
  );
});

// =============================================
// AJUSTES ECONOMICOS
// =============================================

const ANTERIOR = {
  modalidad: "curso" as const,
  cantidad: 4,
  monto_unitario: "800.00",
  monto_desembolsado: "2000.00",
};

test("ASE-31. Permite ajuste justificado", () => {
  assert.doesNotThrow(() =>
    validarAjusteServicioAsesor(ANTERIOR, {
      modalidad: "curso",
      cantidad: 5,
      monto_unitario: "800.00",
      observacion: "Ampliacion TEST",
    }),
  );
});

test("ASE-32. Exige justificacion economica", () => {
  assert.throws(
    () =>
      validarAjusteServicioAsesor(ANTERIOR, {
        modalidad: "curso",
        cantidad: 5,
        monto_unitario: "800.00",
        observacion: null,
      }),
    /JUSTIFICACION_ASESORIA_REQUERIDA/,
  );
});

test("ASE-33. Protege modalidad con desembolsos", () => {
  assert.throws(
    () =>
      validarAjusteServicioAsesor(ANTERIOR, {
        modalidad: "sesion",
        cantidad: 4,
        monto_unitario: "800.00",
        observacion: "Cambio TEST",
      }),
    /MODALIDAD_ASESORIA_PROTEGIDA/,
  );
});

test("ASE-34. Protege el importe desembolsado", () => {
  assert.throws(
    () =>
      validarAjusteServicioAsesor(ANTERIOR, {
        modalidad: "curso",
        cantidad: 2,
        monto_unitario: "800.00",
        observacion: "Reduccion TEST",
      }),
    /TOTAL_ASESORIA_INFERIOR_A_DESEMBOLSADO/,
  );
});

// =============================================
// DESEMBOLSOS INDIVIDUALES
// =============================================

test("ASE-35. Calcula desembolso parcial", () => {
  const resultado = calcularDesembolsoAsesor({
    monto_total: "3200.00",
    monto_desembolsado: "1000.00",
    modalidad_pago: "parcial",
    monto_parcial: "500.00",
  });

  assert.equal(resultado.monto_desembolsado_final, "1500.00");
  assert.equal(resultado.saldo_pendiente_final, "1700.00");
  assert.equal(resultado.pago_completado, false);
});

test("ASE-36. Calcula desembolso completo", () => {
  const resultado = calcularDesembolsoAsesor({
    monto_total: "3200.00",
    monto_desembolsado: "1000.00",
    modalidad_pago: "completo",
    monto_parcial: null,
  });

  assert.equal(resultado.monto_desembolso, "2200.00");
  assert.equal(resultado.saldo_pendiente_final, "0.00");
  assert.equal(resultado.pago_completado, true);
});

test("ASE-37. Rechaza pago superior al saldo", () => {
  assert.throws(
    () =>
      calcularDesembolsoAsesor({
        monto_total: "800.00",
        monto_desembolsado: "600.00",
        modalidad_pago: "parcial",
        monto_parcial: "201.00",
      }),
    /DESEMBOLSO_ASESOR_SUPERA_SALDO/,
  );
});

test("ASE-38. Rechaza desembolso cero", () => {
  assert.throws(
    () => validarMontoDesembolsoAsesor("0.00"),
    /MONTO_DESEMBOLSO_ASESOR_INVALIDO/,
  );
});

test("ASE-39. Valida registro de desembolso", () => {
  const resultado = validarRegistrarDesembolsoAsesorInput({
    pago_asesor_id: SERVICIO_1,
    updated_at_esperado: VERSION,
    operacion_id: OPERACION_1,
    fecha: FECHA,
    monto: "500",
    referencia: "  TEST  ",
    observacion: null,
  });

  assert.equal(resultado.monto, "500.00");
  assert.equal(resultado.referencia, "TEST");
});

test("ASE-40. Rechaza fecha imposible", () => {
  assert.throws(
    () =>
      validarRegistrarDesembolsoAsesorInput({
        pago_asesor_id: SERVICIO_1,
        updated_at_esperado: VERSION,
        operacion_id: OPERACION_1,
        fecha: "2026-02-30",
        monto: "500.00",
      }),
    /FECHA_DESEMBOLSO_ASESOR_INVALIDA/,
  );
});

test("ASE-41. Suma historial de desembolsos", () => {
  assert.equal(
    sumarDesembolsosAsesor([
      { monto: "1000.00" },
      { monto: "500.00" },
      { monto: "200.00" },
    ]),
    "1700.00",
  );
});

test("ASE-42. Detecta historial inconsistente", () => {
  assert.throws(
    () => verificarHistorialDesembolsosAsesor([{ monto: "500.00" }], "600.00"),
    /HISTORIAL_DESEMBOLSOS_ASESOR_INCONSISTENTE/,
  );
});

// =============================================
// DESEMBOLSOS AGRUPADOS
// =============================================

const GRUPO_BASE = {
  operacion_id: OPERACION_ID,
  asesor_id: ASESOR_ID,
  semestre_id: SEMESTRE_ID,
  fecha: FECHA,
  monto_total: "1500.00",
  referencia: "COMPROBANTE TEST",
  observacion: null,

  distribucion: [
    {
      pago_asesor_id: SERVICIO_1,
      operacion_id: OPERACION_1,
      updated_at_esperado: VERSION,
      monto: "1000.00",
    },
    {
      pago_asesor_id: SERVICIO_2,
      operacion_id: OPERACION_2,
      updated_at_esperado: VERSION,
      monto: "500.00",
    },
  ],
};

test("ASE-43. Valida desembolso agrupado", () => {
  const resultado = validarRegistrarDesembolsoAsesorAgrupadoInput(GRUPO_BASE);

  assert.equal(resultado.monto_total, "1500.00");
  assert.equal(resultado.distribucion.length, 2);
});

test("ASE-44. Rechaza distribucion incompatible", () => {
  assert.throws(
    () =>
      validarRegistrarDesembolsoAsesorAgrupadoInput({
        ...GRUPO_BASE,
        monto_total: "1501.00",
      }),
    /DISTRIBUCION_NO_COINCIDE_MONTO_TOTAL/,
  );
});

test("ASE-45. Rechaza servicios duplicados", () => {
  assert.throws(
    () =>
      validarRegistrarDesembolsoAsesorAgrupadoInput({
        ...GRUPO_BASE,
        distribucion: [
          GRUPO_BASE.distribucion[0],
          {
            ...GRUPO_BASE.distribucion[1],
            pago_asesor_id: SERVICIO_1,
          },
        ],
      }),
    /SERVICIO_DUPLICADO_GRUPO_DESEMBOLSO/,
  );
});

test("ASE-46. Rechaza UUID de desembolsos duplicados", () => {
  assert.throws(
    () =>
      validarRegistrarDesembolsoAsesorAgrupadoInput({
        ...GRUPO_BASE,
        distribucion: [
          GRUPO_BASE.distribucion[0],
          {
            ...GRUPO_BASE.distribucion[1],
            operacion_id: OPERACION_1,
          },
        ],
      }),
    /OPERACION_DUPLICADA_GRUPO_DESEMBOLSO/,
  );
});

test("ASE-47. Calcula distribucion completa", () => {
  const resultado = calcularDistribucionDesembolsoAsesor("1500.00", [
    {
      pago_asesor_id: SERVICIO_1,
      saldo_pendiente: "2000.00",
      monto: "1000.00",
    },
    {
      pago_asesor_id: SERVICIO_2,
      saldo_pendiente: "800.00",
      monto: "500.00",
    },
  ]);

  assert.equal(resultado.total_disponible, "2800.00");
  assert.equal(resultado.monto_distribuido, "1500.00");
  assert.equal(resultado.monto_sin_distribuir, "0.00");
  assert.equal(resultado.saldo_pendiente_final, "1300.00");
  assert.equal(resultado.distribucion_completa, true);
});

test("ASE-48. Detecta distribucion incompleta", () => {
  const resultado = calcularDistribucionDesembolsoAsesor("1500.00", [
    {
      pago_asesor_id: SERVICIO_1,
      saldo_pendiente: "2000.00",
      monto: "1000.00",
    },
  ]);

  assert.equal(resultado.monto_sin_distribuir, "500.00");
  assert.equal(resultado.distribucion_completa, false);
});

test("ASE-49. Rechaza distribucion superior al saldo", () => {
  assert.throws(
    () =>
      calcularDistribucionDesembolsoAsesor("1000.00", [
        {
          pago_asesor_id: SERVICIO_1,
          saldo_pendiente: "800.00",
          monto: "1000.00",
        },
      ]),
    /DESEMBOLSO_ASESOR_SUPERA_SALDO/,
  );
});

test("ASE-50. Rechaza importe agrupado sin saldo suficiente", () => {
  assert.throws(
    () =>
      calcularDistribucionDesembolsoAsesor("1500.00", [
        {
          pago_asesor_id: SERVICIO_1,
          saldo_pendiente: "800.00",
          monto: "500.00",
        },
      ]),
    /MONTO_GRUPO_SUPERA_SALDO_DISPONIBLE/,
  );
});
