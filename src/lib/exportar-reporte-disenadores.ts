import type { Worksheet } from "exceljs";

import type {
  ReporteDisenadores,
  DetalleReporteDisenadores,
} from "../types/reporte-disenadores";

import {
  ETIQUETAS_ESTADO_CONFIGURACION_EQUIPO,
  ETIQUETAS_CONCEPTO_EQUIPO_DISENO,
} from "../types/monto-equipo-diseno";

import { calcularDiferenciaMontoEquipoDiseno } from "../utils/montos-equipos-diseno";

import { solesACentimos } from "../utils/moneda";

// =============================================
// CONFIGURACION
// =============================================

const FORMATO_MONEDA = '"S/ "#,##0.00';

const COLOR_ENCABEZADO = "FF1E40AF";

const COLOR_TOTAL = "FFDBEAFE";

// =============================================
// CONVERTIR IMPORTES
// =============================================

function importeExcel(valor: string | null): number | null {
  if (valor === null) {
    return null;
  }

  const centimos = solesACentimos(valor);

  if (centimos > 999999999999999n || centimos < -999999999999999n) {
    throw new Error("El importe supera la precisión monetaria de Excel.");
  }

  return Number(centimos) / 100;
}

// =============================================
// ESTILOS
// =============================================

function configurarHoja(hoja: Worksheet, columnasMonetarias: number[]): void {
  hoja.views = [
    {
      state: "frozen",
      ySplit: 1,
    },
  ];

  const encabezado = hoja.getRow(1);

  encabezado.height = 28;

  encabezado.eachCell((celda) => {
    celda.font = {
      bold: true,
      color: { argb: "FFFFFFFF" },
    };

    celda.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: COLOR_ENCABEZADO },
    };

    celda.alignment = {
      vertical: "middle",
      horizontal: "center",
    };
  });

  hoja.autoFilter = {
    from: { row: 1, column: 1 },
    to: {
      row: hoja.rowCount,
      column: hoja.columnCount,
    },
  };

  for (const columna of columnasMonetarias) {
    hoja.getColumn(columna).numFmt = FORMATO_MONEDA;
  }
}

function aplicarEstiloTotal(hoja: Worksheet, numeroFila: number): void {
  const fila = hoja.getRow(numeroFila);

  fila.height = 24;

  fila.eachCell({ includeEmpty: true }, (celda) => {
    celda.font = { bold: true };

    celda.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: COLOR_TOTAL },
    };

    celda.border = {
      top: { style: "thin" },
    };
  });
}

// =============================================
// VALIDAR CONSISTENCIA
// =============================================

function validarDetalles(
  reporte: ReporteDisenadores,
  detalles: readonly DetalleReporteDisenadores[],
): void {
  const semestres = new Map(
    reporte.semestres.map((semestre) => [semestre.semestre_id, semestre]),
  );

  const verificados = new Set<string>();

  const historiales = new Set<string>();

  for (const detalle of detalles) {
    const semestre = detalle.semestre;

    const original = semestres.get(semestre.semestre_id);

    if (
      !original ||
      verificados.has(semestre.semestre_id) ||
      original.semestre_codigo !== semestre.semestre_codigo ||
      original.equipo_extras !== semestre.equipo_extras ||
      original.disenadores_externos !== semestre.disenadores_externos ||
      original.monto_total !== semestre.monto_total ||
      original.estado !== semestre.estado
    ) {
      throw new Error("La información cambió. Actualice el reporte.");
    }

    verificados.add(semestre.semestre_id);

    const conceptos = [
      {
        original: original.registro_equipo_extras,
        detalle: detalle.equipo_extras,
      },
      {
        original: original.registro_disenadores_externos,
        detalle: detalle.disenadores_externos,
      },
    ];

    for (const concepto of conceptos) {
      const registro = concepto.original;

      const actual = concepto.detalle;

      if (!registro && !actual) {
        continue;
      }

      if (
        !registro ||
        !actual ||
        registro.id !== actual.id ||
        registro.semestre_id !== actual.semestre_id ||
        registro.concepto !== actual.concepto ||
        registro.updated_at !== actual.updated_at ||
        registro.monto_asignado !== actual.monto_asignado ||
        registro.observacion !== actual.observacion
      ) {
        throw new Error("Los montos cambiaron. Actualice el reporte.");
      }

      const historial = [...actual.historial].reverse();

      if (historial.length === 0) {
        throw new Error("HISTORIAL_EXPORTACION_DISENO_INCONSISTENTE");
      }

      let anterior: string | null = null;

      for (let i = 0; i < historial.length; i++) {
        const movimiento = historial[i];

        if (
          historiales.has(movimiento.id) ||
          movimiento.monto_equipo_id !== actual.id ||
          movimiento.monto_anterior !== anterior ||
          movimiento.tipo_operacion !== (i === 0 ? "creacion" : "ajuste") ||
          (i > 0 && movimiento.monto_anterior === movimiento.monto_nuevo)
        ) {
          throw new Error("HISTORIAL_EXPORTACION_DISENO_INCONSISTENTE");
        }

        historiales.add(movimiento.id);

        anterior = movimiento.monto_nuevo;
      }

      if (
        anterior !== actual.monto_asignado ||
        historial[historial.length - 1].observacion !== actual.observacion
      ) {
        throw new Error("El historial no coincide con el monto actual.");
      }
    }
  }

  if (verificados.size !== semestres.size) {
    throw new Error("No se recuperaron todos los detalles del reporte.");
  }
}

