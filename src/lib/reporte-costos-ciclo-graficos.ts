import type {
  ReporteCostosCiclo,
  IndicadoresReporteCostos,
  FilaReporteCostosCiclo,
} from "../types/reporte-costos-ciclo";

import { solesACentimos, centimosASolesTexto } from "../utils/moneda";

import { formatearImporteReporte } from "./reporte-costos-ciclo-render";

// =============================================
// SIMRA
// GRAFICOS ECONOMICOS DEL REPORTE
// =============================================

// =============================================
// TIPOS
// =============================================

interface ConceptoGraficoEconomico {
  id: string;

  etiqueta: string;

  monto: string | null;

  color: string;

  descripcion: string;
}

interface ConceptoGraficoCalculado extends ConceptoGraficoEconomico {
  centimos: bigint | null;

  porcentaje: number | null;
}

// =============================================
// CONFIGURACION SVG
// =============================================

const SVG_NS = "http://www.w3.org/2000/svg";

// =============================================
// REFERENCIAS DOM
// =============================================

function elemento<T extends HTMLElement>(id: string): T {
  const nodo = document.getElementById(id);

  if (!nodo) {
    throw new Error(`ELEMENTO_GRAFICO_NO_ENCONTRADO:${id}`);
  }

  return nodo as T;
}

// =============================================
// CREAR ELEMENTO HTML
// =============================================

function crearElemento<K extends keyof HTMLElementTagNameMap>(
  etiqueta: K,

  clase = "",

  contenido = "",
): HTMLElementTagNameMap[K] {
  const nodo = document.createElement(etiqueta);

  if (clase) {
    nodo.className = clase;
  }

  if (contenido) {
    nodo.textContent = contenido;
  }

  return nodo;
}

// =============================================
// CREAR ELEMENTO SVG
// =============================================

function crearSVG<K extends keyof SVGElementTagNameMap>(
  etiqueta: K,

  atributos: Record<string, string> = {},
): SVGElementTagNameMap[K] {
  const nodo = document.createElementNS(
    SVG_NS,

    etiqueta,
  );

  for (const [nombre, valor] of Object.entries(atributos)) {
    nodo.setAttribute(
      nombre,

      valor,
    );
  }

  return nodo;
}

// =============================================
// CONVERTIR IMPORTE OPCIONAL
// =============================================

function convertirImporteGrafico(monto: string | null): bigint | null {
  if (monto === null) {
    return null;
  }

  const centimos = solesACentimos(monto);

  if (centimos < 0n) {
    throw new Error("IMPORTE_GRAFICO_NEGATIVO");
  }

  return centimos;
}

// =============================================
// CALCULAR PORCENTAJE
// =============================================

function calcularPorcentaje(
  monto: bigint,

  total: bigint,
): number {
  if (total === 0n) {
    return 0;
  }

  // Calcular el porcentaje mediante
  // enteros antes de convertir a number.

  const unidades = (monto * 1000000n) / total;

  return Number(unidades) / 10000;
}

// =============================================
// CONCEPTOS DEL GASTO PROYECTADO
// =============================================

function obtenerConceptosComposicion(
  indicadores: IndicadoresReporteCostos,
): ConceptoGraficoEconomico[] {
  return [
    {
      id: "docentes",

      etiqueta: "Remuneraciones docentes",

      monto: indicadores.pago_docentes,

      color: "#2563eb",

      descripcion: "Remuneraciones finales reconocidas.",
    },

    {
      id: "asesores",

      etiqueta: "Asesorías reconocidas",

      monto: indicadores.pago_asesores,

      color: "#0d9488",

      descripcion: "Importes reconocidos por servicios de asesoría.",
    },

    {
      id: "extras",

      etiqueta: "Equipo extras",

      monto: indicadores.equipo_extras,

      color: "#d97706",

      descripcion: "Monto asignado o distribuido referencialmente.",
    },

    {
      id: "externos",

      etiqueta: "Diseñadores externos",

      monto: indicadores.disenadores_externos,

      color: "#8b5cf6",

      descripcion: "Monto asignado o distribuido referencialmente.",
    },
  ];
}

// =============================================
// CREAR MENSAJE INFORMATIVO
// =============================================

function crearMensajeGrafico(
  mensaje: string,

  tipo: "informativo" | "advertencia" = "informativo",
): HTMLElement {
  return crearElemento(
    "p",

    tipo === "advertencia"
      ? "rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"
      : "rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600",

    mensaje,
  );
}

// =============================================
// CREAR GRAFICO CIRCULAR
// =============================================

function crearGraficoCircular(
  conceptos: readonly ConceptoGraficoCalculado[],

  total: bigint,
): SVGSVGElement {
  const svg = crearSVG(
    "svg",

    {
      viewBox: "0 0 240 240",

      class: "mx-auto w-full max-w-[280px]",

      role: "img",

      "aria-label": "Composición del gasto proyectado",
    },
  );

  const radio = 85;

  const circunferencia = 2 * Math.PI * radio;

  const fondo = crearSVG(
    "circle",

    {
      cx: "120",

      cy: "120",

      r: String(radio),

      fill: "none",

      stroke: "#e2e8f0",

      "stroke-width": "30",
    },
  );

  svg.appendChild(fondo);

  let desplazamiento = 0;

  for (const concepto of conceptos) {
    if (
      concepto.centimos === null ||
      concepto.centimos === 0n ||
      total === 0n
    ) {
      continue;
    }

    const proporcion =
      calcularPorcentaje(
        concepto.centimos,

        total,
      ) / 100;

    const longitud = proporcion * circunferencia;

    const segmento = crearSVG(
      "circle",

      {
        cx: "120",

        cy: "120",

        r: String(radio),

        fill: "none",

        stroke: concepto.color,

        "stroke-width": "30",

        "stroke-dasharray": `${longitud} ${circunferencia - longitud}`,

        "stroke-dashoffset": String(-desplazamiento),

        transform: "rotate(-90 120 120)",
      },
    );

    const titulo = crearSVG("title");

    titulo.textContent = `${concepto.etiqueta}: ${formatearImporteReporte(
      concepto.monto,
    )}`;

    segmento.appendChild(titulo);

    svg.appendChild(segmento);

    desplazamiento += longitud;
  }

  const etiqueta = crearSVG(
    "text",

    {
      x: "120",

      y: "112",

      "text-anchor": "middle",

      "font-size": "12",

      fill: "#64748b",
    },
  );

  etiqueta.textContent = "Gasto proyectado";

  const importe = crearSVG(
    "text",

    {
      x: "120",

      y: "135",

      "text-anchor": "middle",

      "font-size": "15",

      "font-weight": "600",

      fill: "#1e293b",
    },
  );

  const textoImporte = formatearImporteReporte(centimosASolesTexto(total));

  // Evitar desbordamiento de importes
  // excepcionalmente largos.

  if (textoImporte.length > 18) {
    importe.setAttribute(
      "font-size",

      "10",
    );
  }

  importe.textContent = textoImporte;

  svg.append(
    etiqueta,

    importe,
  );

  return svg;
}

// =============================================
// CREAR LEYENDA DE UN CONCEPTO
// =============================================

