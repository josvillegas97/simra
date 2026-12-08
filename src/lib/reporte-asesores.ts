import type {
  ReporteAsesores,
  FiltrosReporteAsesores,
  RespuestaReporteAsesores,
  DetalleReporteAsesor,
} from "../types/reporte-asesores";

// =============================================
// CONFIGURACION
// =============================================

const API = "/api/reportes/asesores";

const CAMPOS_FILTROS = [
  "anio",
  "semestre_id",
  "facultad_id",
  "escuela_id",
  "asesor_id",
  "estado_pago",
] as const;

let reporteActual: ReporteAsesores | null = null;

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
  return elemento<HTMLSelectElement>(`rpa-${id}`);
}

function formatearMoneda(monto: string): string {
  return formatoMoneda.format(Number(monto));
}

function mostrarMensaje(mensaje: string, error = false): void {
  const contenedor = elemento("rpa-mensaje");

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

function obtenerFiltros(): FiltrosReporteAsesores {
  const filtros: FiltrosReporteAsesores = {};

  const anio = selector("anio").value;

  if (anio) {
    filtros.anio = Number(anio);
  }

  const campos = [
    "semestre_id",
    "facultad_id",
    "escuela_id",
    "asesor_id",
  ] as const;

  for (const campo of campos) {
    const valor = selector(campo).value;

    if (valor) {
      filtros[campo] = valor;
    }
  }

  const estado = selector("estado_pago").value;

  switch (estado) {
    case "sin_desembolso":
    case "parcial":
    case "pagado":
    case "sin_importe":
      filtros.estado_pago = estado;
      break;
  }

  return filtros;
}

function construirParametros(filtros: FiltrosReporteAsesores): URLSearchParams {
  const parametros = new URLSearchParams();

  for (const [clave, valor] of Object.entries(filtros)) {
    if (valor !== undefined && valor !== "" && valor !== "todos") {
      parametros.set(clave, String(valor));
    }
  }

  return parametros;
}

// =============================================
// CARGAR OPCIONES DE FILTROS
// =============================================

interface OpcionFiltro {
  valor: string;
  etiqueta: string;
}

function cargarOpciones(
  campo: string,
  opciones: OpcionFiltro[],
  etiquetaGeneral = "Todos",
): void {
  const select = selector(campo);

  const anterior = select.value;

  select.replaceChildren(new Option(etiquetaGeneral, ""));

  for (const opcion of opciones) {
    select.add(new Option(opcion.etiqueta, opcion.valor));
  }

  const existe = opciones.some((opcion) => opcion.valor === anterior);

  select.value = existe ? anterior : "";
}

// =============================================
// FILTROS DEPENDIENTES
// =============================================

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

function actualizarEscuelas(): void {
  if (!reporteActual) return;

  const facultad = selector("facultad_id").value;

  const escuelas = reporteActual.catalogos.escuelas.filter(
    (escuela) => !facultad || escuela.facultad_id === facultad,
  );

  cargarOpciones(
    "escuela_id",
    escuelas.map((escuela) => ({
      valor: escuela.id,
      etiqueta: escuela.nombre,
    })),
    "Todas",
  );
}

// =============================================
// CARGAR CATALOGOS
// =============================================

function renderizarCatalogos(reporte: ReporteAsesores): void {
  cargarOpciones(
    "anio",
    reporte.catalogos.anios.map((anio) => ({
      valor: String(anio),
      etiqueta: String(anio),
    })),
  );

  cargarOpciones(
    "facultad_id",
    reporte.catalogos.facultades.map((facultad) => ({
      valor: facultad.id,
      etiqueta: facultad.nombre,
    })),
    "Todas",
  );

  cargarOpciones(
    "asesor_id",
    reporte.catalogos.asesores.map((asesor) => ({
      valor: asesor.id,
      etiqueta: asesor.activo
        ? asesor.nombre_completo
        : `${asesor.nombre_completo} (Inactivo)`,
    })),
  );

  cargarOpciones("estado_pago", [
    {
      valor: "sin_desembolso",
      etiqueta: "Sin desembolso",
    },
    {
      valor: "parcial",
      etiqueta: "Pago parcial",
    },
    {
      valor: "pagado",
      etiqueta: "Pagado",
    },
    {
      valor: "sin_importe",
      etiqueta: "Sin importe",
    },
  ]);

  actualizarSemestres();

  actualizarEscuelas();
}

// =============================================
// INDICADORES ECONOMICOS
// =============================================

function renderizarIndicadores(reporte: ReporteAsesores): void {
  const indicadores = reporte.indicadores;

  elemento("rpa-indicador-servicios").textContent = String(
    indicadores.total_servicios,
  );

  elemento("rpa-indicador-reconocido").textContent = formatearMoneda(
    indicadores.monto_total,
  );

  elemento("rpa-indicador-desembolsado").textContent = formatearMoneda(
    indicadores.monto_desembolsado,
  );

  elemento("rpa-indicador-pendiente").textContent = formatearMoneda(
    indicadores.saldo_pendiente,
  );

  elemento("rpa-total-asesores").textContent =
    `${indicadores.total_asesores} asesores`;
}

// =============================================
// BARRA DE AVANCE
// =============================================

function renderizarAvance(reporte: ReporteAsesores): void {
  const porcentaje = reporte.porcentaje_desembolsado;

  elemento("rpa-porcentaje").textContent =
    porcentaje === null ? "—" : `${porcentaje.toFixed(2)} %`;

  elemento("rpa-barra-desembolsado").style.width = `${porcentaje ?? 0}%`;

  elemento("rpa-barra-pendiente").style.width =
    `${porcentaje === null ? 0 : 100 - porcentaje}%`;

  elemento("rpa-barra-avance").setAttribute(
    "aria-label",
    porcentaje === null
      ? "Avance de pagos no disponible"
      : `Desembolsado ${porcentaje.toFixed(2)} por ciento`,
  );
}

// =============================================
// TABLA PRINCIPAL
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
  const tabla = elemento("rpa-tabla");

  const fila = document.createElement("tr");

  const celda = crearCelda(mensaje, "px-4 py-8 text-center text-slate-500");

  celda.colSpan = 6;

  fila.appendChild(celda);

  tabla.replaceChildren(fila);

  elemento("rpa-totales").replaceChildren();
}

