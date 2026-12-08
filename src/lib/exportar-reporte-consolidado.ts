import type { Worksheet } from "exceljs";

import type { ReporteConsolidado } from "../types/reporte-consolidado";

import { solesACentimos } from "../utils/moneda";

// =============================================
// CONFIGURACION
// =============================================

const FORMATO_MONEDA = '"S/ "#,##0.00;[Red]-"S/ "#,##0.00';

const FORMATO_PORCENTAJE = "0.00%";

const COLOR_ENCABEZADO = "FF1E40AF";

const COLOR_TOTAL = "FFDBEAFE";

const ESTADOS = {
  superavit: "Superávit proyectado",
  equilibrado: "Equilibrado",
  deficit: "Déficit proyectado",
  incompleto: "Información incompleta",
  sin_resultados: "Sin resultados",
};

const CONCEPTOS = {
  asesores: "Asesorías",
  equipo_extras: "Equipo extras",
  disenadores_externos: "Diseñadores externos",
};

const MOTIVOS = {
  asesoria_sin_ciclo: "Asesoría sin relación directa con un ciclo",

  semestre_sin_cursos: "Semestre sin cursos registrados",

  escuela_sin_cursos: "Escuela sin cursos registrados",
};

// =============================================
// CONVERSION MONETARIA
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

function porcentajeExcel(valor: number | null): number | null {
  return valor === null ? null : valor / 100;
}

// =============================================
// ESTILOS
// =============================================

function aplicarEncabezado(hoja: Worksheet, numeroFila: number): void {
  const fila = hoja.getRow(numeroFila);

  fila.height = 30;

  fila.eachCell((celda) => {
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
      wrapText: true,
    };
  });
}