function crearLeyendaConcepto(concepto: ConceptoGraficoCalculado): HTMLElement {
  const fila = crearElemento(
    "div",

    "flex items-start gap-3 rounded-lg border border-slate-100 p-3",
  );

  const color = crearElemento(
    "span",

    "mt-1 h-3 w-3 shrink-0 rounded-sm",
  );

  color.style.backgroundColor = concepto.color;

  color.setAttribute(
    "aria-hidden",

    "true",
  );

  const contenido = crearElemento(
    "div",

    "min-w-0 flex-1",
  );

  const etiqueta = crearElemento(
    "p",

    "text-xs text-slate-500",

    concepto.etiqueta,
  );

  const monto = crearElemento(
    "p",

    "mt-1 break-words text-base font-semibold text-slate-800",

    formatearImporteReporte(concepto.monto),
  );

  const porcentaje = crearElemento(
    "p",

    "mt-1 text-xs text-slate-500",

    concepto.porcentaje === null
      ? "Participación no disponible"
      : `${concepto.porcentaje.toFixed(2)} %`,
  );

  contenido.append(
    etiqueta,

    monto,

    porcentaje,
  );

  fila.title = concepto.descripcion;

  fila.append(
    color,

    contenido,
  );

  return fila;
}

// =============================================
// CREAR BARRA DE PARTICIPACION
// =============================================

function crearBarraConcepto(concepto: ConceptoGraficoCalculado): HTMLElement {
  const contenedor = crearElemento(
    "div",

    "space-y-2",
  );

  const encabezado = crearElemento(
    "div",

    "flex flex-wrap items-center justify-between gap-2",
  );

  encabezado.append(
    crearElemento(
      "span",

      "text-sm text-slate-600",

      concepto.etiqueta,
    ),

    crearElemento(
      "span",

      "text-sm font-medium text-slate-800",

      concepto.porcentaje === null
        ? "—"
        : `${concepto.porcentaje.toFixed(2)} %`,
    ),
  );

  const pista = crearElemento(
    "div",

    "h-3 overflow-hidden rounded-full bg-slate-100",
  );

  const barra = crearElemento(
    "div",

    "h-full rounded-full transition-all duration-300",
  );

  barra.style.backgroundColor = concepto.color;

  barra.style.width = `${concepto.porcentaje ?? 0}%`;

  pista.appendChild(barra);

  contenedor.append(
    encabezado,

    pista,
  );

  return contenedor;
}

// =============================================
// CREAR FILA DE RESUMEN
// =============================================

function crearFilaResumen(
  etiqueta: string,

  monto: string | null,

  destacado = false,
): HTMLElement {
  const fila = crearElemento(
    "div",

    "flex flex-wrap items-center justify-between gap-2",
  );

  fila.append(
    crearElemento(
      "span",

      destacado
        ? "text-sm font-semibold text-slate-800"
        : "text-sm text-slate-600",

      etiqueta,
    ),

    crearElemento(
      "span",

      destacado
        ? "text-lg font-semibold text-slate-800"
        : "text-sm font-medium text-slate-800",

      formatearImporteReporte(monto),
    ),
  );

  return fila;
}

// =============================================
// RENDERIZAR COMPOSICION ECONOMICA
// =============================================

export function renderizarGraficoComposicion(
  reporte: ReporteCostosCiclo,
): void {
  const contenedor = elemento("rcc-grafico-composicion");

  contenedor.replaceChildren();

  const indicadores = reporte.totales;

  const conceptos = obtenerConceptosComposicion(indicadores);

  const total = convertirImporteGrafico(indicadores.gasto_proyectado);

  const conceptosCalculados: ConceptoGraficoCalculado[] = conceptos.map(
    (concepto) => {
      const centimos = convertirImporteGrafico(concepto.monto);

      return {
        ...concepto,

        centimos,

        porcentaje:
          centimos !== null && total !== null && total > 0n
            ? calcularPorcentaje(
                centimos,

                total,
              )
            : null,
      };
    },
  );

  const completo =
    total !== null &&
    conceptosCalculados.every((concepto) => concepto.centimos !== null);

  // ===========================================
  // VALIDAR CONSISTENCIA DEL TOTAL
  // ===========================================

  if (completo) {
    const suma = conceptosCalculados.reduce(
      (acumulado, concepto) => acumulado + (concepto.centimos ?? 0n),

      0n,
    );

    if (suma !== total) {
      contenedor.appendChild(
        crearMensajeGrafico(
          "Los conceptos económicos no coinciden con el gasto proyectado informado.",

          "advertencia",
        ),
      );

      return;
    }
  }

  // ===========================================
  // ENCABEZADO DEL GRAFICO
  // ===========================================

  const encabezado = crearElemento(
    "div",

    "mb-5",
  );

  encabezado.append(
    crearElemento(
      "p",

      "text-xs text-slate-500",

      "Gasto proyectado de la selección",
    ),

    crearElemento(
      "p",

      "mt-1 text-2xl font-semibold text-slate-800",

      formatearImporteReporte(indicadores.gasto_proyectado),
    ),
  );

  contenedor.appendChild(encabezado);

  // ===========================================
  // GRAFICO Y LEYENDA
  // ===========================================

  const panel = crearElemento(
    "div",

    "grid grid-cols-1 items-center gap-6 lg:grid-cols-2",
  );

  if (completo && total !== null && total > 0n) {
    panel.appendChild(
      crearGraficoCircular(
        conceptosCalculados,

        total,
      ),
    );
  } else {
    panel.appendChild(
      crearMensajeGrafico(
        completo
          ? "No existen importes positivos para representar."
          : "La composición porcentual requiere que todos los conceptos económicos estén disponibles.",

        completo ? "informativo" : "advertencia",
      ),
    );
  }

  const leyenda = crearElemento(
    "div",

    "grid grid-cols-1 gap-3 sm:grid-cols-2",
  );

  for (const concepto of conceptosCalculados) {
    leyenda.appendChild(crearLeyendaConcepto(concepto));
  }

  panel.appendChild(leyenda);

  contenedor.appendChild(panel);

  // ===========================================
  // BARRAS DE PARTICIPACION
  // ===========================================

  if (completo && total !== null && total > 0n) {
    const barras = crearElemento(
      "div",

      "mt-6 space-y-4 border-t border-slate-100 pt-5",
    );

    for (const concepto of conceptosCalculados) {
      barras.appendChild(crearBarraConcepto(concepto));
    }

    contenedor.appendChild(barras);
  }

  // ===========================================
  // RESUMEN ECONOMICO
  // ===========================================

  const resumen = crearElemento(
    "div",

    "mt-6 space-y-3 border-t border-slate-200 pt-4",
  );

  resumen.append(
    crearFilaResumen(
      "Gasto reconocido",

      indicadores.gasto_conocido,
    ),

    crearFilaResumen(
      "Montos asignados a diseño",

      indicadores.total_diseno,
    ),

    crearFilaResumen(
      "Gasto proyectado",

      indicadores.gasto_proyectado,

      true,
    ),
  );

  contenedor.appendChild(resumen);

  // ===========================================
  // INFORMACION COMPLEMENTARIA
  // ===========================================

  const descripcion =
    indicadores.metodo_distribucion_diseno === "proporcional_cursos"
      ? "Los importes de diseño corresponden a una distribución referencial por cantidad de cursos."
      : "Los importes de diseño corresponden a los montos asignados disponibles para la selección.";

  contenedor.appendChild(
    crearElemento(
      "p",

      "mt-4 text-xs text-slate-500",

      descripcion,
    ),
  );
}

// =============================================
// GRAFICO COMPARATIVO DE COSTOS POR CICLO
// =============================================

interface SerieComparativaCiclo {
  id: string;

  etiqueta: string;

  monto: string | null;

  color: string;

  parcial: boolean;
}

// =============================================
// OBTENER SERIES ECONOMICAS DEL CICLO
// =============================================