function renderizarTabla(reporte: ReporteAsesores): void {
  const tabla = elemento("rpa-tabla");

  tabla.replaceChildren();

  if (reporte.consolidado_asesores.length === 0) {
    mostrarTablaVacia("No existen servicios para los filtros seleccionados.");

    return;
  }

  for (const asesor of reporte.consolidado_asesores) {
    const fila = document.createElement("tr");

    fila.className = "hover:bg-slate-50";

    fila.append(
      crearCelda(asesor.asesor_nombre, "px-4 py-3 font-medium text-slate-800"),

      crearCelda(String(asesor.total_servicios), "px-4 py-3 text-center"),

      crearCelda(formatearMoneda(asesor.monto_total), "px-4 py-3 text-right"),

      crearCelda(
        formatearMoneda(asesor.monto_desembolsado),
        "px-4 py-3 text-right text-emerald-700",
      ),

      crearCelda(
        formatearMoneda(asesor.saldo_pendiente),
        "px-4 py-3 text-right text-amber-700",
      ),
    );

    const accion = document.createElement("td");

    accion.className = "px-4 py-3 text-center";

    const boton = document.createElement("button");

    boton.type = "button";

    boton.textContent = "Ver detalle";

    boton.dataset.asesorId = asesor.asesor_id;

    boton.className =
      "text-xs font-medium text-blue-600 " +
      "hover:underline disabled:opacity-50";

    boton.addEventListener("click", () => {
      void abrirDetalleAsesor(asesor.asesor_id);
    });

    accion.appendChild(boton);

    fila.appendChild(accion);

    tabla.appendChild(fila);
  }

  renderizarTotales(reporte);
}

// =============================================
// TOTALES DE TABLA
// =============================================

function renderizarTotales(reporte: ReporteAsesores): void {
  const indicadores = reporte.indicadores;

  const fila = document.createElement("tr");

  fila.append(
    crearCelda("TOTAL"),

    crearCelda(String(indicadores.total_servicios), "px-4 py-3 text-center"),

    crearCelda(
      formatearMoneda(indicadores.monto_total),
      "px-4 py-3 text-right",
    ),

    crearCelda(
      formatearMoneda(indicadores.monto_desembolsado),
      "px-4 py-3 text-right text-emerald-700",
    ),

    crearCelda(
      formatearMoneda(indicadores.saldo_pendiente),
      "px-4 py-3 text-right text-amber-700",
    ),

    crearCelda(""),
  );

  elemento("rpa-totales").replaceChildren(fila);
}

// =============================================
// LIMPIAR RESULTADOS
// =============================================

function limpiarResultados(): void {
  for (const campo of [
    "servicios",
    "reconocido",
    "desembolsado",
    "pendiente",
  ]) {
    elemento(`rpa-indicador-${campo}`).textContent = "—";
  }

  elemento("rpa-porcentaje").textContent = "—";

  elemento("rpa-total-asesores").textContent = "—";

  elemento("rpa-barra-desembolsado").style.width = "0%";

  elemento("rpa-barra-pendiente").style.width = "0%";

  elemento("rpa-barra-avance").setAttribute(
    "aria-label",
    "Avance de pagos no disponible",
  );
}

