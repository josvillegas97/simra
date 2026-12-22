// =====================================================
// SIMRA - MONITOREO MATRICIAL
// ETAPA 31.4.11.8
// EXPORTACION A EXCEL
// =====================================================

import type { Worksheet } from "exceljs";
import { enlaceSeguroMonitoreo } from "./monitoreo-enlaces.ts";

import type {
  ResultadoConsultaMatricial,
  ConfiguracionVisualMatricial,
  CatalogosRenderizadoMatricial,
  EstructuraVisualMatricial,
  SolicitudMonitoreoMatricial,
} from "../types/monitoreo-matricial.ts";

import { consultarMonitoreoMatricial } from "./monitoreo-api.ts";

import {
  construirEstructuraVisualMatricial,
  obtenerSesionesVisiblesMatricial,
  obtenerBloquesSesionMatricial,
} from "./monitoreo-matricial.ts";

import { renderizarMatrizMonitoreo } from "./monitoreo-matricial-render.ts";
import { COLUMNAS_DETALLADAS_SESION_MATRICIALES, COLUMNAS_GENERALES_MATRICIALES } from "./monitoreo-matricial-columnas.ts";

// =====================================================
// 1. CONTRATOS Y LIMITES
// =====================================================

interface ColumnaExportacionMatricial {
  id: string;
  ancho: number;
}

export interface ResultadoExcelMatricial {
  archivo: Blob;
  totalCursos: number;
}

const LIMITE_CELDAS_EXPORTACION = 250_000;

const LIMITE_FILAS_EXCEL = 1_048_576;

const LIMITE_COLUMNAS_EXCEL = 16_384;

// =====================================================
// 2. CONSULTAR TODOS LOS CURSOS FILTRADOS
// =====================================================

async function consultarExportacionMatricial(
  filtros: SolicitudMonitoreoMatricial,
  signal: AbortSignal,
): Promise<ResultadoConsultaMatricial> {
  signal.throwIfAborted();

  const primera = await consultarMonitoreoMatricial(
    {
      ...filtros,
      pagina: 1,
    },
    signal,
  );

  const totalCursos = primera.total_cursos_filtrados;

  const totalPaginas = primera.total_paginas;

  if (totalCursos === 0) {
    throw new Error("No existen cursos para exportar.");
  }

  if (
    !Number.isSafeInteger(totalCursos) ||
    totalCursos < 1 ||
    !Number.isSafeInteger(totalPaginas) ||
    totalPaginas < 1
  ) {
    throw new Error("La información de paginación no es válida.");
  }

  if (totalCursos > LIMITE_CELDAS_EXPORTACION) {
    throw new Error(
      "La exportación supera el límite permitido. Reduzca los filtros.",
    );
  }

  const cursos: ResultadoConsultaMatricial["cursos"] = [];

  const filas: ResultadoConsultaMatricial["filas"] = [];

  const identificadores = new Set<string>();

  function incorporarPagina(
    resultado: ResultadoConsultaMatricial,
    pagina: number,
  ): void {
    if (
      resultado.pagina !== pagina ||
      resultado.total_paginas !== totalPaginas ||
      resultado.total_cursos_filtrados !== totalCursos ||
      resultado.tamano_pagina !== primera.tamano_pagina
    ) {
      throw new Error(
        "Los resultados cambiaron durante la exportación. Intente nuevamente.",
      );
    }

    const cursosPagina = new Set<string>();

    for (const curso of resultado.cursos) {
      if (identificadores.has(curso.id)) {
        throw new Error(
          "Se detectaron cursos duplicados durante la exportación.",
        );
      }

      identificadores.add(curso.id);

      cursosPagina.add(curso.id);

      cursos.push(curso);
    }

    const filasPagina = new Set<string>();

    for (const fila of resultado.filas) {
      if (
        !cursosPagina.has(fila.curso_semestre_id) ||
        filasPagina.has(fila.curso_semestre_id)
      ) {
        throw new Error("Se detectó información matricial inconsistente.");
      }

      filasPagina.add(fila.curso_semestre_id);

      filas.push(fila);
    }
  }

  incorporarPagina(primera, 1);

  for (let pagina = 2; pagina <= totalPaginas; pagina++) {
    signal.throwIfAborted();

    const resultado = await consultarMonitoreoMatricial(
      {
        ...filtros,
        pagina,
      },
      signal,
    );

    incorporarPagina(resultado, pagina);
  }

  signal.throwIfAborted();

  if (cursos.length !== totalCursos) {
    throw new Error(
      "No fue posible recuperar todos los cursos de la exportación.",
    );
  }

  const cursosConMonitoreo = filas.filter(
    (fila) => fila.monitoreo !== null,
  ).length;

  return {
    ...primera,

    cursos,

    filas,

    pagina: 1,

    tamano_pagina: cursos.length,

    total_paginas: 1,

    total_cursos: cursos.length,

    total_cursos_filtrados: cursos.length,

    cursos_con_monitoreo: cursosConMonitoreo,

    cursos_sin_monitoreo: cursos.length - cursosConMonitoreo,
  };
}