function obtenerSeriesComparativasCiclo(
  fila: FilaReporteCostosCiclo,
): SerieComparativaCiclo[] {
  return [
    {
      id: "materiales",

      etiqueta: "Costo de materiales",

      monto:
        fila.costo_materiales ??
        (fila.cursos_valorizados > 0 ? fila.costo_materiales_conocido : null),

      color: "#2563eb",

      parcial: !fila.valorizacion_completa && fila.cursos_valorizados > 0,
    },

    {
      id: "docentes",

      etiqueta: "Remuneraciones docentes",

      monto: fila.pago_docentes,

      color: "#0d9488",

      parcial: false,
    },

    {
      id: "extras",

      etiqueta: "Equipo extras",

      monto: fila.equipo_extras,

      color: "#d97706",

      parcial: false,
    },

    {
      id: "externos",

      etiqueta: "Diseñadores externos",

      monto: fila.disenadores_externos,

      color: "#8b5cf6",

      parcial: false,
    },
  ];
}

// =============================================
// OBTENER ESCALA MONETARIA COMUN
// =============================================

function obtenerMaximoComparativoCiclo(
  filas: readonly FilaReporteCostosCiclo[],
): bigint {
  let maximo = 0n;

  for (const fila of filas) {
    const series = obtenerSeriesComparativasCiclo(fila);

    for (const serie of series) {
      const centimos = convertirImporteGrafico(serie.monto);

      if (centimos !== null && centimos > maximo) {
        maximo = centimos;
      }
    }
  }

  return maximo;
}

// =============================================
// CREAR LEYENDA COMPARATIVA
// =============================================

function crearLeyendaComparativaCiclo(): HTMLElement {
  const contenedor = crearElemento(
    "div",

    "mb-5 flex flex-wrap gap-x-5 gap-y-3",
  );

  const series = [
    {
      etiqueta: "Costo de materiales",

      color: "#2563eb",
    },

    {
      etiqueta: "Remuneraciones docentes",

      color: "#0d9488",
    },

    {
      etiqueta: "Equipo extras",

      color: "#d97706",
    },

    {
      etiqueta: "Diseñadores externos",

      color: "#8b5cf6",
    },
  ];

  for (const serie of series) {
    const grupo = crearElemento(
      "div",

      "flex items-center gap-2",
    );

    const color = crearElemento(
      "span",

      "h-3 w-3 shrink-0 rounded-sm",
    );

    color.style.backgroundColor = serie.color;

    color.setAttribute(
      "aria-hidden",

      "true",
    );

    grupo.append(
      color,

      crearElemento(
        "span",

        "text-xs text-slate-600",

        serie.etiqueta,
      ),
    );

    contenedor.appendChild(grupo);
  }

  return contenedor;
}

// =============================================
// CREAR ESCALA VISUAL
// =============================================

function crearEscalaComparativaCiclo(maximo: bigint): HTMLElement {
  const contenedor = crearElemento(
    "div",

    "mb-4",
  );

  contenedor.appendChild(
    crearElemento(
      "p",

      "mb-2 text-xs font-medium text-slate-500",

      "Escala monetaria común",
    ),
  );

  const escala = crearElemento(
    "div",

    "flex justify-between gap-2 border-b border-slate-200 pb-2",
  );

  for (const division of [0n, 1n, 2n, 3n, 4n]) {
    const importe = (maximo * division) / 4n;

    escala.appendChild(
      crearElemento(
        "span",

        "text-xs text-slate-500",

        formatearImporteReporte(centimosASolesTexto(importe)),
      ),
    );
  }

  contenedor.appendChild(escala);

  return contenedor;
}

// =============================================
// CREAR BARRA ECONOMICA COMPARATIVA
// =============================================

function crearBarraComparativaCiclo(
  serie: SerieComparativaCiclo,

  maximo: bigint,
): HTMLElement {
  const contenedor = crearElemento(
    "div",

    "space-y-2",
  );

  const encabezado = crearElemento(
    "div",

    "flex flex-wrap items-center justify-between gap-2",
  );

  const etiqueta = crearElemento(
    "span",

    "text-xs text-slate-600",

    serie.parcial ? `${serie.etiqueta} (parcial)` : serie.etiqueta,
  );

  const importe = crearElemento(
    "span",

    serie.parcial
      ? "text-sm font-medium text-amber-700"
      : "text-sm font-medium text-slate-800",

    formatearImporteReporte(serie.monto),
  );

  encabezado.append(
    etiqueta,

    importe,
  );

  contenedor.appendChild(encabezado);

  // No representar importes desconocidos
  // como barras de valor cero.

  if (serie.monto === null) {
    contenedor.appendChild(
      crearElemento(
        "p",

        "rounded bg-slate-50 px-2 py-1 text-xs text-slate-400",

        "Importe no disponible",
      ),
    );

    return contenedor;
  }

  const centimos = convertirImporteGrafico(serie.monto) ?? 0n;

  const porcentaje =
    maximo > 0n
      ? calcularPorcentaje(
          centimos,

          maximo,
        )
      : 0;

  const pista = crearElemento(
    "div",

    "h-4 overflow-hidden rounded bg-slate-100",
  );

  const barra = crearElemento(
    "div",

    "h-full rounded transition-all duration-300",
  );

  barra.style.backgroundColor = serie.color;

  barra.style.width = `${Math.max(
    0,

    Math.min(100, porcentaje),
  )}%`;

  if (serie.parcial) {
    barra.style.opacity = "0.65";

    barra.style.backgroundImage =
      "repeating-linear-gradient(45deg, transparent, transparent 5px, rgba(255,255,255,0.4) 5px, rgba(255,255,255,0.4) 10px)";
  }

  pista.setAttribute(
    "role",

    "img",
  );

  pista.setAttribute(
    "aria-label",

    `${serie.etiqueta}: ${formatearImporteReporte(
      serie.monto,
    )}${serie.parcial ? ", costo parcial" : ""}`,
  );

  pista.appendChild(barra);

  contenedor.appendChild(pista);

  return contenedor;
}

// =============================================
// CREAR GRUPO ECONOMICO POR CICLO
// =============================================

function crearGrupoComparativoCiclo(
  fila: FilaReporteCostosCiclo,

  maximo: bigint,
): HTMLElement {
  const grupo = crearElemento(
    "article",

    "rounded-xl border border-slate-200 p-4",
  );

  const encabezado = crearElemento(
    "div",

    "mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3",
  );

  const informacion = crearElemento("div");

  informacion.append(
    crearElemento(
      "h4",

      "text-sm font-semibold text-slate-800",

      fila.etiqueta_ciclo,
    ),

    crearElemento(
      "p",

      "mt-1 text-xs text-slate-500",

      `${fila.cantidad_cursos} cursos registrados`,
    ),
  );

  const estado = crearElemento(
    "span",

    fila.valorizacion_completa
      ? "rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700"
      : "rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700",

    fila.valorizacion_completa
      ? "Valorización disponible"
      : "Valorización incompleta",
  );

  encabezado.append(
    informacion,

    estado,
  );

  grupo.appendChild(encabezado);

  const barras = crearElemento(
    "div",

    "space-y-4",
  );

  for (const serie of obtenerSeriesComparativasCiclo(fila)) {
    barras.appendChild(
      crearBarraComparativaCiclo(
        serie,

        maximo,
      ),
    );
  }

  grupo.appendChild(barras);

  // INFORMACION DE VALORIZACION

  if (fila.cursos_sin_valorizar > 0) {
    grupo.appendChild(
      crearElemento(
        "p",

        "mt-4 rounded-lg bg-amber-50 p-3 text-xs text-amber-800",

        `${fila.cursos_sin_valorizar} de ${fila.cantidad_cursos} cursos no cuentan con componentes económicos registrados.`,
      ),
    );
  }

  // SALDO A FAVOR

  const resumen = crearElemento(
    "div",

    "mt-4 space-y-2 border-t border-slate-100 pt-3",
  );

  resumen.append(
    crearFilaResumen(
      "Total diseño referencial",

      fila.total_diseno,
    ),

    crearFilaResumen(
      "Saldo a favor de materiales",

      fila.saldo_a_favor,
    ),
  );

  grupo.appendChild(resumen);

  return grupo;
}