// =============================================
// ESTADO DE CARGA
// =============================================

function establecerCarga(cargando: boolean): void {
  const boton = elemento<HTMLButtonElement>("rpa-consultar");

  boton.disabled = cargando;

  boton.textContent = cargando ? "Consultando..." : "Consultar";

  elemento("rpa-contenedor").setAttribute("aria-busy", String(cargando));

  actualizarBotonExportar();
}

// =============================================
// CONSULTAR API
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

    const datos = (await respuesta.json()) as RespuestaReporteAsesores;

    if (!respuesta.ok || !datos.ok || !datos.reporte) {
      throw new Error(datos.mensaje || "No fue posible generar el reporte.");
    }

    if (solicitud.signal.aborted) return;

    reporteActual = datos.reporte;

    renderizarCatalogos(reporteActual);

    renderizarIndicadores(reporteActual);

    renderizarAvance(reporteActual);

    renderizarTabla(reporteActual);
  } catch (error) {
    if (solicitud.signal.aborted) return;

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
  for (const campo of CAMPOS_FILTROS) {
    selector(campo).value = "";
  }

  actualizarSemestres();

  actualizarEscuelas();

  void consultarReporte();
}

// =============================================
// MODAL DE DETALLE DEL ASESOR
// =============================================

function obtenerModalDetalle(): HTMLDialogElement {
  return elemento<HTMLDialogElement>("rpa-modal-detalle");
}

function cerrarModalDetalle(): void {
  controladorDetalle?.abort();

  controladorDetalle = null;

  obtenerModalDetalle().close();
}

function formatearFechaDetalle(fecha: string): string {
  const partes = fecha.slice(0, 10).split("-");

  return partes.length === 3 ? `${partes[2]}/${partes[1]}/${partes[0]}` : fecha;
}

function crearFilaDetalle(
  valores: string[],
  columnasNumericas: number[] = [],
): HTMLTableRowElement {
  const fila = document.createElement("tr");

  fila.className = "hover:bg-slate-50";

  valores.forEach((valor, indice) => {
    fila.appendChild(
      crearCelda(
        valor,
        columnasNumericas.includes(indice) ? "p-3 text-right" : "p-3 text-left",
      ),
    );
  });

  return fila;
}

function mostrarDetalleVacio(
  tabla: HTMLElement,
  columnas: number,
  mensaje: string,
): void {
  const fila = document.createElement("tr");

  const celda = crearCelda(mensaje, "p-4 text-center text-slate-500");

  celda.colSpan = columnas;

  fila.appendChild(celda);

  tabla.replaceChildren(fila);
}

// =============================================
// RENDERIZAR DETALLE
// =============================================

function renderizarDetalleAsesor(detalle: DetalleReporteAsesor): void {
  const asesor = detalle.asesor;

  elemento("rpa-modal-titulo").textContent = asesor.asesor_nombre;

  elemento("rpa-modal-subtitulo").textContent =
    `${asesor.total_servicios} servicios de asesoría`;

  elemento("rpa-modal-reconocido").textContent = formatearMoneda(
    asesor.monto_total,
  );

  elemento("rpa-modal-desembolsado").textContent = formatearMoneda(
    asesor.monto_desembolsado,
  );

  elemento("rpa-modal-pendiente").textContent = formatearMoneda(
    asesor.saldo_pendiente,
  );

  // SERVICIOS

  const tablaServicios = elemento("rpa-modal-servicios");

  tablaServicios.replaceChildren();

  for (const servicio of detalle.servicios) {
    tablaServicios.appendChild(
      crearFilaDetalle(
        [
          servicio.semestre_codigo,

          servicio.escuela_nombre,

          servicio.modalidad === "curso" ? "Curso" : "Sesión",

          String(servicio.cantidad),

          formatearMoneda(servicio.monto_unitario),

          formatearMoneda(servicio.monto_total),

          formatearMoneda(servicio.monto_desembolsado),

          formatearMoneda(servicio.saldo_pendiente),
        ],
        [3, 4, 5, 6, 7],
      ),
    );
  }

  if (detalle.servicios.length === 0) {
    mostrarDetalleVacio(tablaServicios, 8, "No existen servicios registrados.");
  }

  // DESEMBOLSOS

  const tablaDesembolsos = elemento("rpa-modal-desembolsos");

  tablaDesembolsos.replaceChildren();

  for (const desembolso of detalle.desembolsos) {
    tablaDesembolsos.appendChild(
      crearFilaDetalle(
        [
          formatearFechaDetalle(desembolso.fecha),

          desembolso.semestre_codigo,

          desembolso.escuela_nombre,

          desembolso.grupo_id ? "Agrupado" : "Individual",

          desembolso.referencia ?? "—",

          formatearMoneda(desembolso.monto),
        ],
        [5],
      ),
    );
  }

  if (detalle.desembolsos.length === 0) {
    mostrarDetalleVacio(
      tablaDesembolsos,
      6,
      "No existen desembolsos registrados.",
    );
  }

  elemento("rpa-modal-mensaje").textContent = "";

  elemento("rpa-modal-mensaje").className = "hidden";

  elemento("rpa-modal-contenido").classList.remove("hidden");
}

