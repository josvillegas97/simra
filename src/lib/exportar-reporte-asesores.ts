import type {
  ReporteAsesores,
  DetalleReporteAsesor,
} from "../types/reporte-asesores";

import type { Worksheet } from "exceljs";

import { solesACentimos } from "../utils/moneda";

import {
  ETIQUETAS_TIPO_ASESOR,
  ETIQUETAS_MODALIDAD_ASESORIA,
} from "../types/asesor";

// =============================================
// CONFIGURACION
// =============================================

const FORMATO_MONEDA = '"S/ "#,##0.00';

const COLOR_ENCABEZADO = "FF1E40AF";

const COLOR_TOTAL = "FFDBEAFE";

const ESTADOS_PAGO: Record<string, string> = {
  sin_desembolso: "Sin desembolso",
  parcial: "Pago parcial",
  pagado: "Pagado",
  sin_importe: "Sin importe",
};

// =============================================
// CONVERTIR IMPORTES PARA EXCEL
// =============================================

function importeExcel(valor: string): number {
  const centimos = solesACentimos(valor);

  // Excel admite hasta 15 digitos significativos.

  if (centimos > 999999999999999n || centimos < -999999999999999n) {
    throw new Error("El importe supera la precisión monetaria de Excel.");
  }

  return Number(centimos) / 100;
}

// =============================================
// CONFIGURAR ESTILOS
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
    to: { row: hoja.rowCount, column: hoja.columnCount },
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
// VALIDAR CONSISTENCIA DE LA EXPORTACION
// =============================================

function validarDetalles(
  reporte: ReporteAsesores,
  detalles: readonly DetalleReporteAsesor[],
): void {
  const servicios = new Map(
    reporte.servicios.map((servicio) => [servicio.id, servicio]),
  );

  const serviciosVerificados = new Set<string>();

  const desembolsosVerificados = new Set<string>();

  const asesoresVerificados = new Set<string>();

  let totalDesembolsado = 0n;

  for (const detalle of detalles) {
    const asesorId = detalle.asesor.asesor_id;

    if (asesoresVerificados.has(asesorId)) {
      throw new Error("ASESOR_EXPORTACION_DUPLICADO");
    }

    asesoresVerificados.add(asesorId);

    const desembolsosPorServicio = new Map<string, bigint>();

    const serviciosDetalle = new Set(
      detalle.servicios.map((servicio) => servicio.id),
    );

    for (const servicio of detalle.servicios) {
      const original = servicios.get(servicio.id);

      if (
        !original ||
        serviciosVerificados.has(servicio.id) ||
        original.updated_at !== servicio.updated_at ||
        original.asesor_id !== asesorId ||
        original.monto_total !== servicio.monto_total ||
        original.monto_desembolsado !== servicio.monto_desembolsado
      ) {
        throw new Error(
          "La información cambió. Actualice el reporte antes de exportar.",
        );
      }

      serviciosVerificados.add(servicio.id);
    }

    for (const desembolso of detalle.desembolsos) {
      if (
        desembolsosVerificados.has(desembolso.id) ||
        !serviciosDetalle.has(desembolso.pago_asesor_id) ||
        desembolso.asesor_id !== asesorId
      ) {
        throw new Error("DESEMBOLSO_EXPORTACION_INCONSISTENTE");
      }

      desembolsosVerificados.add(desembolso.id);

      const monto = solesACentimos(desembolso.monto);

      if (monto <= 0n) {
        throw new Error("DESEMBOLSO_EXPORTACION_INVALIDO");
      }

      const anterior =
        desembolsosPorServicio.get(desembolso.pago_asesor_id) ?? 0n;

      desembolsosPorServicio.set(desembolso.pago_asesor_id, anterior + monto);

      totalDesembolsado += monto;
    }

    for (const servicio of detalle.servicios) {
      const desembolsado = desembolsosPorServicio.get(servicio.id) ?? 0n;

      if (desembolsado !== solesACentimos(servicio.monto_desembolsado)) {
        throw new Error("HISTORIAL_EXPORTACION_INCONSISTENTE");
      }
    }
  }

  if (
    serviciosVerificados.size !== servicios.size ||
    asesoresVerificados.size !== reporte.consolidado_asesores.length ||
    totalDesembolsado !== solesACentimos(reporte.indicadores.monto_desembolsado)
  ) {
    throw new Error("Los detalles no coinciden con el reporte consultado.");
  }
}

// =============================================
// GENERAR ARCHIVO EXCEL
// =============================================