// =============================================
// RENDERIZAR COMPARACION POR CICLO
// =============================================

export function renderizarGraficoCostosCiclo(
  reporte: ReporteCostosCiclo,
): void {
  const contenedor = elemento("rcc-grafico-costos-ciclo");

  contenedor.replaceChildren();

  // SIN CURSOS EN LA SELECCION

  if (reporte.filas.length === 0) {
    contenedor.appendChild(
      crearMensajeGrafico("No existen cursos para los filtros seleccionados."),
    );

    return;
  }

  // ESCALA COMUN PARA TODOS LOS CICLOS

  const maximo = obtenerMaximoComparativoCiclo(reporte.filas);

  contenedor.appendChild(crearLeyendaComparativaCiclo());

  if (maximo > 0n) {
    contenedor.appendChild(crearEscalaComparativaCiclo(maximo));
  } else {
    contenedor.appendChild(
      crearMensajeGrafico(
        "No existen importes positivos disponibles para representar en las barras.",
      ),
    );
  }

  // GRUPOS ECONOMICOS

  const grupos = crearElemento(
    "div",

    "grid grid-cols-1 gap-4 xl:grid-cols-2",
  );

  for (const fila of reporte.filas) {
    grupos.appendChild(
      crearGrupoComparativoCiclo(
        fila,

        maximo,
      ),
    );
  }

  contenedor.appendChild(grupos);

  // CONSIDERACIONES DEL GRAFICO

  const consideraciones = crearElemento(
    "div",

    "mt-5 space-y-2 border-t border-slate-200 pt-4",
  );

  consideraciones.append(
    crearElemento(
      "p",

      "text-xs text-slate-500",

      "Todas las barras utilizan una misma escala monetaria dentro de la selección actual.",
    ),

    crearElemento(
      "p",

      "text-xs text-slate-500",

      "Las asesorías no se incluyen porque no tienen una distribución directa por ciclo académico.",
    ),

    crearElemento(
      "p",

      "text-xs text-slate-500",

      "Los montos de equipo extras y diseñadores externos corresponden a distribuciones referenciales.",
    ),
  );

  if (
    reporte.filas.some(
      (fila) => !fila.valorizacion_completa && fila.cursos_valorizados > 0,
    )
  ) {
    consideraciones.appendChild(
      crearElemento(
        "p",

        "text-xs font-medium text-amber-700",

        "Las barras de materiales con líneas diagonales representan costos parciales, no costos completos.",
      ),
    );
  }

  contenedor.appendChild(consideraciones);
}

// =============================================
// GRAFICO DE SITUACION DE PAGOS
// =============================================

interface GrupoSituacionPagos {
  id: string;

  etiqueta: string;

  reconocido: string | null;

  desembolsado: string | null;

  pendiente: string | null;

  descripcion: string;
}

interface GrupoSituacionPagosCalculado extends GrupoSituacionPagos {
  reconocido_centimos: bigint | null;

  desembolsado_centimos: bigint | null;

  pendiente_centimos: bigint | null;

  porcentaje_desembolsado: number | null;

  porcentaje_pendiente: number | null;

  completo: boolean;

  consistente: boolean;
}

// =============================================
// OBTENER GRUPOS DE PAGOS
// =============================================

function obtenerGruposSituacionPagos(
  indicadores: IndicadoresReporteCostos,
): GrupoSituacionPagos[] {
  return [
    {
      id: "docentes",

      etiqueta: "Remuneraciones docentes",

      reconocido: indicadores.pago_docentes,

      desembolsado: indicadores.desembolsado_docentes,

      pendiente: indicadores.pendiente_docentes,

      descripcion:
        "Importes correspondientes a las remuneraciones docentes reconocidas.",
    },

    {
      id: "asesores",

      etiqueta: "Servicios de asesoría",

      reconocido: indicadores.pago_asesores,

      desembolsado: indicadores.desembolsado_asesores,

      pendiente: indicadores.pendiente_asesores,

      descripcion:
        indicadores.metodo_distribucion_asesores === "sin_distribuir"
          ? "Las asesorías no tienen una distribución directa para el ciclo seleccionado."
          : "Importes correspondientes a los servicios de asesoría reconocidos.",
    },
  ];
}

// =============================================
// CALCULAR SITUACION DE PAGOS
// =============================================

function calcularGrupoSituacionPagos(
  grupo: GrupoSituacionPagos,
): GrupoSituacionPagosCalculado {
  const reconocido = convertirImporteGrafico(grupo.reconocido);

  const desembolsado = convertirImporteGrafico(grupo.desembolsado);

  const pendiente = convertirImporteGrafico(grupo.pendiente);

  const completo =
    reconocido !== null && desembolsado !== null && pendiente !== null;

  let consistente = true;

  if (
    reconocido !== null &&
    desembolsado !== null &&
    desembolsado > reconocido
  ) {
    consistente = false;
  }

  if (reconocido !== null && desembolsado !== null && pendiente !== null) {
    consistente = consistente && reconocido === desembolsado + pendiente;
  }

  let porcentajeDesembolsado: number | null = null;

  let porcentajePendiente: number | null = null;

  if (
    completo &&
    consistente &&
    reconocido !== null &&
    reconocido > 0n &&
    desembolsado !== null
  ) {
    porcentajeDesembolsado = calcularPorcentaje(
      desembolsado,

      reconocido,
    );

    porcentajePendiente = 100 - porcentajeDesembolsado;
  }

  return {
    ...grupo,

    reconocido_centimos: reconocido,

    desembolsado_centimos: desembolsado,

    pendiente_centimos: pendiente,

    porcentaje_desembolsado: porcentajeDesembolsado,

    porcentaje_pendiente: porcentajePendiente,

    completo,

    consistente,
  };
}

// =============================================
// CONSOLIDAR SITUACION GENERAL DE PAGOS
// =============================================

function consolidarSituacionPagos(
  grupos: readonly GrupoSituacionPagosCalculado[],
): GrupoSituacionPagosCalculado {
  function sumarCampo(
    campo:
      "reconocido_centimos" | "desembolsado_centimos" | "pendiente_centimos",
  ): string | null {
    if (grupos.length === 0) {
      return null;
    }

    let total = 0n;

    for (const grupo of grupos) {
      if (!grupo.consistente) {
        return null;
      }

      const importe = grupo[campo];

      if (importe === null) {
        return null;
      }

      total += importe;
    }

    return centimosASolesTexto(total);
  }

  return calcularGrupoSituacionPagos({
    id: "consolidado",

    etiqueta: "Avance general de pagos",

    reconocido: sumarCampo("reconocido_centimos"),

    desembolsado: sumarCampo("desembolsado_centimos"),

    pendiente: sumarCampo("pendiente_centimos"),

    descripcion:
      "Consolidación de remuneraciones docentes y servicios de asesoría.",
  });
}

// =============================================
// CREAR TARJETA DE IMPORTE
// =============================================

