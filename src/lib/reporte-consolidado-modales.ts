import type { ReporteConsolidado } from "../types/reporte-consolidado";

import { formatearMoneda, solesACentimos } from "../utils/moneda";

// =============================================
// TIPOS DE MODALES
// =============================================

export type ModalConsolidado =
  | "docentes"
  | "asesores"
  | "equipo_extras"
  | "disenadores_externos"
  | "semestres"
  | "ciclos"
  | "observaciones";

const TITULOS: Record<ModalConsolidado, string> = {
  docentes: "Remuneraciones docentes",

  asesores: "Pago a asesores",

  equipo_extras: "Equipo extras",

  disenadores_externos: "Diseñadores externos",

  semestres: "Resumen financiero semestral",

  ciclos: "Costos por ciclo",

  observaciones: "Observaciones del reporte",
};

const CONCEPTOS_NO_DISTRIBUIDOS = {
  asesores: "Asesorías",

  equipo_extras: "Equipo extras",

  disenadores_externos: "Diseñadores externos",
};

const MOTIVOS_NO_DISTRIBUIDOS = {
  asesoria_sin_ciclo: "Asesoría sin relación directa con un ciclo",

  semestre_sin_cursos: "Semestre sin cursos registrados",

  escuela_sin_cursos: "Escuela sin cursos registrados",
};

// =============================================
// UTILIDADES DOM
// =============================================

function elemento<T extends HTMLElement>(id: string): T {
  const resultado = document.getElementById(id);

  if (!resultado) {
    throw new Error(`ELEMENTO_NO_ENCONTRADO: ${id}`);
  }

  return resultado as T;
}

function moneda(importe: string | null): string {
  return importe === null ? "—" : formatearMoneda(importe);
}

function obtenerPeriodo(reporte: ReporteConsolidado): string {
  if (reporte.filtros.semestre_id) {
    return reporte.semestres[0]?.semestre_codigo ?? "Semestre seleccionado";
  }

  if (reporte.filtros.anio !== undefined) {
    return `Año ${reporte.filtros.anio}`;
  }

  return "Todos los periodos";
}

// =============================================
// CREAR ELEMENTOS
// =============================================

function crearTexto(contenido: string, clases: string): HTMLParagraphElement {
  const texto = document.createElement("p");

  texto.textContent = contenido;

  texto.className = clases;

  return texto;
}

function agregarNota(contenedor: HTMLElement, mensaje: string): void {
  contenedor.appendChild(
    crearTexto(mensaje, "rounded-lg bg-slate-50 p-3 text-xs text-slate-600"),
  );
}

function agregarTitulo(contenedor: HTMLElement, titulo: string): void {
  const encabezado = document.createElement("h3");

  encabezado.className = "text-sm font-semibold text-slate-700";

  encabezado.textContent = titulo;

  contenedor.appendChild(encabezado);
}

// =============================================
// TARJETAS ECONOMICAS
// =============================================

interface TarjetaDetalle {
  etiqueta: string;

  importe: string | null;
}

function agregarTarjetas(
  contenedor: HTMLElement,
  tarjetas: TarjetaDetalle[],
): void {
  const grilla = document.createElement("div");

  grilla.className = "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3";

  for (const tarjeta of tarjetas) {
    const bloque = document.createElement("div");

    bloque.className = "rounded-lg border border-slate-200 p-3";

    const negativo =
      tarjeta.importe !== null && solesACentimos(tarjeta.importe) < 0n;

    bloque.append(
      crearTexto(tarjeta.etiqueta, "text-xs text-slate-500"),

      crearTexto(
        moneda(tarjeta.importe),

        "mt-1 text-lg font-semibold " +
          (negativo ? "text-red-700" : "text-slate-800"),
      ),
    );

    grilla.appendChild(bloque);
  }

  contenedor.appendChild(grilla);
}

// =============================================
// TABLAS REUTILIZABLES
// =============================================