export async function exportarReporteAsesores(
  reporte: ReporteAsesores,
  detalles: readonly DetalleReporteAsesor[],
): Promise<void> {
  validarDetalles(reporte, detalles);

  // Cargar ExcelJS solamente cuando se exporta.

  const { default: ExcelJS } = await import("exceljs");

  const libro = new ExcelJS.Workbook();

  libro.creator = "SIMRA";

  libro.created = new Date();

  libro.title = "Reporte de pago a asesores";

  // ===========================================
  // HOJA 1: RESUMEN
  // ===========================================

  const resumen = libro.addWorksheet("Resumen");

  resumen.columns = [
    { header: "Asesor", width: 38 },
    { header: "Tipo de asesor", width: 23 },
    { header: "Servicios", width: 14 },
    { header: "Cursos", width: 12 },
    { header: "Sesiones", width: 12 },
    { header: "Reconocido", width: 20 },
    { header: "Desembolsado", width: 20 },
    { header: "Pendiente", width: 20 },
  ];

  for (const asesor of reporte.consolidado_asesores) {
    resumen.addRow([
      asesor.asesor_nombre,
      ETIQUETAS_TIPO_ASESOR[asesor.tipo_asesor],
      asesor.total_servicios,
      asesor.cantidad_cursos,
      asesor.cantidad_sesiones,
      importeExcel(asesor.monto_total),
      importeExcel(asesor.monto_desembolsado),
      importeExcel(asesor.saldo_pendiente),
    ]);
  }

  configurarHoja(resumen, [6, 7, 8]);

  const indicadores = reporte.indicadores;

  const totalResumen = resumen.addRow([
    "TOTAL",
    "",
    indicadores.total_servicios,
    indicadores.cantidad_cursos,
    indicadores.cantidad_sesiones,
    importeExcel(indicadores.monto_total),
    importeExcel(indicadores.monto_desembolsado),
    importeExcel(indicadores.saldo_pendiente),
  ]);

  aplicarEstiloTotal(resumen, totalResumen.number);

  resumen.addRow([]);

  const filaAvance = resumen.addRow([
    "Avance de pagos",
    reporte.porcentaje_desembolsado === null
      ? null
      : reporte.porcentaje_desembolsado / 100,
  ]);

  filaAvance.getCell(2).numFmt = "0.00%";

  resumen.addRow(["Fecha de consulta", reporte.generado_en]);

  // ===========================================
  // HOJA 2: SERVICIOS
  // ===========================================

  const servicios = libro.addWorksheet("Servicios");

  servicios.columns = [
    { header: "Asesor", width: 38 },
    { header: "Semestre", width: 15 },
    { header: "Facultad", width: 30 },
    { header: "Escuela profesional", width: 32 },
    { header: "Modalidad", width: 15 },
    { header: "Cantidad", width: 12 },
    { header: "Tarifa unitaria", width: 18 },
    { header: "Reconocido", width: 18 },
    { header: "Desembolsado", width: 18 },
    { header: "Pendiente", width: 18 },
    { header: "Estado administrativo", width: 25 },
    { header: "Estado de pago", width: 20 },
    { header: "Descripción", width: 40 },
    { header: "Observación", width: 40 },
    { header: "ID servicio", width: 40 },
  ];

  for (const servicio of reporte.servicios) {
    servicios.addRow([
      servicio.asesor_nombre,
      servicio.semestre_codigo,
      servicio.facultad_nombre,
      servicio.escuela_nombre,
      ETIQUETAS_MODALIDAD_ASESORIA[servicio.modalidad],
      servicio.cantidad,
      importeExcel(servicio.monto_unitario),
      importeExcel(servicio.monto_total),
      importeExcel(servicio.monto_desembolsado),
      importeExcel(servicio.saldo_pendiente),
      servicio.estado_administrativo,
      ESTADOS_PAGO[servicio.estado_pago],
      servicio.descripcion ?? "",
      servicio.observacion ?? "",
      servicio.id,
    ]);
  }

  configurarHoja(servicios, [7, 8, 9, 10]);

  const totalServicios = servicios.addRow([
    "TOTAL",
    "",
    "",
    "",
    "",
    "",
    "",
    importeExcel(indicadores.monto_total),
    importeExcel(indicadores.monto_desembolsado),
    importeExcel(indicadores.saldo_pendiente),
  ]);

  aplicarEstiloTotal(servicios, totalServicios.number);

  // ===========================================
  // HOJA 3: DESEMBOLSOS
  // ===========================================

  const desembolsos = libro.addWorksheet("Desembolsos");

  desembolsos.columns = [
    { header: "Fecha", width: 15 },
    { header: "Asesor", width: 38 },
    { header: "Semestre", width: 15 },
    { header: "Facultad", width: 30 },
    { header: "Escuela profesional", width: 32 },
    { header: "Tipo de desembolso", width: 23 },
    { header: "Referencia", width: 25 },
    { header: "Importe distribuido", width: 22 },
    { header: "Observación", width: 40 },
    { header: "ID servicio", width: 40 },
    { header: "ID grupo", width: 40 },
    { header: "ID desembolso", width: 40 },
  ];

  const pagos = detalles
    .flatMap((detalle) => detalle.desembolsos)
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || a.id.localeCompare(b.id));

  for (const pago of pagos) {
    desembolsos.addRow([
      pago.fecha,
      pago.asesor_nombre,
      pago.semestre_codigo,
      pago.facultad_nombre,
      pago.escuela_nombre,
      pago.grupo_id ? "Agrupado" : "Individual",
      pago.referencia ?? "",
      importeExcel(pago.monto),
      pago.observacion ?? "",
      pago.pago_asesor_id,
      pago.grupo_id ?? "",
      pago.id,
    ]);
  }

  configurarHoja(desembolsos, [8]);

  const totalDesembolsos = desembolsos.addRow([
    "TOTAL",
    "",
    "",
    "",
    "",
    "",
    "",
    importeExcel(indicadores.monto_desembolsado),
  ]);

  aplicarEstiloTotal(desembolsos, totalDesembolsos.number);

  desembolsos.addRow([]);

  desembolsos.addRow([
    "Los pagos agrupados muestran únicamente el importe distribuido por servicio.",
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

  const nombre = `SIMRA_Pago_Asesores_${periodo}_${fecha}.xlsx`;

  const url = URL.createObjectURL(archivo);

  const enlace = document.createElement("a");

  enlace.href = url;

  enlace.download = nombre;

  document.body.appendChild(enlace);

  enlace.click();

  enlace.remove();

  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
