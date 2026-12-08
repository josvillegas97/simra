import test from "node:test";
import assert from "node:assert/strict";

import type { ServicioAsesorResumen } from "../src/types/asesor.ts";

import type { CatalogosReporteAsesores } from "../src/types/reporte-asesores.ts";

import {
  obtenerAnioAsesoria,
  obtenerAniosReporteAsesores,
  filtrarAsesoriasPorAnio,
  calcularAvancePagoAsesores,
  generarReporteAsesores,
} from "../src/utils/reporte-asesores.ts";

// =============================================
// DATOS FICTICIOS
// =============================================

function crearServicio(
  cambios: Partial<ServicioAsesorResumen> = {},
): ServicioAsesorResumen {
  return {
    id: "S1",
    asesor_id: "A1",
    grupo_id: null,

    semestre_id: "SEM1",
    semestre_codigo: "2090-1",

    escuela_id: "E1",
    escuela_nombre: "Administracion",

    facultad_id: "F1",
    facultad_nombre: "Ciencias Empresariales",

    asesor_nombre: "Asesor de prueba",
    tipo_asesor: "docente",
    asesor_activo: true,

    modalidad: "curso",
    cantidad: 2,

    monto_unitario: "800.00",
    monto_total: "1600.00",
    monto_desembolsado: "600.00",
    saldo_pendiente: "1000.00",

    estado_administrativo: "Aprobado",
    estado_pago: "parcial",

    descripcion: null,
    observacion: null,

    created_at: "2090-01-01T00:00:00Z",
    updated_at: "2090-01-01T00:00:00Z",

    ...cambios,
  };
}

function crearCatalogos(): CatalogosReporteAsesores {
  return {
    anios: [],

    semestres: [
      { id: "SEM1", codigo: "2090-1" },
      { id: "SEM2", codigo: "2091-1" },
    ],

    facultades: [],
    escuelas: [],
    asesores: [],
  };
}

// =============================================
// PRUEBAS DE FILTROS
// =============================================

test("RPA-01. Obtiene anio academico", () => {
  assert.equal(obtenerAnioAsesoria("2090-1"), 2090);
});

test("RPA-02. Rechaza codigo sin anio", () => {
  assert.equal(obtenerAnioAsesoria("INVALIDO"), null);
});

test("RPA-03. Obtiene anios sin duplicados", () => {
  assert.deepEqual(
    obtenerAniosReporteAsesores([
      { codigo: "2090-1" },
      { codigo: "2090-2" },
      { codigo: "2091-1" },
    ]),
    [2091, 2090],
  );
});

test("RPA-04. Filtra servicios por anio", () => {
  const registros = [
    crearServicio(),
    crearServicio({
      id: "S2",
      semestre_id: "SEM2",
      semestre_codigo: "2091-1",
    }),
  ];

  assert.equal(filtrarAsesoriasPorAnio(registros, 2090).length, 1);
});

test("RPA-05. Conserva todos los anios", () => {
  assert.equal(
    filtrarAsesoriasPorAnio([crearServicio(), crearServicio({ id: "S2" })])
      .length,
    2,
  );
});

test("RPA-06. Rechaza anio invalido", () => {
  assert.throws(
    () => filtrarAsesoriasPorAnio([], -1),
    /ANIO_REPORTE_ASESOR_INVALIDO/,
  );
});

// =============================================
// PRUEBAS DE AVANCE
// =============================================

test("RPA-07. Calcula avance parcial", () => {
  assert.equal(calcularAvancePagoAsesores("1600.00", "600.00"), 37.5);
});

test("RPA-08. Calcula pago completo", () => {
  assert.equal(calcularAvancePagoAsesores("800.00", "800.00"), 100);
});

test("RPA-09. Calcula avance sin desembolsos", () => {
  assert.equal(calcularAvancePagoAsesores("800.00", "0.00"), 0);
});

test("RPA-10. No divide entre cero", () => {
  assert.equal(calcularAvancePagoAsesores("0.00", "0.00"), null);
});

test("RPA-11. Rechaza desembolso excesivo", () => {
  assert.throws(
    () => calcularAvancePagoAsesores("100.00", "200.00"),
    /AVANCE_PAGO_ASESOR_INCONSISTENTE/,
  );
});

test("RPA-12. Conserva precision porcentual", () => {
  assert.equal(calcularAvancePagoAsesores("14500.00", "6100.00"), 42.07);
});

// =============================================
// PRUEBAS DEL REPORTE
// =============================================

test("RPA-13. Genera indicadores economicos", () => {
  const reporte = generarReporteAsesores([crearServicio()], crearCatalogos());

  assert.equal(reporte.indicadores.monto_total, "1600.00");

  assert.equal(reporte.indicadores.monto_desembolsado, "600.00");

  assert.equal(reporte.indicadores.saldo_pendiente, "1000.00");
});

test("RPA-14. Consolida servicios del mismo asesor", () => {
  const reporte = generarReporteAsesores(
    [crearServicio(), crearServicio({ id: "S2" })],
    crearCatalogos(),
  );

  assert.equal(reporte.consolidado_asesores.length, 1);

  assert.equal(reporte.consolidado_asesores[0].monto_total, "3200.00");
});

test("RPA-15. Respeta filtro por escuela", () => {
  const reporte = generarReporteAsesores(
    [
      crearServicio(),
      crearServicio({
        id: "S2",
        escuela_id: "E2",
      }),
    ],
    crearCatalogos(),
    { escuela_id: "E1" },
  );

  assert.equal(reporte.servicios.length, 1);
});

test("RPA-16. Combina filtros academicos", () => {
  const reporte = generarReporteAsesores(
    [
      crearServicio(),
      crearServicio({
        id: "S2",
        semestre_id: "SEM2",
        semestre_codigo: "2091-1",
      }),
    ],
    crearCatalogos(),
    {
      anio: 2090,
      escuela_id: "E1",
      asesor_id: "A1",
    },
  );

  assert.equal(reporte.servicios.length, 1);
});

test("RPA-17. Respeta filtro de estado de pago", () => {
  const reporte = generarReporteAsesores([crearServicio()], crearCatalogos(), {
    estado_pago: "pagado",
  });

  assert.equal(reporte.servicios.length, 0);
});

test("RPA-18. Genera reporte vacio", () => {
  const reporte = generarReporteAsesores([], crearCatalogos());

  assert.equal(reporte.indicadores.monto_total, "0.00");

  assert.equal(reporte.porcentaje_desembolsado, null);

  assert.equal(reporte.consolidado_asesores.length, 0);
});

test("RPA-19. Rechaza servicios duplicados", () => {
  assert.throws(
    () =>
      generarReporteAsesores(
        [crearServicio(), crearServicio()],
        crearCatalogos(),
      ),
    /SERVICIO_ASESOR_DUPLICADO/,
  );
});

test("RPA-20. No modifica registros originales", () => {
  const registros = [crearServicio()];

  const anterior = JSON.stringify(registros);

  generarReporteAsesores(registros, crearCatalogos(), { anio: 2090 });

  assert.equal(JSON.stringify(registros), anterior);
});