function crearTarjetaSituacionPago(
  etiqueta: string,

  monto: string | null,

  color: "normal" | "desembolsado" | "pendiente" = "normal",
): HTMLElement {
  const tarjeta = crearElemento(
    "div",

    "min-w-0 rounded-lg border border-slate-200 bg-white p-3",
  );

  const clasesColor = {
    normal: "text-slate-800",

    desembolsado: "text-emerald-700",

    pendiente: "text-amber-700",
  };

  tarjeta.append(
    crearElemento(
      "p",

      "text-xs text-slate-500",

      etiqueta,
    ),

    crearElemento(
      "p",

      `mt-2 break-words text-lg font-semibold ${
        monto === null ? "text-slate-400" : clasesColor[color]
      }`,

      formatearImporteReporte(monto),
    ),
  );

  return tarjeta;
}

// =============================================
// CREAR BARRA DE SITUACION DE PAGOS
// =============================================

function crearBarraSituacionPagos(
  grupo: GrupoSituacionPagosCalculado,
): HTMLElement {
  const contenedor = crearElemento(
    "div",

    "space-y-3",
  );

  // No representar datos inconsistentes.

  if (!grupo.consistente) {
    contenedor.appendChild(
      crearMensajeGrafico(
        "Los importes reconocidos, desembolsados y pendientes no son consistentes.",

        "advertencia",
      ),
    );

    return contenedor;
  }

  // No calcular porcentajes cuando
  // existen importes desconocidos.

  if (!grupo.completo) {
    contenedor.appendChild(
      crearMensajeGrafico(
        "No se puede calcular el avance de pagos porque existen importes no disponibles.",

        "advertencia",
      ),
    );

    return contenedor;
  }

  // Evitar division entre cero.

  if (grupo.reconocido_centimos === 0n) {
    contenedor.appendChild(
      crearMensajeGrafico(
        "No existen importes reconocidos para calcular el avance de pagos.",
      ),
    );

    return contenedor;
  }

  if (
    grupo.porcentaje_desembolsado === null ||
    grupo.porcentaje_pendiente === null
  ) {
    return contenedor;
  }

  const porcentajeDesembolsado = grupo.porcentaje_desembolsado;

  const porcentajePendiente = grupo.porcentaje_pendiente;

  // ENCABEZADO DEL AVANCE

  const encabezado = crearElemento(
    "div",

    "flex flex-wrap items-center justify-between gap-2",
  );

  encabezado.append(
    crearElemento(
      "span",

      "text-sm font-medium text-slate-600",

      "Avance de pagos",
    ),

    crearElemento(
      "span",

      "text-xl font-semibold text-emerald-700",

      `${porcentajeDesembolsado.toFixed(2)} %`,
    ),
  );

  contenedor.appendChild(encabezado);

  // BARRA APILADA

  const pista = crearElemento(
    "div",

    "flex h-6 overflow-hidden rounded-lg bg-slate-100",
  );

  const barraDesembolsado = crearElemento(
    "div",

    "h-full bg-emerald-600 transition-all duration-300",
  );

  barraDesembolsado.style.width = `${porcentajeDesembolsado}%`;

  barraDesembolsado.title = `Desembolsado: ${formatearImporteReporte(
    grupo.desembolsado,
  )}`;

  const barraPendiente = crearElemento(
    "div",

    "h-full bg-amber-500 transition-all duration-300",
  );

  barraPendiente.style.width = `${porcentajePendiente}%`;

  barraPendiente.title = `Pendiente: ${formatearImporteReporte(
    grupo.pendiente,
  )}`;

  pista.setAttribute(
    "role",

    "img",
  );

  pista.setAttribute(
    "aria-label",

    `Desembolsado ${porcentajeDesembolsado.toFixed(2)} por ciento. Pendiente ${porcentajePendiente.toFixed(2)} por ciento.`,
  );

  pista.append(
    barraDesembolsado,

    barraPendiente,
  );

  contenedor.appendChild(pista);

  // ETIQUETAS DE PORCENTAJES

  const etiquetas = crearElemento(
    "div",

    "flex flex-wrap justify-between gap-2",
  );

  etiquetas.append(
    crearElemento(
      "span",

      "text-xs font-medium text-emerald-700",

      `Desembolsado: ${porcentajeDesembolsado.toFixed(2)} %`,
    ),

    crearElemento(
      "span",

      "text-xs font-medium text-amber-700",

      `Pendiente: ${porcentajePendiente.toFixed(2)} %`,
    ),
  );

  contenedor.appendChild(etiquetas);

  return contenedor;
}

// =============================================
// CREAR PANEL DE SITUACION DE PAGOS
// =============================================

function crearPanelSituacionPagos(
  grupo: GrupoSituacionPagosCalculado,

  destacado = false,
): HTMLElement {
  const panel = crearElemento(
    "article",

    destacado
      ? "rounded-xl border border-slate-300 bg-slate-50 p-5"
      : "rounded-xl border border-slate-200 bg-white p-4",
  );

  const encabezado = crearElemento(
    "div",

    "mb-4",
  );

  encabezado.append(
    crearElemento(
      "h4",

      destacado
        ? "text-base font-semibold text-slate-800"
        : "text-sm font-semibold text-slate-800",

      grupo.etiqueta,
    ),

    crearElemento(
      "p",

      "mt-1 text-xs text-slate-500",

      grupo.descripcion,
    ),
  );

  panel.appendChild(encabezado);

  // TARJETAS ECONOMICAS

  const tarjetas = crearElemento(
    "div",

    "mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3",
  );

  tarjetas.append(
    crearTarjetaSituacionPago(
      "Reconocido",

      grupo.reconocido,
    ),

    crearTarjetaSituacionPago(
      "Desembolsado",

      grupo.desembolsado,

      "desembolsado",
    ),

    crearTarjetaSituacionPago(
      "Pendiente de pago",

      grupo.pendiente,

      "pendiente",
    ),
  );

  panel.appendChild(tarjetas);

  // BARRA DE AVANCE

  panel.appendChild(crearBarraSituacionPagos(grupo));

  return panel;
}

// =============================================
// CREAR LEYENDA DE PAGOS
// =============================================

function crearLeyendaSituacionPagos(): HTMLElement {
  const leyenda = crearElemento(
    "div",

    "mb-5 flex flex-wrap gap-4",
  );

  const conceptos = [
    {
      etiqueta: "Desembolsado",

      color: "#059669",
    },

    {
      etiqueta: "Pendiente de pago",

      color: "#f59e0b",
    },
  ];

  for (const concepto of conceptos) {
    const grupo = crearElemento(
      "div",

      "flex items-center gap-2",
    );

    const color = crearElemento(
      "span",

      "h-3 w-3 rounded-sm",
    );

    color.style.backgroundColor = concepto.color;

    color.setAttribute(
      "aria-hidden",

      "true",
    );

    grupo.append(
      color,

      crearElemento(
        "span",

        "text-xs text-slate-600",

        concepto.etiqueta,
      ),
    );

    leyenda.appendChild(grupo);
  }

  return leyenda;
}

// =============================================
// RENDERIZAR GRAFICO DE SITUACION DE PAGOS
// =============================================

