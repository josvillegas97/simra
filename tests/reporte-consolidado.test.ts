import test from "node:test";
import assert from "node:assert/strict";

import type { FuentesReporteCostosCiclo } from "../src/types/reporte-costos-ciclo.ts";

import {
  sumarImportesConsolidado,
  restarImportesConsolidado,
  calcularPorcentajeConsolidado,
  obtenerEstadoPresupuestario,
  generarReporteConsolidado,
} from "../src/utils/reporte-consolidado.ts";

// =============================================
// FUENTES FICTICIAS
// =============================================

function crearFuentes(): FuentesReporteCostosCiclo {
  return {
    semestres: [
      {
        id: "SEM1",
        codigo: "2090-1",
        inicio: null,
        fin: null,
      },
      {
        id: "SEM2",
        codigo: "2090-2",
        inicio: null,
        fin: null,
      },
    ],

    facultades: [
      {
        id: "F1",
        nombre: "Facultad de prueba",
      },
    ],

    escuelas: [
      {
        id: "E1",
        facultad_id: "F1",
        nombre: "Escuela de prueba",
      },
    ],

    cursos: [
      {
        curso_semestre_id: "CS1",
        curso_id: "C1",
        semestre_id: "SEM1",
        facultad_id: "F1",
        escuela_id: "E1",
        nombre: "Curso de prueba",
        ciclo: 2,
      },
      {
        curso_semestre_id: "CS2",
        curso_id: "C2",
        semestre_id: "SEM2",
        facultad_id: "F1",
        escuela_id: "E1",
        nombre: "Curso sin valorizar",
        ciclo: 4,
      },
    ],

    componentes: [
      {
        id: "COMP1",
        curso_semestre_id: "CS1",
        cantidad: "1",
        monto_unitario: "2400.00",
      },
    ],

    asignaciones: [
      {
        id: "ASIG1",
        curso_semestre_id: "CS1",
      },
    ],

    trabajos: [
      {
        id: "T1",
        asignacion_id: "ASIG1",
        componente_id: "COMP1",
      },
    ],

    remuneraciones: [
      {
        id: "R1",
        trabajo_id: "T1",
        monto_base: "900.00",
        monto_descuento: "160.00",
        monto: "740.00",
        monto_desembolsado: "450.00",
      },
    ],

    asesorias: [
      {
        id: "ASE1",
        semestre_id: "SEM1",
        escuela_id: "E1",
        monto_total: "9900.00",
        monto_desembolsado: "4300.00",
      },
      {
        id: "ASE2",
        semestre_id: "SEM2",
        escuela_id: "E1",
        monto_total: "4600.00",
        monto_desembolsado: "1800.00",
      },
    ],

    montos_diseno: [
      {
        id: "D1",
        semestre_id: "SEM1",
        concepto: "equipo_extras",
        monto_asignado: "1000.00",
      },
      {
        id: "D2",
        semestre_id: "SEM1",
        concepto: "disenadores_externos",
        monto_asignado: "400.00",
      },
      {
        id: "D3",
        semestre_id: "SEM2",
        concepto: "equipo_extras",
        monto_asignado: "2000.00",
      },
      {
        id: "D4",
        semestre_id: "SEM2",
        concepto: "disenadores_externos",
        monto_asignado: "600.00",
      },
    ],

    presupuestos: [
      {
        id: "P1",
        semestre_id: "SEM1",
        monto_asignado: "5200.00",
      },
      {
        id: "P2",
        semestre_id: "SEM2",
        monto_asignado: "6000.00",
      },
    ],
  };
}

// =============================================
// UTILIDADES MONETARIAS
// =============================================

test("RCF-01. Conserva precision monetaria", () => {
  assert.equal(sumarImportesConsolidado(["0.10", "0.20"]), "0.30");
});

test("RCF-02. Conserva importes desconocidos", () => {
  assert.equal(sumarImportesConsolidado(["100.00", null]), null);
});