// =============================================
// CONSULTAR DETALLE
// =============================================

async function abrirDetalleAsesor(asesorId: string): Promise<void> {
  if (!reporteActual) return;

  controladorDetalle?.abort();

  const solicitud = new AbortController();

  controladorDetalle = solicitud;

  const modal = obtenerModalDetalle();

  // Utilizar los filtros del reporte consultado,
  // no los filtros pendientes de aplicar.

  const parametros = construirParametros({
    ...reporteActual.filtros,
    asesor_id: asesorId,
  });

  parametros.set("detalle", "1");

  elemento("rpa-modal-titulo").textContent = "Detalle del asesor";

  elemento("rpa-modal-subtitulo").textContent = "";

  const mensaje = elemento("rpa-modal-mensaje");

  mensaje.className = "text-sm text-slate-500";

  mensaje.textContent = "Consultando información...";

  elemento("rpa-modal-contenido").classList.add("hidden");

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

    const datos = (await respuesta.json()) as RespuestaReporteAsesores;

    if (!respuesta.ok || !datos.ok || !datos.detalle) {
      throw new Error(datos.mensaje || "No fue posible obtener el detalle.");
    }

    if (
      solicitud.signal.aborted ||
      controladorDetalle !== solicitud ||
      !modal.open
    ) {
      return;
    }

    renderizarDetalleAsesor(datos.detalle);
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
// INICIALIZAR EVENTOS DEL MODAL
// =============================================

function inicializarModalDetalle(): void {
  const modal = obtenerModalDetalle();

  elemento("rpa-modal-cerrar").addEventListener("click", cerrarModalDetalle);

  elemento("rpa-modal-cerrar-inferior").addEventListener(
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
  const boton = elemento<HTMLButtonElement>("rpa-exportar");

  boton.disabled =
    exportando ||
    !reporteActual ||
    reporteActual.servicios.length === 0 ||
    elemento("rpa-contenedor").getAttribute("aria-busy") === "true";

  boton.textContent = exportando ? "Generando Excel..." : "Exportar Excel";
}

async function ejecutarExportacion(): Promise<void> {
  if (exportando || !reporteActual || reporteActual.servicios.length === 0) {
    return;
  }

  const reporte = reporteActual;

  exportando = true;

  actualizarBotonExportar();

  mostrarMensaje("Preparando archivo Excel...");

  try {
    const detalles: DetalleReporteAsesor[] = [];

    for (const asesor of reporte.consolidado_asesores) {
      const parametros = construirParametros({
        ...reporte.filtros,
        asesor_id: asesor.asesor_id,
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

      const datos = (await respuesta.json()) as RespuestaReporteAsesores;

      if (!respuesta.ok || !datos.ok || !datos.detalle) {
        throw new Error(
          datos.mensaje || "No fue posible recuperar los desembolsos.",
        );
      }

      detalles.push(datos.detalle);
    }

    if (reporteActual !== reporte) {
      throw new Error("La consulta cambió. Vuelva a exportar el reporte.");
    }

    const { exportarReporteAsesores } =
      await import("./exportar-reporte-asesores");

    if (reporteActual !== reporte) {
      throw new Error("La consulta cambió. Vuelva a exportar el reporte.");
    }

    await exportarReporteAsesores(reporte, detalles);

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

    actualizarBotonExportar();
  }
}

// =============================================
// INICIALIZAR REPORTE
// =============================================

export function inicializarReporteAsesores(): void {
  const contenedor = document.getElementById("rpa-contenedor");

  if (!contenedor) return;

  if (contenedor.dataset.inicializado === "true") {
    return;
  }

  contenedor.dataset.inicializado = "true";
  inicializarModalDetalle();
  elemento("rpa-exportar").addEventListener(
    "click",
    () => void ejecutarExportacion(),
  );

  elemento("rpa-consultar").addEventListener(
    "click",
    () => void consultarReporte(),
  );

  elemento("rpa-limpiar").addEventListener("click", limpiarFiltros);

  selector("anio").addEventListener("change", actualizarSemestres);

  selector("facultad_id").addEventListener("change", actualizarEscuelas);

  void consultarReporte();
}