export function renderizarGraficoSituacionPagos(
  reporte: ReporteCostosCiclo,
): void {
  const contenedor = elemento("rcc-grafico-situacion-pagos");

  contenedor.replaceChildren();

  // OBTENER IMPORTES DEL REPORTE

  const grupos = obtenerGruposSituacionPagos(reporte.totales).map(
    calcularGrupoSituacionPagos,
  );

  const consolidado = consolidarSituacionPagos(grupos);

  // LEYENDA

  contenedor.appendChild(crearLeyendaSituacionPagos());

  // PANELES INDIVIDUALES

  const paneles = crearElemento(
    "div",

    "grid grid-cols-1 gap-4 xl:grid-cols-2",
  );

  for (const grupo of grupos) {
    paneles.appendChild(crearPanelSituacionPagos(grupo));
  }

  contenedor.appendChild(paneles);

  // CONSOLIDADO GENERAL

  const panelConsolidado = crearElemento(
    "div",

    "mt-5",
  );

  panelConsolidado.appendChild(
    crearPanelSituacionPagos(
      consolidado,

      true,
    ),
  );

  contenedor.appendChild(panelConsolidado);

  // CONSIDERACIONES ECONOMICAS

  const consideraciones = crearElemento(
    "div",

    "mt-5 space-y-2 border-t border-slate-200 pt-4",
  );

  consideraciones.append(
    crearElemento(
      "p",

      "text-xs text-slate-500",

      "El importe reconocido incluye tanto los desembolsos realizados como los importes pendientes de pago.",
    ),

    crearElemento(
      "p",

      "text-xs text-slate-500",

      "Los desembolsos no se suman nuevamente al gasto reconocido.",
    ),

    crearElemento(
      "p",

      "text-xs text-slate-500",

      "Los montos asignados a equipos de diseño no forman parte de este gráfico.",
    ),
  );

  if (reporte.totales.metodo_distribucion_asesores === "sin_distribuir") {
    consideraciones.appendChild(
      crearElemento(
        "p",

        "text-xs font-medium text-amber-700",

        "Las asesorías no pueden atribuirse directamente al ciclo seleccionado. El avance consolidado permanece pendiente.",
      ),
    );
  }

  contenedor.appendChild(consideraciones);
}

// =============================================
// GRAFICO DE COMPARACION PRESUPUESTARIA
// =============================================

// =============================================
// TIPOS DEL GRAFICO PRESUPUESTARIO
// =============================================

interface GrupoComparacionPresupuestaria {
  id: string;

  etiqueta: string;

  presupuesto: string | null;

  gasto_proyectado: string | null;

  saldo: string | null;
}

interface GrupoPresupuestarioCalculado extends GrupoComparacionPresupuestaria {
  presupuesto_centimos: bigint | null;

  gasto_centimos: bigint | null;

  saldo_centimos: bigint | null;

  porcentaje_compromiso: string | null;

  completo: boolean;

  consistente: boolean;
}

// =============================================
// SUMAR IMPORTES PRESUPUESTARIOS
// =============================================

function sumarImportesGraficoPresupuesto(
  importes: readonly (string | null)[],
): string | null {
  if (importes.length === 0) {
    return null;
  }

  let total = 0n;

  for (const importe of importes) {
    if (importe === null) {
      return null;
    }

    total += solesACentimos(importe);
  }

  return centimosASolesTexto(total);
}

// =============================================
// IDENTIFICAR CONSULTA GLOBAL
// =============================================

function esConsultaPresupuestariaGlobal(reporte: ReporteCostosCiclo): boolean {
  return (
    reporte.filtros.facultad_id === null &&
    reporte.filtros.escuela_id === null &&
    reporte.filtros.ciclo === null
  );
}

// =============================================
// OBTENER GRUPOS PRESUPUESTARIOS
// =============================================

function obtenerGruposPresupuestarios(
  reporte: ReporteCostosCiclo,
): GrupoComparacionPresupuestaria[] {
  return [...reporte.semestres]
    .sort((a, b) =>
      a.semestre_codigo.localeCompare(b.semestre_codigo, "es", {
        numeric: true,
      }),
    )
    .map((semestre) => ({
      id: semestre.semestre_id,

      etiqueta: semestre.semestre_codigo,

      presupuesto: semestre.presupuesto_asignado,

      gasto_proyectado: semestre.gasto_proyectado,

      saldo: semestre.saldo_presupuestario_proyectado,
    }));
}

// =============================================
// CALCULAR PORCENTAJE PRESUPUESTARIO EXACTO
// =============================================

function calcularPorcentajePresupuestario(
  gasto: bigint,

  presupuesto: bigint,
): string | null {
  if (presupuesto <= 0n) {
    return null;
  }

  // Calcular porcentaje con dos decimales
  // utilizando exclusivamente enteros.
  //
  // Redondeo al valor mas cercano.

  const unidades = (gasto * 10000n + presupuesto / 2n) / presupuesto;

  const entero = unidades / 100n;

  const decimal = String(unidades % 100n).padStart(2, "0");

  return `${entero}.${decimal}`;
}

// =============================================
// CALCULAR GRUPO PRESUPUESTARIO
// =============================================

function calcularGrupoPresupuestario(
  grupo: GrupoComparacionPresupuestaria,
): GrupoPresupuestarioCalculado {
  const presupuesto = convertirImporteGrafico(grupo.presupuesto);

  const gasto = convertirImporteGrafico(grupo.gasto_proyectado);

  // El saldo puede ser negativo.

  const saldo = grupo.saldo === null ? null : solesACentimos(grupo.saldo);

  const completo = presupuesto !== null && gasto !== null && saldo !== null;

  const consistente = completo ? presupuesto! - gasto! === saldo : true;

  const porcentaje =
    completo && consistente && presupuesto !== null && gasto !== null
      ? calcularPorcentajePresupuestario(
          gasto,

          presupuesto,
        )
      : null;

  return {
    ...grupo,

    presupuesto_centimos: presupuesto,

    gasto_centimos: gasto,

    saldo_centimos: saldo,

    porcentaje_compromiso: porcentaje,

    completo,

    consistente,
  };
}

// =============================================
// CONSTRUIR CONSOLIDADO PRESUPUESTARIO
// =============================================

function construirConsolidadoPresupuestario(
  reporte: ReporteCostosCiclo,

  grupos: readonly GrupoComparacionPresupuestaria[],
): GrupoPresupuestarioCalculado {
  const presupuesto = sumarImportesGraficoPresupuesto(
    grupos.map((grupo) => grupo.presupuesto),
  );

  const gasto = reporte.totales.gasto_proyectado;

  const saldo =
    presupuesto !== null && gasto !== null
      ? centimosASolesTexto(solesACentimos(presupuesto) - solesACentimos(gasto))
      : null;

  const consolidado = calcularGrupoPresupuestario({
    id: "consolidado",

    etiqueta: "Consolidado presupuestario",

    presupuesto,

    gasto_proyectado: gasto,

    saldo,
  });

  // Verificar que los importes semestrales
  // coincidan con el consolidado general.

  const gastoSemestral = sumarImportesGraficoPresupuesto(
    grupos.map((grupo) => grupo.gasto_proyectado),
  );

  const saldoSemestral = sumarImportesGraficoPresupuesto(
    grupos.map((grupo) => grupo.saldo),
  );

  if (
    gasto !== null &&
    gastoSemestral !== null &&
    solesACentimos(gasto) !== solesACentimos(gastoSemestral)
  ) {
    consolidado.consistente = false;
  }

  if (
    saldo !== null &&
    saldoSemestral !== null &&
    solesACentimos(saldo) !== solesACentimos(saldoSemestral)
  ) {
    consolidado.consistente = false;
  }

  if (grupos.some((grupo) => !calcularGrupoPresupuestario(grupo).consistente)) {
    consolidado.consistente = false;
  }

  if (!consolidado.consistente) {
    consolidado.porcentaje_compromiso = null;
  }

  return consolidado;
}

// =============================================
// OBTENER ESCALA MONETARIA COMUN
// =============================================