test("RCF-03. Diferencia cero de desconocido", () => {
  assert.equal(sumarImportesConsolidado(["0.00", "0.00"]), "0.00");
});

test("RCF-04. No suma conjuntos vacios", () => {
  assert.equal(sumarImportesConsolidado([]), null);
});

test("RCF-05. Conserva saldos negativos", () => {
  assert.equal(restarImportesConsolidado("100.00", "200.00"), "-100.00");
});

test("RCF-06. No calcula saldo desconocido", () => {
  assert.equal(restarImportesConsolidado(null, "200.00"), null);
});

test("RCF-07. Permite porcentajes superiores a 100", () => {
  assert.equal(calcularPorcentajeConsolidado("19240.00", "11200.00"), 171.79);
});

test("RCF-08. No divide entre cero", () => {
  assert.equal(calcularPorcentajeConsolidado("100.00", "0.00"), null);
});

test("RCF-09. Conserva porcentaje desconocido", () => {
  assert.equal(calcularPorcentajeConsolidado(null, "100.00"), null);
});

// =============================================
// ESTADOS PRESUPUESTARIOS
// =============================================

test("RCF-10. Identifica deficit", () => {
  assert.equal(obtenerEstadoPresupuestario("-100.00", 1), "deficit");
});

test("RCF-11. Identifica superavit", () => {
  assert.equal(obtenerEstadoPresupuestario("100.00", 1), "superavit");
});

test("RCF-12. Identifica equilibrio", () => {
  assert.equal(obtenerEstadoPresupuestario("0.00", 1), "equilibrado");
});

test("RCF-13. Identifica informacion incompleta", () => {
  assert.equal(obtenerEstadoPresupuestario(null, 1), "incompleto");
});

test("RCF-14. Identifica ausencia de resultados", () => {
  assert.equal(obtenerEstadoPresupuestario(null, 0), "sin_resultados");
});

// =============================================
// CONSOLIDADO FINANCIERO
// =============================================

test("RCF-15. Consolida presupuesto anual", () => {
  const reporte = generarReporteConsolidado(crearFuentes(), { anio: 2090 });

  assert.equal(reporte.indicadores.presupuesto_asignado, "11200.00");
});

test("RCF-16. Consolida obligaciones reconocidas", () => {
  const reporte = generarReporteConsolidado(crearFuentes());

  assert.equal(reporte.indicadores.total_reconocido, "15240.00");
});

test("RCF-17. Consolida desembolsos registrados", () => {
  const reporte = generarReporteConsolidado(crearFuentes());

  assert.equal(reporte.indicadores.total_desembolsado, "6550.00");
});

test("RCF-18. Consolida obligaciones pendientes", () => {
  const reporte = generarReporteConsolidado(crearFuentes());

  assert.equal(reporte.indicadores.total_pendiente, "8690.00");
});

test("RCF-19. No duplica montos de diseno", () => {
  const reporte = generarReporteConsolidado(crearFuentes());

  assert.equal(reporte.indicadores.total_diseno, "4000.00");

  assert.equal(reporte.indicadores.gasto_proyectado, "19240.00");
});

test("RCF-20. Calcula saldo presupuestario", () => {
  const reporte = generarReporteConsolidado(crearFuentes());

  assert.equal(reporte.indicadores.saldo_presupuestario, "-8040.00");

  assert.equal(reporte.indicadores.estado_presupuestario, "deficit");
});

test("RCF-21. Respeta filtro semestral", () => {
  const reporte = generarReporteConsolidado(crearFuentes(), {
    anio: 2090,
    semestre_id: "SEM1",
  });

  assert.equal(reporte.semestres.length, 1);

  assert.equal(reporte.indicadores.gasto_proyectado, "12040.00");

  assert.equal(reporte.indicadores.saldo_presupuestario, "-6840.00");
});

