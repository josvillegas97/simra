import test from "node:test";
import assert from "node:assert/strict";

import type { EquiposDisenoSemestral } from "../src/types/monto-equipo-diseno.ts";

import { calcularMontosEquiposDiseno } from "../src/utils/montos-equipos-diseno.ts";

import {
  obtenerAnioDiseno,
  generarReporteDisenadores,
} from "../src/utils/reporte-disenadores.ts";

// =============================================
// DATOS FICTICIOS
// =============================================

function crearSemestre(
  id = "SEM1",
  codigo = "2090-1",
  extras: string | null = "1000.00",
  externos: string | null = "400.00",
): EquiposDisenoSemestral {
  return {
    semestre_id: id,

    semestre_codigo: codigo,

    inicio: "2090-01-01",

    fin: "2090-06-30",

    ...calcularMontosEquiposDiseno({
      equipo_extras: extras,
      disenadores_externos: externos,
    }),

    registro_equipo_extras: null,

    registro_disenadores_externos: null,
  };
}

function crearFuentes(): EquiposDisenoSemestral[] {
  return [
    crearSemestre(),

    crearSemestre("SEM2", "2090-2", "2000.00", "600.00"),
  ];
}

// =============================================
// FILTROS
// =============================================

test("RPD-01. Obtiene anio academico", () => {
  assert.equal(obtenerAnioDiseno("2090-1"), 2090);
});

test("RPD-02. Rechaza codigo invalido", () => {
  assert.equal(obtenerAnioDiseno("INVALIDO"), null);
});

test("RPD-03. Obtiene anios sin duplicados", () => {
  const reporte = generarReporteDisenadores([
    ...crearFuentes(),
    crearSemestre("SEM3", "2091-1"),
  ]);

  assert.deepEqual(reporte.catalogos.anios, [2091, 2090]);
});

test("RPD-04. Filtra por anio", () => {
  const reporte = generarReporteDisenadores(
    [...crearFuentes(), crearSemestre("SEM3", "2091-1")],
    { anio: 2090 },
  );

  assert.equal(reporte.semestres.length, 2);
});

test("RPD-05. Filtra por semestre", () => {
  const reporte = generarReporteDisenadores(crearFuentes(), {
    semestre_id: "SEM1",
  });

  assert.equal(reporte.semestres.length, 1);

  assert.equal(reporte.indicadores.monto_total, "1400.00");
});

test("RPD-06. Rechaza anio invalido", () => {
  assert.throws(
    () => generarReporteDisenadores(crearFuentes(), { anio: -1 }),
    /ANIO_REPORTE_DISENO_INVALIDO/,
  );
});

// =============================================
// CONSOLIDACION ECONOMICA
// =============================================

test("RPD-07. Consolida equipo extras", () => {
  const reporte = generarReporteDisenadores(crearFuentes());

  assert.equal(reporte.indicadores.equipo_extras, "3000.00");
});

test("RPD-08. Consolida disenadores externos", () => {
  const reporte = generarReporteDisenadores(crearFuentes());

  assert.equal(reporte.indicadores.disenadores_externos, "1000.00");
});

test("RPD-09. Consolida monto total", () => {
  const reporte = generarReporteDisenadores(crearFuentes());

  assert.equal(reporte.indicadores.monto_total, "4000.00");
});

test("RPD-10. Calcula porcentajes de distribucion", () => {
  const reporte = generarReporteDisenadores(crearFuentes());

  assert.equal(reporte.indicadores.porcentaje_equipo_extras, 75);

  assert.equal(reporte.indicadores.porcentaje_disenadores_externos, 25);
});

test("RPD-11. Conserva precision monetaria", () => {
  const reporte = generarReporteDisenadores([
    crearSemestre("SEM1", "2090-1", "0.10", "0.20"),
  ]);

  assert.equal(reporte.indicadores.monto_total, "0.30");
});