function agregarTabla(
  contenedor: HTMLElement,

  encabezados: string[],

  filas: string[][],

  columnasNumericas: number[] = [],

  total?: string[],
): void {
  const envoltura = document.createElement("div");

  envoltura.className = "overflow-x-auto rounded-lg border border-slate-200";

  const tabla = document.createElement("table");

  tabla.className = "w-full whitespace-nowrap text-xs";

  const thead = document.createElement("thead");

  thead.className = "bg-slate-50 text-slate-600";

  const filaEncabezado = document.createElement("tr");

  encabezados.forEach((encabezado, indice) => {
    const celda = document.createElement("th");

    celda.scope = "col";

    celda.textContent = encabezado;

    celda.className =
      "p-3 font-medium " +
      (columnasNumericas.includes(indice) ? "text-right" : "text-left");

    filaEncabezado.appendChild(celda);
  });

  thead.appendChild(filaEncabezado);

  tabla.appendChild(thead);

  const tbody = document.createElement("tbody");

  tbody.className = "divide-y divide-slate-100";

  function crearFila(valores: string[]): HTMLTableRowElement {
    const fila = document.createElement("tr");

    valores.forEach((valor, indice) => {
      const celda = document.createElement("td");

      celda.textContent = valor;

      celda.className =
        "p-3 " +
        (columnasNumericas.includes(indice) ? "text-right" : "text-left");

      if (columnasNumericas.includes(indice) && valor.startsWith("-")) {
        celda.classList.add("text-red-700");
      }

      fila.appendChild(celda);
    });

    return fila;
  }

  if (filas.length === 0) {
    const fila = document.createElement("tr");

    const celda = document.createElement("td");

    celda.colSpan = encabezados.length;

    celda.className = "p-5 text-center text-slate-500";

    celda.textContent = "No existen registros para esta consulta.";

    fila.appendChild(celda);

    tbody.appendChild(fila);
  } else {
    for (const valores of filas) {
      tbody.appendChild(crearFila(valores));
    }
  }

  tabla.appendChild(tbody);

  if (total && filas.length > 0) {
    const tfoot = document.createElement("tfoot");

    tfoot.className = "bg-slate-50 font-semibold text-slate-700";

    tfoot.appendChild(crearFila(total));

    tabla.appendChild(tfoot);
  }

  envoltura.appendChild(tabla);

  contenedor.appendChild(envoltura);
}

// =============================================
// MODAL: DOCENTES
// =============================================

function renderizarDocentes(
  contenedor: HTMLElement,
  reporte: ReporteConsolidado,
): void {
  const i = reporte.indicadores;

  agregarTarjetas(contenedor, [
    {
      etiqueta: "Remuneración base",
      importe: i.remuneracion_base,
    },
    {
      etiqueta: "Descuentos",
      importe: i.descuentos_docentes,
    },
    {
      etiqueta: "Monto reconocido",
      importe: i.pago_docentes,
    },
    {
      etiqueta: "Desembolsado",
      importe: i.desembolsado_docentes,
    },
    {
      etiqueta: "Pendiente",
      importe: i.pendiente_docentes,
    },
  ]);

  agregarTabla(
    contenedor,

    [
      "Semestre",
      "Base",
      "Descuentos",
      "Reconocido",
      "Desembolsado",
      "Pendiente",
    ],

    reporte.semestres.map((s) => [
      s.semestre_codigo,
      moneda(s.remuneracion_base),
      moneda(s.descuentos_docentes),
      moneda(s.pago_docentes),
      moneda(s.desembolsado_docentes),
      moneda(s.pendiente_docentes),
    ]),

    [1, 2, 3, 4, 5],

    [
      "TOTAL",
      moneda(i.remuneracion_base),
      moneda(i.descuentos_docentes),
      moneda(i.pago_docentes),
      moneda(i.desembolsado_docentes),
      moneda(i.pendiente_docentes),
    ],
  );

  agregarNota(
    contenedor,
    "El monto reconocido corresponde a la remuneración " +
      "base menos los descuentos aplicados.",
  );
}

// =============================================
// MODAL: ASESORES
// =============================================

function renderizarAsesores(
  contenedor: HTMLElement,
  reporte: ReporteConsolidado,
): void {
  const i = reporte.indicadores;

  agregarTarjetas(contenedor, [
    {
      etiqueta: "Monto reconocido",
      importe: i.pago_asesores,
    },
    {
      etiqueta: "Desembolsado",
      importe: i.desembolsado_asesores,
    },
    {
      etiqueta: "Pendiente",
      importe: i.pendiente_asesores,
    },
  ]);

  agregarTabla(
    contenedor,

    ["Semestre", "Reconocido", "Desembolsado", "Pendiente"],

    reporte.semestres.map((s) => [
      s.semestre_codigo,
      moneda(s.pago_asesores),
      moneda(s.desembolsado_asesores),
      moneda(s.pendiente_asesores),
    ]),

    [1, 2, 3],

    [
      "TOTAL",
      moneda(i.pago_asesores),
      moneda(i.desembolsado_asesores),
      moneda(i.pendiente_asesores),
    ],
  );

  agregarNota(
    contenedor,
    "Para consultar asesores individuales, servicios " +
      "e historial de desembolsos, utilice el reporte " +
      "de pago a asesores.",
  );
}