// =============================================
// GENERAR EXCEL
// =============================================

export async function exportarReporteDisenadores(
  reporte: ReporteDisenadores,
  detalles: readonly DetalleReporteDisenadores[],
): Promise<void> {
  validarDetalles(reporte, detalles);

  const { default: ExcelJS } = await import("exceljs");

  const libro = new ExcelJS.Workbook();

  libro.creator = "SIMRA";

  libro.created = new Date();

  libro.title = "Reporte de diseñadores y recursos";

  // ===========================================
  // HOJA 1: RESUMEN
  // ===========================================

  const resumen = libro.addWorksheet("Resumen");

  resumen.columns = [
    { header: "Semestre", width: 18 },
    { header: "Equipo extras", width: 22 },
    { header: "Diseñadores externos", width: 25 },
    { header: "Total asignado", width: 22 },
    { header: "Monto registrado", width: 22 },
    { header: "Estado", width: 28 },
  ];

  for (const semestre of reporte.semestres) {
    resumen.addRow([
      semestre.semestre_codigo,

      importeExcel(semestre.equipo_extras),

      importeExcel(semestre.disenadores_externos),

      importeExcel(semestre.monto_total),

      importeExcel(semestre.monto_registrado),

      ETIQUETAS_ESTADO_CONFIGURACION_EQUIPO[semestre.estado],
    ]);
  }

  configurarHoja(resumen, [2, 3, 4, 5]);

  const indicadores = reporte.indicadores;

  const total = resumen.addRow([
    "TOTAL",

    importeExcel(indicadores.equipo_extras),

    importeExcel(indicadores.disenadores_externos),

    importeExcel(indicadores.monto_total),

    importeExcel(indicadores.monto_registrado),

    indicadores.configuracion_completa
      ? "Configuración completa"
      : "Configuración incompleta",
  ]);

  aplicarEstiloTotal(resumen, total.number);

  resumen.addRow([]);

  resumen.addRow(["Año académico", String(reporte.filtros.anio ?? "Todos")]);

  resumen.addRow([
    "Semestre",
    reporte.filtros.semestre_id
      ? (reporte.semestres[0]?.semestre_codigo ?? "—")
      : "Todos",
  ]);

  resumen.addRow(["Fecha de consulta", reporte.generado_en]);

  resumen.addRow([]);

  resumen.addRow([
    "Las celdas monetarias vacías representan importes no configurados.",
  ]);

  resumen.addRow([
    "Los montos asignados no representan desembolsos realizados.",
  ]);

  // ===========================================
  // HOJA 2: HISTORIAL
  // ===========================================

  const historial = libro.addWorksheet("Historial");

  historial.columns = [
    { header: "Semestre", width: 18 },
    { header: "Concepto", width: 28 },
    { header: "Fecha y hora (Lima)", width: 25 },
    { header: "Operación", width: 16 },
    { header: "Monto anterior", width: 22 },
    { header: "Monto nuevo", width: 22 },
    { header: "Variación", width: 22 },
    { header: "Observación", width: 55 },
    { header: "ID monto", width: 40 },
    { header: "ID historial", width: 40 },
  ];

  const formatoFecha = new Intl.DateTimeFormat("es-PE", {
    dateStyle: "short",
    timeStyle: "medium",
    timeZone: "America/Lima",
  });

  for (const detalle of detalles) {
    const conceptos = [detalle.equipo_extras, detalle.disenadores_externos];

    for (const concepto of conceptos) {
      if (!concepto) continue;

      for (const movimiento of concepto.historial) {
        const diferencia =
          movimiento.monto_anterior === null
            ? null
            : calcularDiferenciaMontoEquipoDiseno(
                movimiento.monto_anterior,
                movimiento.monto_nuevo,
              );

        historial.addRow([
          detalle.semestre.semestre_codigo,

          ETIQUETAS_CONCEPTO_EQUIPO_DISENO[concepto.concepto],

          formatoFecha.format(new Date(movimiento.created_at)),

          movimiento.tipo_operacion === "creacion" ? "Creación" : "Ajuste",

          importeExcel(movimiento.monto_anterior),

          importeExcel(movimiento.monto_nuevo),

          importeExcel(diferencia),

          movimiento.observacion,

          concepto.id,

          movimiento.id,
        ]);
      }
    }
  }

  configurarHoja(historial, [5, 6, 7]);

  historial.getColumn(8).alignment = {
    vertical: "top",
    wrapText: true,
  };

  historial.addRow([]);

  historial.addRow([
    "Los movimientos históricos no deben sumarse como gastos ni pagos.",
  ]);

  // ===========================================
  // DESCARGAR ARCHIVO
  // ===========================================

  const buffer = await libro.xlsx.writeBuffer();

  const archivo = new Blob([new Uint8Array(buffer)], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });

  const periodo = reporte.filtros.anio ?? "general";

  const fecha = new Date().toISOString().slice(0, 10);

  const nombre = `SIMRA_Disenadores_${periodo}_${fecha}.xlsx`;

  const url = URL.createObjectURL(archivo);

  const enlace = document.createElement("a");

  enlace.href = url;

  enlace.download = nombre;

  document.body.appendChild(enlace);

  enlace.click();

  enlace.remove();

  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