function obtenerMaximoPresupuestario(
  grupos: readonly GrupoPresupuestarioCalculado[],
): bigint {
  let maximo = 0n;

  for (const grupo of grupos) {
    for (const importe of [grupo.presupuesto_centimos, grupo.gasto_centimos]) {
      if (importe !== null && importe > maximo) {
        maximo = importe;
      }
    }
  }

  return maximo;
}

// =============================================
// CREAR TARJETA PRESUPUESTARIA
// =============================================

function crearTarjetaPresupuestaria(
  etiqueta: string,

  valor: string,

  color = "text-slate-800",
): HTMLElement {
  const tarjeta = crearElemento(
    "div",

    "min-w-0 rounded-lg border border-slate-200 bg-white p-3",
  );

  tarjeta.append(
    crearElemento(
      "p",

      "text-xs text-slate-500",

      etiqueta,
    ),

    crearElemento(
      "p",

      `mt-2 break-words text-lg font-semibold ${color}`,

      valor,
    ),
  );

  return tarjeta;
}

// =============================================
// OBTENER COLOR DEL SALDO
// =============================================

function obtenerColorSaldoPresupuestario(saldo: bigint | null): string {
  if (saldo === null) {
    return "text-slate-400";
  }

  if (saldo < 0n) {
    return "text-red-700";
  }

  if (saldo > 0n) {
    return "text-emerald-700";
  }

  return "text-slate-800";
}

// =============================================
// CREAR BARRA DE PRESUPUESTO
// =============================================

function crearBarraPresupuestoAsignado(
  grupo: GrupoPresupuestarioCalculado,

  maximo: bigint,
): HTMLElement {
  const contenedor = crearElemento(
    "div",

    "space-y-2",
  );

  const encabezado = crearElemento(
    "div",

    "flex flex-wrap items-center justify-between gap-2",
  );

  encabezado.append(
    crearElemento(
      "span",

      "text-sm text-slate-600",

      "Presupuesto asignado",
    ),

    crearElemento(
      "span",

      "text-sm font-medium text-slate-800",

      formatearImporteReporte(grupo.presupuesto),
    ),
  );

  contenedor.appendChild(encabezado);

  if (grupo.presupuesto_centimos === null) {
    contenedor.appendChild(crearMensajeGrafico("Presupuesto no disponible."));

    return contenedor;
  }

  const pista = crearElemento(
    "div",

    "h-5 overflow-hidden rounded bg-slate-100",
  );

  const barra = crearElemento(
    "div",

    "h-full rounded bg-blue-600 transition-all duration-300",
  );

  const porcentaje = calcularPorcentaje(
    grupo.presupuesto_centimos,

    maximo,
  );

  barra.style.width = `${porcentaje}%`;

  pista.setAttribute(
    "role",

    "img",
  );

  pista.setAttribute(
    "aria-label",

    `Presupuesto asignado: ${formatearImporteReporte(grupo.presupuesto)}`,
  );

  pista.appendChild(barra);

  contenedor.appendChild(pista);

  return contenedor;
}

// =============================================
// CREAR BARRA DE GASTO PROYECTADO
// =============================================

function crearBarraGastoPresupuestario(
  grupo: GrupoPresupuestarioCalculado,

  maximo: bigint,
): HTMLElement {
  const contenedor = crearElemento(
    "div",

    "space-y-2",
  );

  const encabezado = crearElemento(
    "div",

    "flex flex-wrap items-center justify-between gap-2",
  );

  encabezado.append(
    crearElemento(
      "span",

      "text-sm text-slate-600",

      "Gasto proyectado",
    ),

    crearElemento(
      "span",

      "text-sm font-medium text-slate-800",

      formatearImporteReporte(grupo.gasto_proyectado),
    ),
  );

  contenedor.appendChild(encabezado);

  if (grupo.gasto_centimos === null) {
    contenedor.appendChild(
      crearMensajeGrafico("Gasto proyectado no disponible."),
    );

    return contenedor;
  }

  const gasto = grupo.gasto_centimos;

  const presupuesto = grupo.presupuesto_centimos;

  const pista = crearElemento(
    "div",

    "flex h-5 overflow-hidden rounded bg-slate-100",
  );

  // Si el presupuesto es desconocido,
  // representar el gasto sin clasificarlo
  // como cubierto o excedido.

  if (presupuesto === null) {
    const barra = crearElemento(
      "div",

      "h-full bg-slate-400",
    );

    barra.style.width = `${calcularPorcentaje(gasto, maximo)}%`;

    pista.appendChild(barra);
  } else {
    const cubierto = gasto <= presupuesto ? gasto : presupuesto;

    const exceso = gasto - cubierto;

    const barraCubierto = crearElemento(
      "div",

      "h-full bg-teal-600",
    );

    barraCubierto.style.width = `${calcularPorcentaje(cubierto, maximo)}%`;

    barraCubierto.title = `Gasto dentro del presupuesto: ${formatearImporteReporte(
      centimosASolesTexto(cubierto),
    )}`;

    pista.appendChild(barraCubierto);

    if (exceso > 0n) {
      const barraExceso = crearElemento(
        "div",

        "h-full bg-red-600",
      );

      barraExceso.style.width = `${calcularPorcentaje(exceso, maximo)}%`;

      barraExceso.title = `Exceso proyectado: ${formatearImporteReporte(
        centimosASolesTexto(exceso),
      )}`;

      pista.appendChild(barraExceso);
    }
  }

  pista.setAttribute(
    "role",

    "img",
  );

  pista.setAttribute(
    "aria-label",

    `Gasto proyectado: ${formatearImporteReporte(grupo.gasto_proyectado)}`,
  );

  contenedor.appendChild(pista);

  return contenedor;
}

// =============================================
// CREAR ESTADO PRESUPUESTARIO
// =============================================

function crearEstadoPresupuestario(
  grupo: GrupoPresupuestarioCalculado,
): HTMLElement {
  if (!grupo.consistente) {
    return crearMensajeGrafico(
      "Los importes presupuestarios presentan inconsistencias.",

      "advertencia",
    );
  }

  if (!grupo.completo) {
    return crearMensajeGrafico(
      "No se dispone de todos los importes necesarios para determinar el saldo presupuestario.",

      "advertencia",
    );
  }

  const saldo = grupo.saldo_centimos!;

  if (saldo < 0n) {
    return crearElemento(
      "p",

      "rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700",

      `Déficit presupuestario proyectado de ${formatearImporteReporte(
        centimosASolesTexto(-saldo),
      )}.`,
    );
  }

  if (saldo > 0n) {
    return crearElemento(
      "p",

      "rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700",

      `Saldo presupuestario proyectado favorable de ${formatearImporteReporte(
        grupo.saldo,
      )}.`,
    );
  }

  return crearMensajeGrafico(
    "El gasto proyectado coincide con el presupuesto asignado.",
  );
}

// =============================================
// CREAR PANEL PRESUPUESTARIO
// =============================================