// =============================================
// MODAL: EQUIPOS DE DISENO
// =============================================

function renderizarDiseno(
  contenedor: HTMLElement,

  reporte: ReporteConsolidado,

  concepto: "equipo_extras" | "disenadores_externos",
): void {
  const total = reporte.indicadores[concepto];

  agregarTarjetas(contenedor, [
    {
      etiqueta: "Total asignado",
      importe: total,
    },
  ]);

  agregarTabla(
    contenedor,

    ["Semestre", "Monto asignado", "Estado"],

    reporte.semestres.map((s) => [
      s.semestre_codigo,

      moneda(s[concepto]),

      s[concepto] === null ? "Sin configurar" : "Configurado",
    ]),

    [1],

    ["TOTAL", moneda(total), total === null ? "Incompleto" : "Configurado"],
  );

  agregarNota(
    contenedor,
    "Estos importes corresponden a montos asignados, " +
      "no a pagos efectivos ni remuneraciones individuales.",
  );
}

// =============================================
// MODAL: RESUMEN SEMESTRAL
// =============================================

function renderizarSemestres(
  contenedor: HTMLElement,
  reporte: ReporteConsolidado,
): void {
  const i = reporte.indicadores;

  agregarTabla(
    contenedor,

    [
      "Semestre",
      "Presupuesto",
      "Docentes",
      "Asesores",
      "Equipo extras",
      "Externos",
      "Gasto proyectado",
      "Saldo presupuestario",
    ],

    reporte.semestres.map((s) => [
      s.semestre_codigo,

      moneda(s.presupuesto_asignado),

      moneda(s.pago_docentes),

      moneda(s.pago_asesores),

      moneda(s.equipo_extras),

      moneda(s.disenadores_externos),

      moneda(s.gasto_proyectado),

      moneda(s.saldo_presupuestario_proyectado),
    ]),

    [1, 2, 3, 4, 5, 6, 7],

    [
      "TOTAL",

      moneda(i.presupuesto_asignado),

      moneda(i.pago_docentes),

      moneda(i.pago_asesores),

      moneda(i.equipo_extras),

      moneda(i.disenadores_externos),

      moneda(i.gasto_proyectado),

      moneda(i.saldo_presupuestario),
    ],
  );

  agregarNota(
    contenedor,
    "El saldo presupuestario es la diferencia entre " +
      "el presupuesto asignado y el gasto proyectado.",
  );
}

// =============================================
// MODAL: COSTOS POR CICLO
// =============================================

function renderizarCiclos(
  contenedor: HTMLElement,
  reporte: ReporteConsolidado,
): void {
  const i = reporte.indicadores;

  agregarTarjetas(contenedor, [
    {
      etiqueta: "Costo de materiales conocido",
      importe: i.costo_materiales_conocido,
    },
    {
      etiqueta: "Costo total valorizado",
      importe: i.costo_materiales,
    },
    {
      etiqueta: "Saldo final académico",
      importe: i.saldo_final_academico,
    },
  ]);

  contenedor.appendChild(
    crearTexto(
      `${i.cantidad_cursos} cursos registrados · ` +
        `${i.cursos_valorizados} valorizados · ` +
        `${i.cursos_sin_valorizar} pendientes`,

      "text-xs text-slate-500",
    ),
  );

  agregarTabla(
    contenedor,

    [
      "Ciclo",
      "Cursos",
      "Costo valorizado",
      "Docentes",
      "Saldo a favor",
      "Asesores",
      "Equipo extras",
      "Externos",
      "Saldo final",
    ],

    reporte.ciclos.map((c) => [
      c.etiqueta_ciclo,

      String(c.cantidad_cursos),

      moneda(c.costo_materiales),

      moneda(c.pago_docentes),

      moneda(c.saldo_a_favor),

      moneda(c.pago_asesores),

      moneda(c.equipo_extras),

      moneda(c.disenadores_externos),

      moneda(c.saldo_final_proyectado),
    ]),

    [1, 2, 3, 4, 5, 6, 7, 8],

    [
      "TOTAL GLOBAL",

      String(i.cantidad_cursos),

      moneda(i.costo_materiales),

      moneda(i.pago_docentes),

      moneda(i.saldo_a_favor),

      moneda(i.pago_asesores),

      moneda(i.equipo_extras),

      moneda(i.disenadores_externos),

      moneda(i.saldo_final_academico),
    ],
  );

  agregarNota(
    contenedor,
    "Los montos de diseño por ciclo son distribuciones " +
      "proporcionales referenciales. Las asesorías sin " +
      "relación directa con un ciclo se incluyen únicamente " +
      "en el total global. Por ello, el total global no " +
      "necesariamente equivale a la suma de las filas visibles.",
  );

  agregarNota(
    contenedor,
    "El saldo final académico se calcula utilizando el " +
      "costo valorizado de los cursos, no el presupuesto " +
      "asignado al proyecto.",
  );
}