// =====================================================
// 3. VALIDAR DIMENSIONES DE EXPORTACION
// =====================================================

function validarDimensiones(
  estructura: EstructuraVisualMatricial,
  configuracion: ConfiguracionVisualMatricial,
): void {
  const sesiones = obtenerSesionesVisiblesMatricial(estructura, configuracion);

  const compacto = configuracion.modo === "compacto";

  const columnas =
    (configuracion.mostrar_datos_generales ? COLUMNAS_GENERALES_MATRICIALES.length : 1) +
    sesiones.length *
      (compacto ? 1 : COLUMNAS_DETALLADAS_SESION_MATRICIALES.length) +
    (configuracion.mostrar_lms ? 5 : 0);

  let totalFilas = 0;

  for (const fila of estructura.filas) {
    let cantidadFilas = 1;

    if (!compacto) {
      for (const sesion of sesiones) {
        const bloques = obtenerBloquesSesionMatricial(
          fila,
          sesion.numero,
          configuracion.unidades_visibles,
        );

        const cantidad = bloques.reduce(
          (total, bloque) =>
            total +
            (bloque.sesion.tipo_sesion === "evaluacion"
              ? 1
              : Math.max(1, bloque.recursos.length)),
          0,
        );

        cantidadFilas = Math.max(cantidadFilas, cantidad);
      }
    }

    totalFilas += cantidadFilas;
  }

  if (
    totalFilas + 3 > LIMITE_FILAS_EXCEL ||
    columnas + 1 > LIMITE_COLUMNAS_EXCEL ||
    (totalFilas + 2) * columnas > LIMITE_CELDAS_EXPORTACION
  ) {
    throw new Error(
      "La matriz es demasiado extensa para una exportación segura. " +
        "Reduzca los filtros o las sesiones seleccionadas.",
    );
  }
}

// =====================================================
// 4. CONSTRUIR MATRIZ INDEPENDIENTE
// =====================================================

function construirTablaExportacion(
  estructura: EstructuraVisualMatricial,
  configuracion: ConfiguracionVisualMatricial,
  catalogos: CatalogosRenderizadoMatricial,
): HTMLTableElement {
  const raiz = document.createElement("div");

  const tabla = document.createElement("table");

  tabla.id = "tabla-monitoreo-matricial";

  const columnas = document.createElement("colgroup");

  columnas.id = "matriz-columnas";

  const encabezados = document.createElement("thead");

  encabezados.id = "matriz-encabezados";

  const cuerpo = document.createElement("tbody");

  cuerpo.id = "matriz-cuerpo";

  const estadoVacio = document.createElement("div");

  estadoVacio.id = "matriz-estado-vacio";

  tabla.append(columnas, encabezados, cuerpo);

  raiz.append(tabla, estadoVacio);

  renderizarMatrizMonitoreo(raiz, estructura, configuracion, catalogos);

  return tabla;
}

// =====================================================
// 5. OBTENER COLUMNAS VISIBLES
// =====================================================

function obtenerColumnasExportacion(
  tabla: HTMLTableElement,
): ColumnaExportacionMatricial[] {
  return Array.from(tabla.querySelectorAll<HTMLTableColElement>("col")).map(
    (columna) => ({
      id: columna.dataset.columnaId ?? "",

      ancho: Number.parseFloat(columna.style.width) || 120,
    }),
  );
}