function aplicarTotal(hoja: Worksheet, numeroFila: number): void {
  const fila = hoja.getRow(numeroFila);

  fila.height = 24;

  fila.eachCell({ includeEmpty: true }, (celda) => {
    celda.font = {
      bold: true,
    };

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

function configurarHoja(hoja: Worksheet, columnasMonetarias: number[]): void {
  hoja.views = [
    {
      state: "frozen",
      ySplit: 1,
    },
  ];

  aplicarEncabezado(hoja, 1);

  for (const columna of columnasMonetarias) {
    hoja.getColumn(columna).numFmt = FORMATO_MONEDA;
  }
}

function agregarNota(hoja: Worksheet, mensaje: string): void {
  const fila = hoja.addRow([mensaje]);

  hoja.mergeCells(fila.number, 1, fila.number, hoja.columnCount);

  fila.height = 32;

  fila.getCell(1).font = {
    italic: true,
    color: { argb: "FF64748B" },
    size: 10,
  };

  fila.getCell(1).alignment = {
    wrapText: true,
    vertical: "middle",
  };
}

// =============================================
// PERIODO CONSULTADO
// =============================================

function obtenerPeriodo(reporte: ReporteConsolidado): string {
  if (reporte.filtros.semestre_id) {
    return reporte.semestres[0]?.semestre_codigo ?? "Semestre";
  }

  if (reporte.filtros.anio !== undefined) {
    return String(reporte.filtros.anio);
  }

  return "General";
}

// =============================================
// EXPORTAR CONSOLIDADO FINANCIERO
// =============================================

export async function exportarReporteConsolidado(
  reporte: ReporteConsolidado,
): Promise<void> {
  if (reporte.semestres.length === 0) {
    throw new Error("No existen resultados para exportar.");
  }

  const { default: ExcelJS } = await import("exceljs");

  const libro = new ExcelJS.Workbook();

  libro.creator = "SIMRA";

  libro.created = new Date();

  libro.title = "Consolidado financiero";

  const i = reporte.indicadores;

  // ===========================================
  // HOJA 1: CONSOLIDADO
  // ===========================================

  const consolidado = libro.addWorksheet("Consolidado");

  consolidado.columns = [
    { header: "Concepto", width: 38 },
    { header: "Importe", width: 24 },
    { header: "Descripción", width: 65 },
  ];

  consolidado.addRows([
    [
      "Presupuesto asignado",
      importeExcel(i.presupuesto_asignado),
      "Presupuesto autorizado del periodo.",
    ],
    [
      "Costo de materiales conocido",
      importeExcel(i.costo_materiales_conocido),
      "Costo de los componentes registrados.",
    ],
    [
      "Costo total valorizado",
      importeExcel(i.costo_materiales),
      "Disponible cuando todos los cursos están valorizados.",
    ],
    [
      "Remuneración base docente",
      importeExcel(i.remuneracion_base),
      "Importe previo a los descuentos.",
    ],
    [
      "Descuentos docentes",
      importeExcel(i.descuentos_docentes),
      "Descuentos económicos aplicados.",
    ],
    [
      "Remuneraciones docentes",
      importeExcel(i.pago_docentes),
      "Obligaciones reconocidas de docentes.",
    ],
    [
      "Pago a asesores",
      importeExcel(i.pago_asesores),
      "Obligaciones reconocidas de asesorías.",
    ],
    [
      "Total reconocido",
      importeExcel(i.total_reconocido),
      "Docentes más asesores.",
    ],
    [
      "Desembolsado docentes",
      importeExcel(i.desembolsado_docentes),
      "Desembolsos registrados.",
    ],
    [
      "Desembolsado asesores",
      importeExcel(i.desembolsado_asesores),
      "Desembolsos registrados.",
    ],
    [
      "Total desembolsado",
      importeExcel(i.total_desembolsado),
      "Desembolsos de docentes y asesores.",
    ],
    [
      "Pendiente docentes",
      importeExcel(i.pendiente_docentes),
      "Obligaciones pendientes.",
    ],
    [
      "Pendiente asesores",
      importeExcel(i.pendiente_asesores),
      "Obligaciones pendientes.",
    ],
    [
      "Total pendiente",
      importeExcel(i.total_pendiente),
      "Pendientes de docentes y asesores.",
    ],
    [
      "Equipo extras",
      importeExcel(i.equipo_extras),
      "Monto asignado, no desembolsado.",
    ],
    [
      "Diseñadores externos",
      importeExcel(i.disenadores_externos),
      "Monto asignado, no desembolsado.",
    ],
    [
      "Total asignado a diseño",
      importeExcel(i.total_diseno),
      "Montos asignados a ambos equipos.",
    ],
    [
      "Gasto proyectado",
      importeExcel(i.gasto_proyectado),
      "Obligaciones reconocidas más montos de diseño.",
    ],
    [
      "Saldo presupuestario",
      importeExcel(i.saldo_presupuestario),
      "Presupuesto menos gasto proyectado.",
    ],
    [
      "Saldo a favor académico",
      importeExcel(i.saldo_a_favor),
      "Costo valorizado menos remuneraciones docentes.",
    ],
    [
      "Saldo final académico",
      importeExcel(i.saldo_final_academico),
      "Costo valorizado menos gasto proyectado.",
    ],
  ]);

  configurarHoja(consolidado, [2]);

  for (const fila of [9, 12, 15, 18, 19, 20]) {
    aplicarTotal(consolidado, fila);
  }

  const compromiso = consolidado.addRow([
    "Compromiso presupuestario",
    porcentajeExcel(i.porcentaje_comprometido),
    "Gasto proyectado dividido entre presupuesto.",
  ]);

  compromiso.getCell(2).numFmt = FORMATO_PORCENTAJE;

  const desembolsado = consolidado.addRow([
    "Porcentaje desembolsado",
    porcentajeExcel(i.porcentaje_desembolsado),
    "Desembolsado dividido entre reconocido.",
  ]);

  desembolsado.getCell(2).numFmt = FORMATO_PORCENTAJE;

  consolidado.addRow([
    "Estado presupuestario",
    ESTADOS[i.estado_presupuestario],
  ]);

  consolidado.addRow([
    "Información financiera registrada",
    i.informacion_financiera_completa ? "Completa" : "Incompleta",
  ]);

  consolidado.addRow([]);

  consolidado.addRow(["Periodo consultado", obtenerPeriodo(reporte)]);

  consolidado.addRow(["Fecha de consulta", reporte.generado_en]);

  consolidado
    .addRow(["Cantidad de semestres", i.cantidad_semestres])
    .getCell(2).numFmt = "0";

  consolidado
    .addRow(["Cantidad de cursos", i.cantidad_cursos])
    .getCell(2).numFmt = "0";

  consolidado
    .addRow(["Cursos valorizados", i.cursos_valorizados])
    .getCell(2).numFmt = "0";

  consolidado
    .addRow(["Cursos sin valorizar", i.cursos_sin_valorizar])
    .getCell(2).numFmt = "0";

  consolidado.addRow([]);

  agregarNota(
    consolidado,
    "Las celdas monetarias vacías representan importes no disponibles. No equivalen a cero.",
  );

  agregarNota(
    consolidado,
    "Los desembolsos y pendientes corresponden únicamente a docentes y asesores.",
  );

  // ===========================================
  // HOJA 2: RESUMEN SEMESTRAL
  // ===========================================

  const semestral = libro.addWorksheet("Resumen semestral");

  semestral.columns = [
    { header: "Semestre", width: 16 },
    { header: "Cursos", width: 12 },
    { header: "Presupuesto", width: 22 },
    { header: "Docentes", width: 22 },
    { header: "Asesores", width: 22 },
    { header: "Equipo extras", width: 22 },
    { header: "Diseñadores externos", width: 24 },
    { header: "Gasto proyectado", width: 24 },
    { header: "Saldo presupuestario", width: 25 },
    { header: "Desembolsado docentes", width: 25 },
    { header: "Desembolsado asesores", width: 25 },
    { header: "Pendiente docentes", width: 24 },
    { header: "Pendiente asesores", width: 24 },
  ];

  for (const s of reporte.semestres) {
    semestral.addRow([
      s.semestre_codigo,

      s.cantidad_cursos,

      importeExcel(s.presupuesto_asignado),

      importeExcel(s.pago_docentes),

      importeExcel(s.pago_asesores),

      importeExcel(s.equipo_extras),

      importeExcel(s.disenadores_externos),

      importeExcel(s.gasto_proyectado),

      importeExcel(s.saldo_presupuestario_proyectado),

      importeExcel(s.desembolsado_docentes),

      importeExcel(s.desembolsado_asesores),

      importeExcel(s.pendiente_docentes),

      importeExcel(s.pendiente_asesores),
    ]);
  }

  configurarHoja(semestral, [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);

  semestral.autoFilter = {
    from: { row: 1, column: 1 },
    to: {
      row: semestral.rowCount,
      column: semestral.columnCount,
    },
  };

  const totalSemestral = semestral.addRow([
    "TOTAL",

    i.cantidad_cursos,

    importeExcel(i.presupuesto_asignado),

    importeExcel(i.pago_docentes),

    importeExcel(i.pago_asesores),

    importeExcel(i.equipo_extras),

    importeExcel(i.disenadores_externos),

    importeExcel(i.gasto_proyectado),

    importeExcel(i.saldo_presupuestario),

    importeExcel(i.desembolsado_docentes),

    importeExcel(i.desembolsado_asesores),

    importeExcel(i.pendiente_docentes),

    importeExcel(i.pendiente_asesores),
  ]);

  aplicarTotal(semestral, totalSemestral.number);

  semestral.addRow([]);

  agregarNota(
    semestral,
    "Los totales provienen del motor financiero de SIMRA y conservan los importes desconocidos.",
  );

  // ===========================================
  // HOJA 3: COSTOS POR CICLO
  // ===========================================

  const ciclos = libro.addWorksheet("Costos por ciclo");

  ciclos.columns = [
    { header: "Ciclo", width: 20 },
    { header: "Cantidad de cursos", width: 20 },
    { header: "Costo valorizado", width: 22 },
    { header: "Pago a docentes", width: 22 },
    { header: "Saldo a favor", width: 22 },
    { header: "Pago a asesores", width: 22 },
    { header: "Equipo extras", width: 22 },
    { header: "Diseñadores externos", width: 24 },
    { header: "Saldo final académico", width: 25 },
    { header: "Cursos valorizados", width: 20 },
    { header: "Cursos sin valorizar", width: 20 },
    { header: "Costo conocido", width: 22 },
  ];

  for (const c of reporte.ciclos) {
    ciclos.addRow([
      c.etiqueta_ciclo,

      c.cantidad_cursos,

      importeExcel(c.costo_materiales),

      importeExcel(c.pago_docentes),

      importeExcel(c.saldo_a_favor),

      importeExcel(c.pago_asesores),

      importeExcel(c.equipo_extras),

      importeExcel(c.disenadores_externos),

      importeExcel(c.saldo_final_proyectado),

      c.cursos_valorizados,

      c.cursos_sin_valorizar,

      importeExcel(c.costo_materiales_conocido),
    ]);
  }

  configurarHoja(ciclos, [3, 4, 5, 6, 7, 8, 9, 12]);

  ciclos.autoFilter = {
    from: { row: 1, column: 1 },
    to: {
      row: ciclos.rowCount,
      column: ciclos.columnCount,
    },
  };

  const totalCiclos = ciclos.addRow([
    "TOTAL GLOBAL",

    i.cantidad_cursos,

    importeExcel(i.costo_materiales),

    importeExcel(i.pago_docentes),

    importeExcel(i.saldo_a_favor),

    importeExcel(i.pago_asesores),

    importeExcel(i.equipo_extras),

    importeExcel(i.disenadores_externos),

    importeExcel(i.saldo_final_academico),

    i.cursos_valorizados,

    i.cursos_sin_valorizar,

    importeExcel(i.costo_materiales_conocido),
  ]);

  aplicarTotal(ciclos, totalCiclos.number);

  ciclos.addRow([]);

  agregarNota(
    ciclos,
    "La distribución de los montos de diseño por ciclo es proporcional y referencial.",
  );

  agregarNota(
    ciclos,
    "El total global incluye asesorías e importes no distribuidos. No necesariamente coincide con la suma de las filas por ciclo.",
  );

  // ===========================================
  // IMPORTES NO DISTRIBUIDOS
  // ===========================================

  ciclos.addRow([]);

  const tituloImportes = ciclos.addRow(["IMPORTES NO DISTRIBUIDOS POR CICLO"]);

  ciclos.mergeCells(tituloImportes.number, 1, tituloImportes.number, 12);

  aplicarEncabezado(ciclos, tituloImportes.number);

  const encabezadoImportes = ciclos.addRow([
    "Semestre",
    "Concepto",
    "Importe",
    "Escuela ID",
    "Motivo",
  ]);

  aplicarEncabezado(ciclos, encabezadoImportes.number);

  for (const registro of reporte.importes_no_distribuidos) {
    const semestre = reporte.catalogos.semestres.find(
      (s) => s.id === registro.semestre_id,
    );

    const fila = ciclos.addRow([
      semestre?.codigo ?? registro.semestre_id,

      CONCEPTOS[registro.concepto],

      importeExcel(registro.monto),

      registro.escuela_id ?? "—",

      MOTIVOS[registro.motivo],
    ]);

    fila.getCell(3).numFmt = FORMATO_MONEDA;

    fila.getCell(5).alignment = {
      wrapText: true,
      vertical: "middle",
    };

    fila.height = 45;
  }

  if (reporte.importes_no_distribuidos.length === 0) {
    agregarNota(ciclos, "No existen importes no distribuidos.");
  }

  agregarNota(
    ciclos,
    "Estos importes ya están considerados en los conceptos globales. No deben sumarse nuevamente.",
  );

  // ===========================================
  // OBSERVACIONES
  // ===========================================

  ciclos.addRow([]);

  const tituloObservaciones = ciclos.addRow(["OBSERVACIONES DEL REPORTE"]);

  ciclos.mergeCells(
    tituloObservaciones.number,
    1,
    tituloObservaciones.number,
    12,
  );

  aplicarEncabezado(ciclos, tituloObservaciones.number);

  for (const advertencia of reporte.advertencias) {
    const semestre = reporte.catalogos.semestres.find(
      (s) => s.id === advertencia.semestre_id,
    );

    const mensaje = [
      semestre?.codigo,
      advertencia.mensaje,
      advertencia.cantidad !== undefined
        ? `Cantidad: ${advertencia.cantidad}.`
        : "",
    ]
      .filter(Boolean)
      .join(" — ");

    agregarNota(ciclos, mensaje);
  }

  if (reporte.advertencias.length === 0) {
    agregarNota(ciclos, "No existen observaciones.");
  }

  // ===========================================
  // GENERAR Y DESCARGAR ARCHIVO
  // ===========================================

  const buffer = await libro.xlsx.writeBuffer();

  const archivo = new Blob([new Uint8Array(buffer)], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });

  const periodo = obtenerPeriodo(reporte);

  const fecha = new Date().toISOString().slice(0, 10);

  const nombre = `SIMRA_Consolidado_${periodo}_${fecha}.xlsx`;

  const url = URL.createObjectURL(archivo);

  const enlace = document.createElement("a");

  enlace.href = url;

  enlace.download = nombre;

  document.body.appendChild(enlace);

  enlace.click();

  enlace.remove();

  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
