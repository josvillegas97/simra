import type {
  ReporteDisenadores,
  FiltrosReporteDisenadores,
  RespuestaReporteDisenadores,
  DetalleReporteDisenadores,
} from "../types/reporte-disenadores";

import {
  ETIQUETAS_ESTADO_CONFIGURACION_EQUIPO,
  type DetalleMontoEquipoDiseno,
} from "../types/monto-equipo-diseno";

import { calcularDiferenciaMontoEquipoDiseno } from "../utils/montos-equipos-diseno";

// =============================================
// CONFIGURACION
// =============================================

const API = "/api/reportes/disenadores";

let reporteActual: ReporteDisenadores | null = null;

let controlador: AbortController | null = null;

let controladorDetalle: AbortController | null = null;

let exportando = false;

const formatoMoneda = new Intl.NumberFormat("es-PE", {
  style: "currency",
  currency: "PEN",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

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
  return elemento<HTMLSelectElement>(`rpd-${id}`);
}

function formatearMoneda(monto: string | null): string {
  if (monto === null) {
    return "—";
  }

  return formatoMoneda.format(Number(monto));
}

function mostrarMensaje(mensaje: string, error = false): void {
  const contenedor = elemento("rpd-mensaje");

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

function obtenerFiltros(): FiltrosReporteDisenadores {
  const filtros: FiltrosReporteDisenadores = {};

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
  filtros: FiltrosReporteDisenadores,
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

function renderizarCatalogos(reporte: ReporteDisenadores): void {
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
// INDICADORES ECONOMICOS
// =============================================

function renderizarIndicadores(reporte: ReporteDisenadores): void {
  const indicadores = reporte.indicadores;

  elemento("rpd-indicador-extras").textContent = formatearMoneda(
    indicadores.equipo_extras,
  );

  elemento("rpd-indicador-externos").textContent = formatearMoneda(
    indicadores.disenadores_externos,
  );

  elemento("rpd-indicador-total").textContent = formatearMoneda(
    indicadores.monto_total,
  );

  elemento("rpd-total-semestres").textContent =
    `${indicadores.total_semestres} semestres`;
}

// =============================================
// ADVERTENCIAS ECONOMICAS
// =============================================

function renderizarAdvertencia(reporte: ReporteDisenadores): void {
  const advertencia = elemento("rpd-advertencia");

  const indicadores = reporte.indicadores;

  if (indicadores.configuracion_completa || indicadores.total_semestres === 0) {
    advertencia.textContent = "";

    advertencia.classList.add("hidden");

    return;
  }

  const incompletos =
    indicadores.semestres_configuracion_parcial +
    indicadores.semestres_sin_configurar;

  advertencia.textContent =
    `${incompletos} semestre(s) presentan configuración incompleta. ` +
    `Monto registrado: ${formatearMoneda(indicadores.monto_registrado)}. ` +
    "El total definitivo todavía no está disponible.";

  advertencia.classList.remove("hidden");
}

// =============================================
// BARRA DE DISTRIBUCION
// =============================================

function renderizarDistribucion(reporte: ReporteDisenadores): void {
  const extras = reporte.indicadores.porcentaje_equipo_extras;

  const externos = reporte.indicadores.porcentaje_disenadores_externos;

  elemento("rpd-porcentaje-extras").textContent =
    extras === null ? "—" : `${extras.toFixed(2)} %`;

  elemento("rpd-porcentaje-externos").textContent =
    externos === null ? "—" : `${externos.toFixed(2)} %`;

  elemento("rpd-barra-extras").style.width = `${extras ?? 0}%`;

  elemento("rpd-barra-externos").style.width = `${externos ?? 0}%`;

  elemento("rpd-barra-distribucion").setAttribute(
    "aria-label",
    extras === null || externos === null
      ? "Distribución no disponible"
      : `Equipo extras ${extras} por ciento. ` +
          `Diseñadores externos ${externos} por ciento.`,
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

  celda.colSpan = 6;

  fila.appendChild(celda);

  elemento("rpd-tabla").replaceChildren(fila);

  elemento("rpd-totales").replaceChildren();
}

// =============================================
// TABLA PRINCIPAL
// =============================================

function renderizarTabla(reporte: ReporteDisenadores): void {
  const tabla = elemento("rpd-tabla");

  tabla.replaceChildren();

  if (reporte.semestres.length === 0) {
    mostrarTablaVacia("No existen semestres para los filtros seleccionados.");

    return;
  }

  for (const semestre of reporte.semestres) {
    const fila = document.createElement("tr");

    fila.className = "hover:bg-slate-50";

    fila.append(
      crearCelda(
        semestre.semestre_codigo,
        "px-4 py-3 font-medium text-slate-800",
      ),

      crearCelda(
        formatearMoneda(semestre.equipo_extras),
        "px-4 py-3 text-right",
      ),

      crearCelda(
        formatearMoneda(semestre.disenadores_externos),
        "px-4 py-3 text-right",
      ),

      crearCelda(
        formatearMoneda(semestre.monto_total),
        "px-4 py-3 text-right font-medium",
      ),
    );

    const estado = document.createElement("td");

    estado.className = "px-4 py-3 text-center";

    const etiqueta = document.createElement("span");

    etiqueta.textContent =
      ETIQUETAS_ESTADO_CONFIGURACION_EQUIPO[semestre.estado];

    const colores = {
      configurado: "bg-emerald-50 text-emerald-700",

      configuracion_parcial: "bg-amber-50 text-amber-700",

      sin_configurar: "bg-slate-100 text-slate-600",
    };

    etiqueta.className =
      "rounded-full px-2 py-1 text-xs font-medium " + colores[semestre.estado];

    estado.appendChild(etiqueta);

    fila.appendChild(estado);

    const accion = document.createElement("td");

    accion.className = "px-4 py-3 text-center";

    const boton = document.createElement("button");

    boton.type = "button";

    boton.textContent = "Ver detalle";

    boton.dataset.semestreId = semestre.semestre_id;

    boton.className =
      "text-xs font-medium text-blue-600 " +
      "hover:underline disabled:opacity-50";

    boton.addEventListener("click", () => {
      void abrirDetalleSemestre(semestre.semestre_id);
    });

    accion.appendChild(boton);

    fila.appendChild(accion);

    tabla.appendChild(fila);
  }

  renderizarTotales(reporte);
}

// =============================================
// TOTALES
// =============================================

function renderizarTotales(reporte: ReporteDisenadores): void {
  const indicadores = reporte.indicadores;

  const fila = document.createElement("tr");

  fila.append(
    crearCelda("TOTAL"),

    crearCelda(
      formatearMoneda(indicadores.equipo_extras),
      "px-4 py-3 text-right",
    ),

    crearCelda(
      formatearMoneda(indicadores.disenadores_externos),
      "px-4 py-3 text-right",
    ),

    crearCelda(
      formatearMoneda(indicadores.monto_total),
      "px-4 py-3 text-right",
    ),

    crearCelda(""),

    crearCelda(""),
  );

  elemento("rpd-totales").replaceChildren(fila);
}

// =============================================
// LIMPIAR RESULTADOS
// =============================================

function limpiarResultados(): void {
  for (const campo of ["extras", "externos", "total"]) {
    elemento(`rpd-indicador-${campo}`).textContent = "—";
  }

  elemento("rpd-total-semestres").textContent = "—";

  elemento("rpd-porcentaje-extras").textContent = "—";

  elemento("rpd-porcentaje-externos").textContent = "—";

  elemento("rpd-barra-extras").style.width = "0%";

  elemento("rpd-barra-externos").style.width = "0%";

  elemento("rpd-barra-distribucion").setAttribute(
    "aria-label",
    "Distribución no disponible",
  );

  elemento("rpd-advertencia").textContent = "";

  elemento("rpd-advertencia").classList.add("hidden");
}

// =============================================
// ESTADO DE CARGA
// =============================================

function establecerCarga(cargando: boolean): void {
  const boton = elemento<HTMLButtonElement>("rpd-consultar");

  const bloqueado = cargando || exportando;

  boton.disabled = bloqueado;

  boton.textContent = cargando ? "Consultando..." : "Consultar";

  selector("anio").disabled = bloqueado;

  selector("semestre_id").disabled = bloqueado;

  elemento<HTMLButtonElement>("rpd-limpiar").disabled = bloqueado;

  elemento("rpd-contenedor").setAttribute("aria-busy", String(bloqueado));

  actualizarBotonExportar();
}

// =============================================
// CONSULTAR REPORTE
// =============================================

async function consultarReporte(): Promise<void> {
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

    const datos = (await respuesta.json()) as RespuestaReporteDisenadores;

    if (!respuesta.ok || !datos.ok || !datos.reporte) {
      throw new Error(datos.mensaje || "No fue posible generar el reporte.");
    }

    if (solicitud.signal.aborted || controlador !== solicitud) {
      return;
    }

    reporteActual = datos.reporte;

    renderizarCatalogos(reporteActual);

    renderizarIndicadores(reporteActual);

    renderizarAdvertencia(reporteActual);

    renderizarDistribucion(reporteActual);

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
// MODAL DE DETALLE SEMESTRAL
// =============================================

function obtenerModalDetalle(): HTMLDialogElement {
  return elemento<HTMLDialogElement>("rpd-modal-detalle");
}

function cerrarModalDetalle(): void {
  controladorDetalle?.abort();

  controladorDetalle = null;

  obtenerModalDetalle().close();
}

function formatearFechaHistorial(fecha: string): string {
  const valor = new Date(fecha);

  if (Number.isNaN(valor.getTime())) {
    return fecha;
  }

  return new Intl.DateTimeFormat("es-PE", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Lima",
  }).format(valor);
}

// =============================================
// RENDERIZAR HISTORIAL
// =============================================

function renderizarHistorial(
  tablaId: string,
  detalle: DetalleMontoEquipoDiseno | null,
): void {
  const tabla = elemento(tablaId);

  tabla.replaceChildren();

  if (!detalle || detalle.historial.length === 0) {
    const fila = document.createElement("tr");

    const celda = crearCelda(
      detalle
        ? "No existen modificaciones registradas."
        : "Concepto pendiente de configuración.",
      "p-4 text-center text-slate-500",
    );

    celda.colSpan = 6;

    fila.appendChild(celda);

    tabla.appendChild(fila);

    return;
  }

  for (const registro of detalle.historial) {
    const fila = document.createElement("tr");

    fila.className = "hover:bg-slate-50";

    const diferencia =
      registro.monto_anterior === null
        ? null
        : calcularDiferenciaMontoEquipoDiseno(
            registro.monto_anterior,
            registro.monto_nuevo,
          );

    let claseVariacion = "p-3 text-right whitespace-nowrap";

    if (diferencia !== null) {
      if (Number(diferencia) > 0) {
        claseVariacion += " text-emerald-700";
      } else if (Number(diferencia) < 0) {
        claseVariacion += " text-red-700";
      }
    }

    fila.append(
      crearCelda(
        formatearFechaHistorial(registro.created_at),
        "p-3 whitespace-nowrap",
      ),

      crearCelda(
        registro.tipo_operacion === "creacion" ? "Creación" : "Ajuste",
        "p-3",
      ),

      crearCelda(
        formatearMoneda(registro.monto_anterior),
        "p-3 text-right whitespace-nowrap",
      ),

      crearCelda(
        formatearMoneda(registro.monto_nuevo),
        "p-3 text-right whitespace-nowrap",
      ),

      crearCelda(formatearMoneda(diferencia), claseVariacion),

      crearCelda(
        registro.observacion,
        "p-3 min-w-48 whitespace-normal break-words",
      ),
    );

    tabla.appendChild(fila);
  }
}

// =============================================
// RENDERIZAR DETALLE SEMESTRAL
// =============================================

function renderizarDetalle(detalle: DetalleReporteDisenadores): void {
  const semestre = detalle.semestre;

  elemento("rpd-modal-titulo").textContent =
    `Semestre ${semestre.semestre_codigo}`;

  elemento("rpd-modal-subtitulo").textContent =
    ETIQUETAS_ESTADO_CONFIGURACION_EQUIPO[semestre.estado];

  elemento("rpd-modal-extras").textContent = formatearMoneda(
    semestre.equipo_extras,
  );

  elemento("rpd-modal-externos").textContent = formatearMoneda(
    semestre.disenadores_externos,
  );

  elemento("rpd-modal-total").textContent = formatearMoneda(
    semestre.monto_total,
  );

  renderizarHistorial("rpd-modal-historial-extras", detalle.equipo_extras);

  renderizarHistorial(
    "rpd-modal-historial-externos",
    detalle.disenadores_externos,
  );

  elemento("rpd-modal-mensaje").textContent = "";

  elemento("rpd-modal-mensaje").className = "hidden";

  elemento("rpd-modal-contenido").classList.remove("hidden");
}

// =============================================
// CONSULTAR DETALLE
// =============================================

async function abrirDetalleSemestre(semestreId: string): Promise<void> {
  if (!reporteActual) return;

  const reporte = reporteActual;

  const semestreOriginal = reporte.semestres.find(
    (semestre) => semestre.semestre_id === semestreId,
  );

  if (!semestreOriginal) return;

  controladorDetalle?.abort();

  const solicitud = new AbortController();

  controladorDetalle = solicitud;

  const modal = obtenerModalDetalle();

  const parametros = construirParametros({
    ...reporte.filtros,
    semestre_id: semestreId,
  });

  parametros.set("detalle", "1");

  elemento("rpd-modal-titulo").textContent = "Detalle semestral";

  elemento("rpd-modal-subtitulo").textContent = "";

  const mensaje = elemento("rpd-modal-mensaje");

  mensaje.className = "text-sm text-slate-500";

  mensaje.textContent = "Consultando historial...";

  elemento("rpd-modal-contenido").classList.add("hidden");

  if (!modal.open) {
    modal.showModal();
  }

  try {
    const respuesta = await fetch(`${API}?${parametros.toString()}`, {
      method: "GET",
      cache: "no-store",
      credentials: "same-origin",
      signal: solicitud.signal,
    });

    const contenido = respuesta.headers.get("content-type") ?? "";

    if (!contenido.includes("application/json")) {
      throw new Error("El servidor devolvió una respuesta no válida.");
    }

    const datos = (await respuesta.json()) as RespuestaReporteDisenadores;

    if (!respuesta.ok || !datos.ok || !datos.detalle) {
      throw new Error(
        datos.mensaje || "No fue posible consultar el historial.",
      );
    }

    if (
      solicitud.signal.aborted ||
      controladorDetalle !== solicitud ||
      !modal.open
    ) {
      return;
    }

    const semestre = datos.detalle.semestre;

    if (
      reporteActual !== reporte ||
      semestre.semestre_id !== semestreId ||
      semestre.equipo_extras !== semestreOriginal.equipo_extras ||
      semestre.disenadores_externos !== semestreOriginal.disenadores_externos ||
      semestre.registro_equipo_extras?.id !==
        semestreOriginal.registro_equipo_extras?.id ||
      semestre.registro_disenadores_externos?.id !==
        semestreOriginal.registro_disenadores_externos?.id ||
      semestre.registro_equipo_extras?.updated_at !==
        semestreOriginal.registro_equipo_extras?.updated_at ||
      semestre.registro_disenadores_externos?.updated_at !==
        semestreOriginal.registro_disenadores_externos?.updated_at
    ) {
      throw new Error(
        "La información cambió. Cierre el detalle y actualice el reporte.",
      );
    }

    renderizarDetalle(datos.detalle);
  } catch (error) {
    if (
      solicitud.signal.aborted ||
      controladorDetalle !== solicitud ||
      !modal.open
    ) {
      return;
    }

    mensaje.className =
      "rounded-lg border border-red-200 bg-red-50 " +
      "p-3 text-sm text-red-700";

    mensaje.textContent =
      error instanceof Error
        ? error.message
        : "No fue posible consultar el detalle.";
  }
}

// =============================================
// INICIALIZAR MODAL
// =============================================

function inicializarModalDetalle(): void {
  const modal = obtenerModalDetalle();

  elemento("rpd-modal-cerrar").addEventListener("click", cerrarModalDetalle);

  elemento("rpd-modal-cerrar-inferior").addEventListener(
    "click",
    cerrarModalDetalle,
  );

  modal.addEventListener("close", () => {
    controladorDetalle?.abort();

    controladorDetalle = null;
  });
}

// =============================================
// EXPORTACION EXCEL
// =============================================

function actualizarBotonExportar(): void {
  const boton = elemento<HTMLButtonElement>("rpd-exportar");

  boton.disabled =
    exportando ||
    !reporteActual ||
    reporteActual.semestres.length === 0 ||
    elemento("rpd-contenedor").getAttribute("aria-busy") === "true";

  boton.textContent = exportando ? "Generando Excel..." : "Exportar Excel";
}

async function ejecutarExportacion(): Promise<void> {
  if (
    exportando ||
    !reporteActual ||
    reporteActual.semestres.length === 0 ||
    elemento("rpd-contenedor").getAttribute("aria-busy") === "true"
  ) {
    return;
  }

  const reporte = reporteActual;

  exportando = true;

  establecerCarga(false);

  mostrarMensaje("Preparando archivo Excel...");

  try {
    const detalles: DetalleReporteDisenadores[] = [];

    for (const semestre of reporte.semestres) {
      const parametros = construirParametros({
        ...reporte.filtros,
        semestre_id: semestre.semestre_id,
      });

      parametros.set("detalle", "1");

      const respuesta = await fetch(`${API}?${parametros.toString()}`, {
        method: "GET",
        cache: "no-store",
        credentials: "same-origin",
      });

      const contenido = respuesta.headers.get("content-type") ?? "";

      if (!contenido.includes("application/json")) {
        throw new Error("El servidor devolvió una respuesta no válida.");
      }

      const datos = (await respuesta.json()) as RespuestaReporteDisenadores;

      if (!respuesta.ok || !datos.ok || !datos.detalle) {
        throw new Error(
          datos.mensaje || "No fue posible recuperar el historial.",
        );
      }

      detalles.push(datos.detalle);
    }

    const { exportarReporteDisenadores } =
      await import("./exportar-reporte-disenadores");

    if (reporteActual !== reporte) {
      throw new Error("La consulta cambió. Vuelva a exportar el reporte.");
    }

    await exportarReporteDisenadores(reporte, detalles);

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

export function inicializarReporteDisenadores(): void {
  const contenedor = document.getElementById("rpd-contenedor");

  if (!contenedor) return;

  if (contenedor.dataset.inicializado === "true") {
    return;
  }

  contenedor.dataset.inicializado = "true";
  inicializarModalDetalle();

  elemento("rpd-exportar").addEventListener(
    "click",
    () => void ejecutarExportacion(),
  );

  elemento("rpd-consultar").addEventListener(
    "click",
    () => void consultarReporte(),
  );

  elemento("rpd-limpiar").addEventListener("click", limpiarFiltros);

  selector("anio").addEventListener("change", actualizarSemestres);

  void consultarReporte();
}