// =====================================================
// 6. EXTRAER TEXTO DE CONTROLES MATRICIALES
// =====================================================

function obtenerTextoNodo(nodo: Node): string {
  if (nodo instanceof HTMLSelectElement) {
    return nodo.selectedOptions[0]?.textContent ?? "";
  }

  if (nodo instanceof HTMLTextAreaElement) {
    return nodo.value;
  }

  if (nodo instanceof HTMLInputElement) {
    return nodo.value;
  }

  if (nodo instanceof HTMLButtonElement) {
    return "";
  }

  if (
    nodo instanceof HTMLElement &&
    (nodo.hidden || nodo.dataset.matrizNoExportar === "true" || nodo.classList.contains("matriz-redimensionador"))
  ) {
    return "";
  }

  if (nodo.nodeType === Node.TEXT_NODE) {
    return nodo.textContent ?? "";
  }

  return Array.from(nodo.childNodes)
    .map(obtenerTextoNodo)
    .filter((texto) => texto.trim() !== "")
    .join("\n");
}

// =====================================================
// 7. COLORES DE ESTADOS
// =====================================================

function obtenerColorEstado(celda: HTMLTableCellElement): string | undefined {
  const color = celda.style.borderLeftColor;

  let canales: number[];

  if (/^#[0-9a-f]{6}$/i.test(color)) {
    canales = [
      Number.parseInt(color.slice(1, 3), 16),
      Number.parseInt(color.slice(3, 5), 16),
      Number.parseInt(color.slice(5, 7), 16),
    ];
  } else {
    const rgb = color.match(/^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/);

    if (!rgb) {
      return undefined;
    }

    canales = rgb.slice(1).map(Number);
  }

  return canales
    .map((canal) =>
      Math.round(canal * 0.15 + 255 * 0.85)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")
    .toUpperCase();
}

// =====================================================
// 8. OBTENER COLOR DE FONDO
// =====================================================

function obtenerColorFondo(
  celda: HTMLTableCellElement,
  encabezado: boolean,
): string {
  if (celda.classList.contains("matriz-grupo-general")) {
    return "DBEAFE";
  }

  if (celda.classList.contains("matriz-grupo-sesion")) {
    return "DCFCE7";
  }

  if (celda.classList.contains("matriz-grupo-lms")) {
    return "FEF3C7";
  }

  if (encabezado) {
    return "F1F5F9";
  }

  if (celda.classList.contains("matriz-evaluacion")) {
    return "EDE9FE";
  }

  if (celda.classList.contains("matriz-sin-recursos")) {
    return "FFFBEB";
  }

  if (celda.classList.contains("matriz-sin-monitoreo")) {
    return "FFF7ED";
  }

  if (
    celda.classList.contains("matriz-no-aplica") ||
    celda.classList.contains("matriz-inactivo")
  ) {
    return "F1F5F9";
  }

  const tarjetas = celda.querySelectorAll<HTMLElement>(
    ".matriz-avance-compacto",
  );

  if (tarjetas.length === 1) {
    const colores: Record<string, string> = {
      completo: "DCFCE7",
      parcial: "FEF3C7",
      pendiente: "FEE2E2",
      evaluacion: "EDE9FE",
      "sin-recursos": "FFFBEB",
      "sin-avance": "F1F5F9",
    };

    return colores[tarjetas[0].dataset.avance ?? ""] ?? "FFFFFF";
  }

  const colorEstado = obtenerColorEstado(celda);

  if (colorEstado) {
    return colorEstado;
  }

  if (
    celda.classList.contains("matriz-columna-curso") ||
    celda.classList.contains("matriz-columna-emp")
  ) {
    return "F8FAFC";
  }

  return "FFFFFF";
}

// =====================================================
// 9. COPIAR CELDAS Y AGRUPACIONES A EXCEL
// =====================================================

function copiarSeccionExcel(
  hoja: Worksheet,
  seccion: HTMLTableSectionElement,
  filaInicial: number,
  columnas: ColumnaExportacionMatricial[],
  encabezado: boolean,
): void {
  const filas = Array.from(seccion.rows);

  const ocupadas = filas.map(() => new Set<number>());

  const alturas: number[] = filas.map(() => (encabezado ? 24 : 20));

  for (let indiceFila = 0; indiceFila < filas.length; indiceFila++) {
    const filaHTML = filas[indiceFila];

    let indiceColumna = 0;

    for (const celdaHTML of Array.from(filaHTML.cells)) {
      if (celdaHTML.hidden) {
        continue;
      }

      while (ocupadas[indiceFila].has(indiceColumna)) {
        indiceColumna++;
      }

      const filasCombinadas = celdaHTML.rowSpan;

      const columnasCombinadas = celdaHTML.colSpan;

      if (
        filasCombinadas < 1 ||
        columnasCombinadas < 1 ||
        indiceFila + filasCombinadas > filas.length ||
        indiceColumna + columnasCombinadas > columnas.length
      ) {
        throw new Error("No fue posible conservar la estructura de la matriz.");
      }

      // Registrar posiciones ocupadas.

      for (let f = indiceFila; f < indiceFila + filasCombinadas; f++) {
        for (
          let c = indiceColumna;
          c < indiceColumna + columnasCombinadas;
          c++
        ) {
          if (ocupadas[f].has(c)) {
            throw new Error(
              "Se detectaron agrupaciones de celdas incompatibles.",
            );
          }

          ocupadas[f].add(c);
        }
      }

      // La columna A permanece como margen.

      const filaExcel = filaInicial + indiceFila;

      const columnaExcel = indiceColumna + 2;

      if (filasCombinadas > 1 || columnasCombinadas > 1) {
        hoja.mergeCells(
          filaExcel,
          columnaExcel,
          filaExcel + filasCombinadas - 1,
          columnaExcel + columnasCombinadas - 1,
        );
      }

      const celda = hoja.getCell(filaExcel, columnaExcel);

      const texto = obtenerTextoNodo(celdaHTML);

      if (
        texto.length > 32_767 ||
        /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(texto)
      ) {
        throw new Error(
          "Una celda contiene información incompatible con Excel.",
        );
      }

      // Conservar los hipervínculos de carpeta y recursos sin utilizar fórmulas.
      const enlaceExportable =
        !encabezado
          ? enlaceSeguroMonitoreo(
              celdaHTML
                .querySelector<HTMLAnchorElement>("a.matriz-enlace-externo[href]")
                ?.getAttribute("href"),
            )
          : null;

      celda.value = enlaceExportable
        ? { text: texto, hyperlink: enlaceExportable }
        : texto;

      // Apariencia.

      celda.font = {
        name: "Calibri",

        size: 11,

        bold:
          encabezado ||
          celdaHTML.classList.contains("matriz-columna-curso") ||
          celdaHTML.classList.contains("matriz-evaluacion") ||
          Boolean(obtenerColorEstado(celdaHTML)),

        ...(enlaceExportable ? { underline: true } : {}),
        color: {
          argb: enlaceExportable ? "FF0563C1" : "FF1E293B",
        },
      };

      celda.fill = {
        type: "pattern",

        pattern: "solid",

        fgColor: {
          argb: `FF${obtenerColorFondo(celdaHTML, encabezado)}`,
        },
      };

      celda.alignment = {
        vertical: "middle",

        horizontal:
          encabezado ||
          celdaHTML.classList.contains("matriz-celda-centro") ||
          celdaHTML.classList.contains("matriz-evaluacion")
            ? "center"
            : "left",

        wrapText: true,
      };

      celda.border = {
        top: {
          style: "thin",
          color: { argb: "FFCBD5E1" },
        },

        bottom: {
          style: "thin",
          color: { argb: "FFCBD5E1" },
        },

        left: {
          style: "thin",
          color: { argb: "FFCBD5E1" },
        },

        right: {
          style: celdaHTML.classList.contains("matriz-fin-grupo")
            ? "medium"
            : "thin",

          color: { argb: "FFCBD5E1" },
        },
      };

      // Estimar altura para textos extensos.

      const ancho = columnas
        .slice(indiceColumna, indiceColumna + columnasCombinadas)
        .reduce((total, columna) => total + columna.ancho, 0);

      const caracteresPorLinea = Math.max(8, Math.floor((ancho - 12) / 7));

      const lineas = texto
        .split("\n")
        .reduce(
          (total, linea) =>
            total + Math.max(1, Math.ceil(linea.length / caracteresPorLinea)),
          0,
        );

      const alturaNecesaria = Math.min(
        400,
        Math.ceil((lineas * 14 + 8) / filasCombinadas),
      );

      for (let f = indiceFila; f < indiceFila + filasCombinadas; f++) {
        alturas[f] = Math.max(alturas[f], alturaNecesaria);
      }

      indiceColumna += columnasCombinadas;
    }

    if (ocupadas[indiceFila].size !== columnas.length) {
      throw new Error(
        "La cantidad de columnas de exportación no coincide con la matriz.",
      );
    }
  }

  alturas.forEach((altura, indice) => {
    hoja.getRow(filaInicial + indice).height = altura;
  });
}

// =====================================================
// 10. GENERAR ARCHIVO EXCEL
// =====================================================

export async function generarExcelMonitoreoMatricial(
  filtros: SolicitudMonitoreoMatricial,
  configuracion: ConfiguracionVisualMatricial,
  catalogos: CatalogosRenderizadoMatricial,
  signal: AbortSignal,
): Promise<ResultadoExcelMatricial> {
  const resultado = await consultarExportacionMatricial(filtros, signal);

  const estructura = construirEstructuraVisualMatricial(
    resultado,
    configuracion.mostrar_inactivos,
  );

  validarDimensiones(estructura, configuracion);

  signal.throwIfAborted();

  const tabla = construirTablaExportacion(estructura, configuracion, catalogos);

  const columnas = obtenerColumnasExportacion(tabla);

  const encabezados = tabla.tHead;

  const cuerpo = tabla.tBodies[0];

  const indiceCurso = columnas.findIndex(
    (columna) => columna.id === "general:curso",
  );

  if (
    !encabezados ||
    encabezados.rows.length !== 2 ||
    !cuerpo ||
    cuerpo.rows.length === 0 ||
    indiceCurso < 0
  ) {
    throw new Error("No fue posible construir la matriz de exportación.");
  }

  // Cargar ExcelJS únicamente cuando se necesita exportar.

  const { default: ExcelJS } = await import("exceljs");

  signal.throwIfAborted();

  const libro = new ExcelJS.Workbook();

  libro.creator = "SIMRA";

  libro.created = new Date();

  const hoja = libro.addWorksheet("Monitoreo", {
    views: [
      {
        state: "frozen",

        xSplit: indiceCurso + 2,

        ySplit: 3,

        showGridLines: false,
      },
    ],
  });

  // Margen inicial, siguiendo la matriz de referencia.

  hoja.getColumn(1).width = 2;

  hoja.getRow(1).height = 14;

  // Convertir aproximadamente píxeles a ancho de Excel.

  columnas.forEach((columna, indice) => {
    hoja.getColumn(indice + 2).width = Math.max(8, (columna.ancho - 5) / 7);
  });

  // Encabezados agrupados: filas 2 y 3.

  copiarSeccionExcel(hoja, encabezados, 2, columnas, true);

  // Información académica: desde la fila 4.

  copiarSeccionExcel(hoja, cuerpo, 4, columnas, false);

  signal.throwIfAborted();

  const buffer = await libro.xlsx.writeBuffer();

  signal.throwIfAborted();

  const archivo = new Blob([new Uint8Array(buffer)], {
    type:
      "application/vnd.openxmlformats-officedocument" + ".spreadsheetml.sheet",
  });

  return {
    archivo,

    totalCursos: resultado.cursos.length,
  };
}

// =====================================================
// 11. DESCARGAR ARCHIVO GENERADO
// =====================================================

export function descargarExcelMonitoreoMatricial(
  archivo: Blob,
  nombre: string,
): void {
  const url = URL.createObjectURL(archivo);

  const enlace = document.createElement("a");

  enlace.href = url;

  enlace.download = nombre;

  document.body.append(enlace);

  enlace.click();

  enlace.remove();

  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 30_000);
}