function crearPanelPresupuestario(
  grupo: GrupoPresupuestarioCalculado,

  maximo: bigint,

  destacado = false,
): HTMLElement {
  const panel = crearElemento(
    "article",

    destacado
      ? "rounded-xl border border-slate-300 bg-slate-50 p-5"
      : "rounded-xl border border-slate-200 bg-white p-4",
  );

  panel.appendChild(
    crearElemento(
      "h4",

      destacado
        ? "mb-4 text-base font-semibold text-slate-800"
        : "mb-4 text-sm font-semibold text-slate-800",

      grupo.etiqueta,
    ),
  );

  // INDICADORES PRESUPUESTARIOS

  const tarjetas = crearElemento(
    "div",

    "mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2",
  );

  const saldoVisible = grupo.consistente ? grupo.saldo : null;

  tarjetas.append(
    crearTarjetaPresupuestaria(
      "Presupuesto asignado",

      formatearImporteReporte(grupo.presupuesto),

      "text-blue-700",
    ),

    crearTarjetaPresupuestaria(
      "Gasto proyectado",

      formatearImporteReporte(grupo.gasto_proyectado),
    ),

    crearTarjetaPresupuestaria(
      "Saldo presupuestario proyectado",

      formatearImporteReporte(saldoVisible),

      obtenerColorSaldoPresupuestario(
        grupo.consistente ? grupo.saldo_centimos : null,
      ),
    ),

    crearTarjetaPresupuestaria(
      "Compromiso proyectado",

      grupo.porcentaje_compromiso === null
        ? "—"
        : `${grupo.porcentaje_compromiso} %`,

      obtenerColorSaldoPresupuestario(
        grupo.consistente ? grupo.saldo_centimos : null,
      ),
    ),
  );

  panel.appendChild(tarjetas);

  // BARRAS COMPARATIVAS

  if (grupo.consistente) {
    const barras = crearElemento(
      "div",

      "mb-4 space-y-4",
    );

    barras.append(
      crearBarraPresupuestoAsignado(
        grupo,

        maximo,
      ),

      crearBarraGastoPresupuestario(
        grupo,

        maximo,
      ),
    );

    panel.appendChild(barras);
  }

  // ESTADO DEL PRESUPUESTO

  panel.appendChild(crearEstadoPresupuestario(grupo));

  if (grupo.presupuesto_centimos === 0n) {
    panel.appendChild(
      crearElemento(
        "p",

        "mt-3 text-xs text-slate-500",

        "El presupuesto es igual a cero. No corresponde calcular un porcentaje de compromiso.",
      ),
    );
  }

  return panel;
}

// =============================================
// CREAR LEYENDA PRESUPUESTARIA
// =============================================

function crearLeyendaPresupuestaria(): HTMLElement {
  const leyenda = crearElemento(
    "div",

    "mb-5 flex flex-wrap gap-x-5 gap-y-3",
  );

  const conceptos = [
    {
      etiqueta: "Presupuesto asignado",

      color: "#2563eb",
    },

    {
      etiqueta: "Gasto dentro del presupuesto",

      color: "#0d9488",
    },

    {
      etiqueta: "Exceso proyectado",

      color: "#dc2626",
    },

    {
      etiqueta: "Gasto sin presupuesto disponible",

      color: "#94a3b8",
    },
  ];

  for (const concepto of conceptos) {
    const grupo = crearElemento(
      "div",

      "flex items-center gap-2",
    );

    const color = crearElemento(
      "span",

      "h-3 w-3 shrink-0 rounded-sm",
    );

    color.style.backgroundColor = concepto.color;

    color.setAttribute(
      "aria-hidden",

      "true",
    );

    grupo.append(
      color,

      crearElemento(
        "span",

        "text-xs text-slate-600",

        concepto.etiqueta,
      ),
    );

    leyenda.appendChild(grupo);
  }

  return leyenda;
}

// =============================================
// RENDERIZAR GRAFICO PRESUPUESTARIO
// =============================================

export function renderizarGraficoPresupuesto(
  reporte: ReporteCostosCiclo,
): void {
  const contenedor = elemento("rcc-grafico-presupuesto");

  contenedor.replaceChildren();

  // ===========================================
  // VALIDAR ALCANCE DE CONSULTA
  // ===========================================

  if (!esConsultaPresupuestariaGlobal(reporte)) {
    contenedor.appendChild(
      crearMensajeGrafico(
        "La comparación presupuestaria está disponible para consultas globales, anuales o semestrales. El presupuesto general no se distribuye automáticamente por facultad, escuela o ciclo.",
      ),
    );

    return;
  }

  // ===========================================
  // VALIDAR PERIODOS DISPONIBLES
  // ===========================================

  if (reporte.semestres.length === 0) {
    contenedor.appendChild(
      crearMensajeGrafico(
        "No existen semestres disponibles para la selección actual.",
      ),
    );

    return;
  }

  // ===========================================
  // CONSTRUIR GRUPOS
  // ===========================================

  const gruposOriginales = obtenerGruposPresupuestarios(reporte);

  const grupos = gruposOriginales.map(calcularGrupoPresupuestario);

  const consolidado = construirConsolidadoPresupuestario(
    reporte,

    gruposOriginales,
  );

  // ===========================================
  // ESCALA COMUN ENTRE SEMESTRES
  // ===========================================

  const maximoSemestral = obtenerMaximoPresupuestario(grupos);

  const maximoConsolidado = obtenerMaximoPresupuestario([consolidado]);

  contenedor.appendChild(crearLeyendaPresupuestaria());

  // ===========================================
  // CONSOLIDADO GENERAL
  // ===========================================

  contenedor.appendChild(
    crearPanelPresupuestario(
      consolidado,

      maximoConsolidado,

      true,
    ),
  );

  // ===========================================
  // COMPARACION SEMESTRAL
  // ===========================================

  if (grupos.length > 1) {
    const seccion = crearElemento(
      "div",

      "mt-6",
    );

    seccion.appendChild(
      crearElemento(
        "h4",

        "mb-3 text-sm font-semibold text-slate-700",

        "Comparación por semestre",
      ),
    );

    if (maximoSemestral > 0n) {
      seccion.appendChild(crearEscalaComparativaCiclo(maximoSemestral));
    }

    const paneles = crearElemento(
      "div",

      "grid grid-cols-1 gap-4 xl:grid-cols-2",
    );

    for (const grupo of grupos) {
      paneles.appendChild(
        crearPanelPresupuestario(
          grupo,

          maximoSemestral,
        ),
      );
    }

    seccion.appendChild(paneles);

    contenedor.appendChild(seccion);
  }

  // ===========================================
  // CONSIDERACIONES PRESUPUESTARIAS
  // ===========================================

  const consideraciones = crearElemento(
    "div",

    "mt-5 space-y-2 border-t border-slate-200 pt-4",
  );

  consideraciones.append(
    crearElemento(
      "p",

      "text-xs text-slate-500",

      "El gasto proyectado incluye las remuneraciones docentes, las asesorías reconocidas y los montos asignados a diseño.",
    ),

    crearElemento(
      "p",

      "text-xs text-slate-500",

      "Los montos asignados a diseño no representan necesariamente desembolsos realizados.",
    ),

    crearElemento(
      "p",

      "text-xs text-slate-500",

      "El compromiso proyectado puede superar el 100 % cuando el gasto proyectado excede el presupuesto.",
    ),

    crearElemento(
      "p",

      "text-xs text-slate-500",

      "Los paneles semestrales utilizan una escala monetaria común. El consolidado general utiliza su propia escala.",
    ),

    crearElemento(
      "p",

      "text-xs text-slate-500",

      "El saldo presupuestario proyectado es independiente del saldo a favor de materiales académicos.",
    ),
  );

  contenedor.appendChild(consideraciones);
}

// =============================================
// FUNCION PRINCIPAL DE GRAFICOS
// =============================================

export function renderizarGraficosReporteCostos(
  reporte: ReporteCostosCiclo,
): void {
  // Composicion del gasto proyectado.

  renderizarGraficoComposicion(reporte);

  // Comparacion economica por ciclo.

  renderizarGraficoCostosCiclo(reporte);

  // Situacion de pagos a docentes y asesores.

  renderizarGraficoSituacionPagos(reporte);

  // Comparacion presupuestaria.

  renderizarGraficoPresupuesto(reporte);
}