// =============================================
// MODAL: OBSERVACIONES
// =============================================

function renderizarObservaciones(
  contenedor: HTMLElement,
  reporte: ReporteConsolidado,
): void {
  agregarTitulo(contenedor, "Estado de la información");

  if (reporte.advertencias.length === 0) {
    agregarNota(contenedor, "No existen observaciones para esta consulta.");
  }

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

    contenedor.appendChild(
      crearTexto(
        mensaje,

        "rounded-lg border border-amber-200 " +
          "bg-amber-50 p-3 text-xs text-amber-800",
      ),
    );
  }

  agregarTitulo(contenedor, "Importes no distribuidos por ciclo");

  agregarTabla(
    contenedor,

    ["Semestre", "Escuela", "Concepto", "Importe", "Motivo"],

    reporte.importes_no_distribuidos.map((r) => [
      reporte.catalogos.semestres.find((s) => s.id === r.semestre_id)?.codigo ??
        "—",

      r.escuela_id ?? "—",

      CONCEPTOS_NO_DISTRIBUIDOS[r.concepto],

      moneda(r.monto),

      MOTIVOS_NO_DISTRIBUIDOS[r.motivo],
    ]),

    [3],
  );

  agregarNota(
    contenedor,
    "Los importes no distribuidos ya están considerados " +
      "en sus respectivos conceptos globales cuando sus " +
      "montos están disponibles. No deben sumarse nuevamente.",
  );
}

// =============================================
// ABRIR MODAL
// =============================================

export function abrirModalConsolidado(
  tipo: ModalConsolidado,
  reporte: ReporteConsolidado,
): void {
  const modal = elemento<HTMLDialogElement>("rcf-modal");

  const contenedor = elemento("rcf-modal-contenido");

  elemento("rcf-modal-titulo").textContent = TITULOS[tipo];

  elemento("rcf-modal-subtitulo").textContent = obtenerPeriodo(reporte);

  contenedor.replaceChildren();

  switch (tipo) {
    case "docentes":
      renderizarDocentes(contenedor, reporte);
      break;

    case "asesores":
      renderizarAsesores(contenedor, reporte);
      break;

    case "equipo_extras":
    case "disenadores_externos":
      renderizarDiseno(contenedor, reporte, tipo);
      break;

    case "semestres":
      renderizarSemestres(contenedor, reporte);
      break;

    case "ciclos":
      renderizarCiclos(contenedor, reporte);
      break;

    case "observaciones":
      renderizarObservaciones(contenedor, reporte);
      break;
  }

  if (!modal.open) {
    modal.showModal();
  }
}

// =============================================
// CERRAR E INICIALIZAR MODAL
// =============================================

export function cerrarModalConsolidado(): void {
  const modal = elemento<HTMLDialogElement>("rcf-modal");

  if (modal.open) {
    modal.close();
  }
}

export function inicializarModalConsolidado(): void {
  elemento("rcf-modal-cerrar").addEventListener(
    "click",
    cerrarModalConsolidado,
  );

  elemento("rcf-modal-cerrar-inferior").addEventListener(
    "click",
    cerrarModalConsolidado,
  );
}