test("RCF-22. Separa saldo academico y presupuestario", () => {
  const reporte = generarReporteConsolidado(crearFuentes());

  assert.equal(reporte.indicadores.saldo_final_academico, null);

  assert.equal(reporte.indicadores.saldo_presupuestario, "-8040.00");

  assert.equal(reporte.indicadores.valorizacion_completa, false);

  assert.equal(reporte.indicadores.informacion_financiera_completa, true);
});

test("RCF-23. Conserva presupuesto incompleto", () => {
  const fuentes = crearFuentes();

  fuentes.presupuestos.pop();

  const reporte = generarReporteConsolidado(fuentes);

  assert.equal(reporte.indicadores.presupuesto_asignado, null);

  assert.equal(reporte.indicadores.saldo_presupuestario, null);

  assert.equal(reporte.indicadores.gasto_proyectado, "19240.00");
});

test("RCF-24. Conserva montos de diseno incompletos", () => {
  const fuentes = crearFuentes();

  fuentes.montos_diseno.pop();

  const reporte = generarReporteConsolidado(fuentes);

  assert.equal(reporte.indicadores.gasto_proyectado, null);

  assert.equal(reporte.indicadores.total_reconocido, "15240.00");

  assert.equal(reporte.indicadores.saldo_presupuestario, null);
});

test("RCF-25. Conserva asesorias con importe desconocido", () => {
  const fuentes = crearFuentes();

  fuentes.asesorias[0].monto_total = null;

  const reporte = generarReporteConsolidado(fuentes);

  assert.equal(reporte.indicadores.total_reconocido, null);

  assert.equal(reporte.indicadores.total_pendiente, null);

  assert.equal(reporte.indicadores.total_desembolsado, "6550.00");

  assert.equal(reporte.indicadores.gasto_proyectado, null);
});

test("RCF-26. Incluye importes sin cursos registrados", () => {
  const fuentes = crearFuentes();

  fuentes.cursos = fuentes.cursos.filter(
    (curso) => curso.semestre_id !== "SEM2",
  );

  const reporte = generarReporteConsolidado(fuentes, { semestre_id: "SEM2" });

  assert.equal(reporte.indicadores.cantidad_cursos, 0);

  assert.equal(reporte.indicadores.gasto_proyectado, "7200.00");

  assert.equal(reporte.indicadores.saldo_presupuestario, "-1200.00");
});

test("RCF-27. Conserva asesorias sin distribucion por ciclo", () => {
  const reporte = generarReporteConsolidado(crearFuentes());

  assert.equal(reporte.ciclos[0].pago_asesores, null);

  assert.equal(reporte.indicadores.pago_asesores, "14500.00");

  assert.ok(
    reporte.importes_no_distribuidos.some(
      (importe) => importe.concepto === "asesores",
    ),
  );
});

test("RCF-28. No modifica las fuentes originales", () => {
  const fuentes = crearFuentes();

  const anterior = JSON.stringify(fuentes);

  generarReporteConsolidado(fuentes);

  assert.equal(JSON.stringify(fuentes), anterior);
});

test("RCF-29. Rechaza anio no disponible", () => {
  assert.throws(
    () => generarReporteConsolidado(crearFuentes(), { anio: 2099 }),
    /ANIO_REPORTE_NO_DISPONIBLE/,
  );
});

test("RCF-30. Genera reporte sin semestres", () => {
  const fuentes: FuentesReporteCostosCiclo = {
    semestres: [],
    facultades: [],
    escuelas: [],
    cursos: [],
    componentes: [],
    asignaciones: [],
    trabajos: [],
    remuneraciones: [],
    asesorias: [],
    montos_diseno: [],
    presupuestos: [],
  };

  const reporte = generarReporteConsolidado(fuentes);

  assert.equal(reporte.indicadores.estado_presupuestario, "sin_resultados");

  assert.equal(reporte.indicadores.presupuesto_asignado, null);

  assert.equal(reporte.indicadores.gasto_proyectado, null);
});