// =============================================
// CONFIGURACION INCOMPLETA
// =============================================

test("RPD-12. Conserva monto desconocido", () => {
  const reporte = generarReporteDisenadores([
    crearSemestre("SEM1", "2090-1", "1000.00", null),
  ]);

  assert.equal(reporte.indicadores.disenadores_externos, null);

  assert.equal(reporte.indicadores.monto_total, null);
});

test("RPD-13. Conserva monto registrado parcial", () => {
  const reporte = generarReporteDisenadores([
    crearSemestre("SEM1", "2090-1", "1000.00", null),
  ]);

  assert.equal(reporte.indicadores.monto_registrado, "1000.00");
});

test("RPD-14. No presenta total anual incompleto", () => {
  const reporte = generarReporteDisenadores([
    crearSemestre(),

    crearSemestre("SEM2", "2090-2", "2000.00", null),
  ]);

  assert.equal(reporte.indicadores.equipo_extras, "3000.00");

  assert.equal(reporte.indicadores.disenadores_externos, null);

  assert.equal(reporte.indicadores.monto_total, null);

  assert.equal(reporte.indicadores.monto_registrado, "3400.00");
});

test("RPD-15. Diferencia cero de desconocido", () => {
  const reporte = generarReporteDisenadores([
    crearSemestre("SEM1", "2090-1", "1000.00", "0.00"),
  ]);

  assert.equal(reporte.indicadores.monto_total, "1000.00");

  assert.equal(reporte.indicadores.configuracion_completa, true);
});

test("RPD-16. No divide entre cero", () => {
  const reporte = generarReporteDisenadores([
    crearSemestre("SEM1", "2090-1", "0.00", "0.00"),
  ]);

  assert.equal(reporte.indicadores.porcentaje_equipo_extras, null);

  assert.equal(reporte.indicadores.monto_total, "0.00");
});

test("RPD-17. No calcula porcentajes incompletos", () => {
  const reporte = generarReporteDisenadores([
    crearSemestre("SEM1", "2090-1", "1000.00", null),
  ]);

  assert.equal(reporte.indicadores.porcentaje_equipo_extras, null);

  assert.equal(reporte.indicadores.porcentaje_disenadores_externos, null);
});

// =============================================
// INTEGRIDAD
// =============================================

test("RPD-18. Rechaza semestres duplicados", () => {
  assert.throws(
    () => generarReporteDisenadores([crearSemestre(), crearSemestre()]),
    /SEMESTRE_REPORTE_DISENO_DUPLICADO/,
  );
});

test("RPD-19. Rechaza totales inconsistentes", () => {
  const semestre = crearSemestre();

  semestre.monto_total = "9999.00";

  assert.throws(
    () => generarReporteDisenadores([semestre]),
    /SEMESTRE_REPORTE_DISENO_INCONSISTENTE/,
  );
});

test("RPD-20. Genera reporte vacio", () => {
  const reporte = generarReporteDisenadores([]);

  assert.equal(reporte.indicadores.total_semestres, 0);

  assert.equal(reporte.indicadores.monto_registrado, "0.00");

  assert.equal(reporte.indicadores.monto_total, null);
});

test("RPD-21. Conserva estados de configuracion", () => {
  const reporte = generarReporteDisenadores([
    crearSemestre(),

    crearSemestre("SEM2", "2090-2", "2000.00", null),

    crearSemestre("SEM3", "2091-1", null, null),
  ]);

  assert.equal(reporte.indicadores.semestres_configurados, 1);

  assert.equal(reporte.indicadores.semestres_configuracion_parcial, 1);

  assert.equal(reporte.indicadores.semestres_sin_configurar, 1);
});

test("RPD-22. No modifica fuentes originales", () => {
  const fuentes = crearFuentes();

  const anterior = JSON.stringify(fuentes);

  generarReporteDisenadores(fuentes, { anio: 2090 });

  assert.equal(JSON.stringify(fuentes), anterior);
});
