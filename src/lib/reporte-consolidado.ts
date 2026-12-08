import type {
  ReporteConsolidado,
  FiltrosReporteConsolidado,
  RespuestaReporteConsolidado,
  EstadoPresupuestarioConsolidado,
} from "../types/reporte-consolidado";

import {
  abrirModalConsolidado,
  cerrarModalConsolidado,
  inicializarModalConsolidado,
  type ModalConsolidado,
} from "./reporte-consolidado-modales";

import {
  formatearMoneda as formatearMonedaOriginal,
  solesACentimos,
} from "../utils/moneda";

// =============================================
// CONFIGURACION
// =============================================

const API = "/api/reportes/consolidado";

let reporteActual: ReporteConsolidado | null = null;

let controlador: AbortController | null = null;

let exportando = false;

const ESTADOS_PRESUPUESTARIOS: Record<
  EstadoPresupuestarioConsolidado,
  { etiqueta: string; clases: string }
> = {
  superavit: {
    etiqueta: "Superávit proyectado",
    clases: "bg-emerald-50 text-emerald-700",
  },

  equilibrado: {
    etiqueta: "Equilibrado",
    clases: "bg-blue-50 text-blue-700",
  },

  deficit: {
    etiqueta: "Déficit proyectado",
    clases: "bg-red-50 text-red-700",
  },

  incompleto: {
    etiqueta: "Información incompleta",
    clases: "bg-amber-50 text-amber-700",
  },

  sin_resultados: {
    etiqueta: "Sin resultados",
    clases: "bg-slate-100 text-slate-600",
  },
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

function selector(id: string): HTMLSelectElement {
  return elemento<HTMLSelectElement>(`rcf-${id}`);
}

function formatearMoneda(monto: string | null): string {
  return monto === null ? "—" : formatearMonedaOriginal(monto);
}

function formatearPorcentaje(porcentaje: number | null): string {
  return porcentaje === null ? "—" : `${porcentaje.toFixed(2)} %`;
}

function mostrarMensaje(mensaje: string, error = false): void {
  const contenedor = elemento("rcf-mensaje");

  contenedor.textContent = mensaje;

  contenedor.className = mensaje
    ? `rounded-lg border p-3 text-sm ${
        error
          ? "border-red-200 bg-red-50 text-red-700"
          : "border-blue-200 bg-blue-50 text-blue-700"
      }`
    : "hidden";
}

// =============================================
// FILTROS
// =============================================

function obtenerFiltros(): FiltrosReporteConsolidado {
  const filtros: FiltrosReporteConsolidado = {};

  const anio = selector("anio").value;

  const semestre = selector("semestre_id").value;

  if (anio) {
    filtros.anio = Number(anio);
  }

  if (semestre) {
    filtros.semestre_id = semestre;
  }

  return filtros;
}

function construirParametros(
  filtros: FiltrosReporteConsolidado,
): URLSearchParams {
  const parametros = new URLSearchParams();

  if (filtros.anio !== undefined) {
    parametros.set("anio", String(filtros.anio));
  }

  if (filtros.semestre_id) {
    parametros.set("semestre_id", filtros.semestre_id);
  }

  return parametros;
}

// =============================================
// CATALOGOS
// =============================================

interface OpcionFiltro {
  valor: string;
  etiqueta: string;
}

function cargarOpciones(campo: string, opciones: OpcionFiltro[]): void {
  const select = selector(campo);

  const anterior = select.value;

  select.replaceChildren(new Option("Todos", ""));

  for (const opcion of opciones) {
    select.add(new Option(opcion.etiqueta, opcion.valor));
  }

  select.value = opciones.some((opcion) => opcion.valor === anterior)
    ? anterior
    : "";
}

function actualizarSemestres(): void {
  if (!reporteActual) return;

  const anio = selector("anio").value;

  const semestres = reporteActual.catalogos.semestres.filter(
    (semestre) => !anio || semestre.codigo.startsWith(`${anio}-`),
  );

  cargarOpciones(
    "semestre_id",
    semestres.map((semestre) => ({
      valor: semestre.id,
      etiqueta: semestre.codigo,
    })),
  );
}

function renderizarCatalogos(reporte: ReporteConsolidado): void {
  cargarOpciones(
    "anio",
    reporte.catalogos.anios.map((anio) => ({
      valor: String(anio),
      etiqueta: String(anio),
    })),
  );

  actualizarSemestres();
}

// =============================================
// PERIODO CONSULTADO
// =============================================

function obtenerEtiquetaPeriodo(reporte: ReporteConsolidado): string {
  if (reporte.filtros.semestre_id) {
    return reporte.semestres[0]?.semestre_codigo ?? "Semestre seleccionado";
  }

  if (reporte.filtros.anio !== undefined) {
    return `Año ${reporte.filtros.anio}`;
  }

  return "Todos los periodos";
}

// =============================================
// INDICADORES FINANCIEROS
// =============================================

function renderizarIndicadores(reporte: ReporteConsolidado): void {
  const indicadores = reporte.indicadores;

  elemento("rcf-indicador-presupuesto").textContent = formatearMoneda(
    indicadores.presupuesto_asignado,
  );

  elemento("rcf-indicador-gasto").textContent = formatearMoneda(
    indicadores.gasto_proyectado,
  );

  const saldo = elemento("rcf-indicador-saldo");

  saldo.textContent = formatearMoneda(indicadores.saldo_presupuestario);

  saldo.className =
    "mt-2 text-xl font-semibold " +
    (indicadores.estado_presupuestario === "deficit"
      ? "text-red-700"
      : indicadores.estado_presupuestario === "superavit"
        ? "text-emerald-700"
        : "text-slate-800");

  const compromiso = elemento("rcf-indicador-compromiso");

  compromiso.textContent = formatearPorcentaje(
    indicadores.porcentaje_comprometido,
  );

  compromiso.className =
    "mt-2 text-xl font-semibold " +
    (indicadores.porcentaje_comprometido !== null &&
    indicadores.porcentaje_comprometido > 100
      ? "text-red-700"
      : "text-slate-800");

  elemento("rcf-periodo").textContent = obtenerEtiquetaPeriodo(reporte);
}

// =============================================
// ESTADO PRESUPUESTARIO
// =============================================

function renderizarEstado(reporte: ReporteConsolidado): void {
  const estado =
    ESTADOS_PRESUPUESTARIOS[reporte.indicadores.estado_presupuestario];

  const contenedor = elemento("rcf-estado-presupuestario");

  contenedor.textContent = estado.etiqueta;

  contenedor.className =
    "rounded-full px-3 py-1 text-xs font-medium " + estado.clases;
}

// =============================================
// ADVERTENCIAS
// =============================================

function renderizarAdvertencia(reporte: ReporteConsolidado): void {
  const contenedor = elemento("rcf-advertencia");

  const indicadores = reporte.indicadores;

  const mensajes: string[] = [];

  if (indicadores.cantidad_semestres === 0) {
    mensajes.push("No existen semestres para el periodo seleccionado.");
  } else {
    if (!indicadores.informacion_financiera_completa) {
      mensajes.push(
        "La información financiera registrada está incompleta. " +
          "Los importes no disponibles se muestran con un guion.",
      );
    }

    if (indicadores.cursos_sin_valorizar > 0) {
      mensajes.push(
        `${indicadores.cursos_sin_valorizar} curso(s) ` +
          "se encuentran pendientes de valorización.",
      );
    }
  }

  contenedor.textContent = mensajes.join(" ");

  contenedor.classList.toggle("hidden", mensajes.length === 0);
}

// =============================================
// COMPARACION PRESUPUESTARIA
// =============================================

function calcularAnchoBarra(monto: string | null, maximo: bigint): number {
  if (monto === null || maximo <= 0n) {
    return 0;
  }

  const centimos = solesACentimos(monto);

  if (centimos <= 0n) {
    return 0;
  }

  return Number((centimos * 10000n) / maximo) / 100;
}

function renderizarComparacion(reporte: ReporteConsolidado): void {
  const indicadores = reporte.indicadores;

  const presupuesto = indicadores.presupuesto_asignado;

  const gasto = indicadores.gasto_proyectado;

  const presupuestoCentimos =
    presupuesto === null ? 0n : solesACentimos(presupuesto);

  const gastoCentimos = gasto === null ? 0n : solesACentimos(gasto);

  const maximo =
    presupuestoCentimos > gastoCentimos ? presupuestoCentimos : gastoCentimos;

  elemento("rcf-grafico-presupuesto").textContent =
    formatearMoneda(presupuesto);

  elemento("rcf-grafico-gasto").textContent = formatearMoneda(gasto);

  elemento("rcf-barra-presupuesto").style.width =
    `${calcularAnchoBarra(presupuesto, maximo)}%`;

  const barraGasto = elemento("rcf-barra-gasto");

  barraGasto.style.width = `${calcularAnchoBarra(gasto, maximo)}%`;

  barraGasto.className =
    "h-full rounded-full transition-all duration-300 " +
    (indicadores.estado_presupuestario === "deficit"
      ? "bg-red-600"
      : "bg-teal-600");

  elemento("rcf-pista-presupuesto").setAttribute(
    "aria-label",
    `Presupuesto: ${formatearMoneda(presupuesto)}`,
  );

  elemento("rcf-pista-gasto").setAttribute(
    "aria-label",
    `Gasto proyectado: ${formatearMoneda(gasto)}`,
  );
}

// =============================================
// UTILIDADES DE TABLA
// =============================================

function crearCelda(
  contenido: string,
  clases = "px-4 py-3 text-left",
): HTMLTableCellElement {
  const celda = document.createElement("td");

  celda.className = clases;

  celda.textContent = contenido;

  return celda;
}

function mostrarTablaVacia(mensaje: string): void {
  const fila = document.createElement("tr");

  const celda = crearCelda(mensaje, "px-4 py-8 text-center text-slate-500");

  celda.colSpan = 5;

  fila.appendChild(celda);

  elemento("rcf-tabla").replaceChildren(fila);

  elemento("rcf-totales").replaceChildren();
}

// =============================================
// CONCEPTOS FINANCIEROS
// =============================================

type ConceptoFinanciero =
  "docentes" | "asesores" | "equipo_extras" | "disenadores_externos";

interface FilaFinanciera {
  concepto: ConceptoFinanciero;

  etiqueta: string;

  monto: string | null;

  desembolsado: string | null;

  pendiente: string | null;
}

function obtenerFilasFinancieras(
  reporte: ReporteConsolidado,
): FilaFinanciera[] {
  const indicadores = reporte.indicadores;

  return [
    {
      concepto: "docentes",

      etiqueta: "Remuneraciones docentes",

      monto: indicadores.pago_docentes,

      desembolsado: indicadores.desembolsado_docentes,

      pendiente: indicadores.pendiente_docentes,
    },
    {
      concepto: "asesores",

      etiqueta: "Pago a asesores",

      monto: indicadores.pago_asesores,

      desembolsado: indicadores.desembolsado_asesores,

      pendiente: indicadores.pendiente_asesores,
    },
    {
      concepto: "equipo_extras",

      etiqueta: "Equipo extras",

      monto: indicadores.equipo_extras,

      desembolsado: null,

      pendiente: null,
    },
    {
      concepto: "disenadores_externos",

      etiqueta: "Diseñadores externos",

      monto: indicadores.disenadores_externos,

      desembolsado: null,

      pendiente: null,
    },
  ];
}

// =============================================
// TABLA FINANCIERA
// =============================================

function renderizarTabla(reporte: ReporteConsolidado): void {
  const tabla = elemento("rcf-tabla");

  tabla.replaceChildren();

  if (reporte.indicadores.cantidad_semestres === 0) {
    mostrarTablaVacia("No existen resultados para el periodo seleccionado.");

    return;
  }

  for (const concepto of obtenerFilasFinancieras(reporte)) {
    const fila = document.createElement("tr");

    fila.className = "hover:bg-slate-50";

    fila.append(
      crearCelda(concepto.etiqueta, "px-4 py-3 font-medium text-slate-800"),

      crearCelda(formatearMoneda(concepto.monto), "px-4 py-3 text-right"),

      crearCelda(
        formatearMoneda(concepto.desembolsado),
        "px-4 py-3 text-right",
      ),

      crearCelda(formatearMoneda(concepto.pendiente), "px-4 py-3 text-right"),
    );

    const accion = document.createElement("td");

    accion.className = "px-4 py-3 text-center";

    const boton = document.createElement("button");

    boton.type = "button";

    boton.textContent = "Ver detalle";

    boton.dataset.concepto = concepto.concepto;

    boton.className =
      "text-xs font-medium text-blue-600 " +
      "hover:underline disabled:opacity-50";

    boton.addEventListener("click", () => {
      mostrarModal(concepto.concepto);
    });

    accion.appendChild(boton);

    fila.appendChild(accion);

    tabla.appendChild(fila);
  }

  renderizarTotales(reporte);
}

// =============================================
// TOTALES FINANCIEROS
// =============================================

function renderizarTotales(reporte: ReporteConsolidado): void {
  const indicadores = reporte.indicadores;

  const fila = document.createElement("tr");

  fila.append(
    crearCelda("TOTAL PROYECTADO"),

    crearCelda(
      formatearMoneda(indicadores.gasto_proyectado),
      "px-4 py-3 text-right",
    ),

    crearCelda(
      formatearMoneda(indicadores.total_desembolsado),
      "px-4 py-3 text-right",
    ),

    crearCelda(
      formatearMoneda(indicadores.total_pendiente),
      "px-4 py-3 text-right",
    ),

    crearCelda(""),
  );

  elemento("rcf-totales").replaceChildren(fila);
}

// =============================================
// LIMPIAR RESULTADOS
// =============================================

function limpiarResultados(): void {
  for (const campo of ["presupuesto", "gasto", "saldo", "compromiso"]) {
    elemento(`rcf-indicador-${campo}`).textContent = "—";
  }

  elemento("rcf-indicador-saldo").className =
    "mt-2 text-xl font-semibold text-slate-800";

  elemento("rcf-indicador-compromiso").className =
    "mt-2 text-xl font-semibold text-slate-800";

  elemento("rcf-periodo").textContent = "—";

  elemento("rcf-grafico-presupuesto").textContent = "—";

  elemento("rcf-grafico-gasto").textContent = "—";

  elemento("rcf-barra-presupuesto").style.width = "0%";

  elemento("rcf-barra-gasto").style.width = "0%";

  elemento("rcf-pista-presupuesto").setAttribute(
    "aria-label",
    "Presupuesto no disponible",
  );

  elemento("rcf-pista-gasto").setAttribute(
    "aria-label",
    "Gasto proyectado no disponible",
  );

  const estado = elemento("rcf-estado-presupuestario");

  estado.textContent = "—";

  estado.className =
    "rounded-full bg-slate-100 px-3 py-1 " +
    "text-xs font-medium text-slate-600";

  elemento("rcf-advertencia").textContent = "";

  elemento("rcf-advertencia").classList.add("hidden");
}

// =============================================
// ESTADO DE CARGA
// =============================================

function establecerCarga(cargando: boolean): void {
  const boton = elemento<HTMLButtonElement>("rcf-consultar");

  const bloqueado = cargando || exportando;

  boton.disabled = bloqueado;

  boton.textContent = cargando ? "Consultando..." : "Consultar";

  selector("anio").disabled = bloqueado;

  selector("semestre_id").disabled = bloqueado;

  elemento<HTMLButtonElement>("rcf-limpiar").disabled = bloqueado;

  elemento("rcf-contenedor").setAttribute("aria-busy", String(bloqueado));

  actualizarBotonesDetalle();

  actualizarBotonExportar();

  document
    .querySelectorAll<HTMLButtonElement>("#rcf-tabla button[data-concepto]")
    .forEach((botonDetalle) => {
      botonDetalle.disabled = bloqueado;
    });
}

// =============================================
// CONSULTAR REPORTE
// =============================================

async function consultarReporte(): Promise<void> {
  cerrarModalConsolidado();
  controlador?.abort();

  const solicitud = new AbortController();

  controlador = solicitud;

  const filtros = obtenerFiltros();

  const parametros = construirParametros(filtros);

  const url = parametros.size > 0 ? `${API}?${parametros.toString()}` : API;

  establecerCarga(true);

  limpiarResultados();

  mostrarTablaVacia("Consultando información...");

  mostrarMensaje("");

  try {
    const respuesta = await fetch(url, {
      method: "GET",
      cache: "no-store",
      credentials: "same-origin",
      signal: solicitud.signal,
    });

    const contenido = respuesta.headers.get("content-type") ?? "";

    if (!contenido.includes("application/json")) {
      throw new Error("El servidor devolvió una respuesta no válida.");
    }

    const datos = (await respuesta.json()) as RespuestaReporteConsolidado;

    if (!respuesta.ok || !datos.ok || !datos.reporte) {
      throw new Error(
        datos.mensaje || "No fue posible generar el Consolidado financiero.",
      );
    }

    if (solicitud.signal.aborted || controlador !== solicitud) {
      return;
    }

    reporteActual = datos.reporte;

    renderizarCatalogos(reporteActual);

    renderizarIndicadores(reporteActual);

    renderizarEstado(reporteActual);

    renderizarAdvertencia(reporteActual);

    renderizarComparacion(reporteActual);

    renderizarTabla(reporteActual);
  } catch (error) {
    if (solicitud.signal.aborted || controlador !== solicitud) {
      return;
    }

    reporteActual = null;

    limpiarResultados();

    mostrarTablaVacia("No fue posible cargar la información.");

    mostrarMensaje(
      error instanceof Error ? error.message : "Error al consultar el reporte.",
      true,
    );
  } finally {
    if (controlador === solicitud) {
      establecerCarga(false);
    }
  }
}

// =============================================
// LIMPIAR FILTROS
// =============================================

function limpiarFiltros(): void {
  selector("anio").value = "";

  selector("semestre_id").value = "";

  actualizarSemestres();

  void consultarReporte();
}

// =============================================
// CONTROL DE MODALES
// =============================================

function mostrarModal(tipo: ModalConsolidado): void {
  if (
    !reporteActual ||
    elemento("rcf-contenedor").getAttribute("aria-busy") === "true"
  ) {
    return;
  }

  try {
    abrirModalConsolidado(tipo, reporteActual);
  } catch (error) {
    mostrarMensaje(
      error instanceof Error
        ? error.message
        : "No fue posible mostrar el detalle.",
      true,
    );
  }
}

function actualizarBotonesDetalle(): void {
  const cargando =
    elemento("rcf-contenedor").getAttribute("aria-busy") === "true";

  const disponible =
    !cargando && reporteActual !== null && reporteActual.semestres.length > 0;

  for (const id of ["rcf-ver-semestres", "rcf-ver-ciclos"]) {
    elemento<HTMLButtonElement>(id).disabled = !disponible;
  }

  elemento<HTMLButtonElement>("rcf-ver-observaciones").disabled =
    cargando || reporteActual === null;
}

// =============================================
// EXPORTACION EXCEL
// =============================================

function actualizarBotonExportar(): void {
  const boton = elemento<HTMLButtonElement>("rcf-exportar");

  boton.disabled =
    exportando ||
    !reporteActual ||
    reporteActual.semestres.length === 0 ||
    elemento("rcf-contenedor").getAttribute("aria-busy") === "true";

  boton.textContent = exportando ? "Generando Excel..." : "Exportar Excel";
}

async function ejecutarExportacion(): Promise<void> {
  if (
    exportando ||
    !reporteActual ||
    reporteActual.semestres.length === 0 ||
    elemento("rcf-contenedor").getAttribute("aria-busy") === "true"
  ) {
    return;
  }

  const reporte = reporteActual;

  exportando = true;

  establecerCarga(false);

  mostrarMensaje("Preparando archivo Excel...");

  try {
    const { exportarReporteConsolidado } =
      await import("./exportar-reporte-consolidado");

    await exportarReporteConsolidado(reporte);

    mostrarMensaje("Archivo Excel generado correctamente.");
  } catch (error) {
    mostrarMensaje(
      error instanceof Error
        ? error.message
        : "No fue posible generar el archivo Excel.",
      true,
    );
  } finally {
    exportando = false;

    establecerCarga(false);
  }
}

// =============================================
// INICIALIZAR REPORTE
// =============================================

export function inicializarReporteConsolidado(): void {
  const contenedor = document.getElementById("rcf-contenedor");

  if (!contenedor) return;

  if (contenedor.dataset.inicializado === "true") {
    return;
  }

  contenedor.dataset.inicializado = "true";
  inicializarModalConsolidado();

  elemento("rcf-exportar").addEventListener(
    "click",
    () => void ejecutarExportacion(),
  );

  elemento("rcf-ver-semestres").addEventListener("click", () =>
    mostrarModal("semestres"),
  );

  elemento("rcf-ver-ciclos").addEventListener("click", () =>
    mostrarModal("ciclos"),
  );

  elemento("rcf-ver-observaciones").addEventListener("click", () =>
    mostrarModal("observaciones"),
  );

  elemento("rcf-consultar").addEventListener(
    "click",
    () => void consultarReporte(),
  );

  elemento("rcf-limpiar").addEventListener("click", limpiarFiltros);

  selector("anio").addEventListener("change", actualizarSemestres);

  void consultarReporte();
}
