import type {
  CatalogosReporteCostosCiclo,
  FiltrosReporteCostosCiclo,
  ReporteCostosCiclo,
} from "../types/reporte-costos-ciclo";

import {
  consultarReporteCostosCiclo,
  obtenerMensajeErrorReporteCostos,
  esConsultaReporteCancelada,
} from "./reportes-costos-ciclo-api";

// =============================================
// SIMRA
// CONTROLADOR DE INTERFAZ
// REPORTE DE COSTOS POR CICLO
// =============================================

// =============================================
// TIPOS DEL CONTROLADOR
// =============================================

export interface OpcionesReporteCostosUI {
  alRecibirReporte?: (reporte: ReporteCostosCiclo) => void;

  alIniciarConsulta?: () => void;

  alError?: (mensaje: string) => void;
}

export interface ControladorReporteCostosUI {
  actualizar: () => Promise<void>;

  limpiarFiltros: () => Promise<void>;

  obtenerReporteActual: () => ReporteCostosCiclo | null;

  obtenerFiltrosActuales: () => FiltrosReporteCostosCiclo;

  destruir: () => void;
}

// =============================================
// REFERENCIAS DOM
// =============================================

function elemento<T extends HTMLElement>(id: string): T {
  const nodo = document.getElementById(id);

  if (!nodo) {
    throw new Error(`Elemento no encontrado: ${id}`);
  }

  return nodo as T;
}

function texto(id: string, valor: string | number): void {
  elemento(id).textContent = String(valor);
}

// =============================================
// OPCIONES DE LOS SELECTORES
// =============================================

interface OpcionSelector {
  valor: string;

  etiqueta: string;
}

function cargarOpciones(
  selector: HTMLSelectElement,

  opciones: readonly OpcionSelector[],

  etiquetaInicial: string,

  valorSeleccionado = "",
): void {
  selector.replaceChildren();

  const inicial = document.createElement("option");

  inicial.value = "";

  inicial.textContent = etiquetaInicial;

  selector.appendChild(inicial);

  for (const registro of opciones) {
    const opcion = document.createElement("option");

    opcion.value = registro.valor;

    opcion.textContent = registro.etiqueta;

    selector.appendChild(opcion);
  }

  const existe = opciones.some((opcion) => opcion.valor === valorSeleccionado);

  selector.value = existe ? valorSeleccionado : "";
}

// =============================================
// OBTENER VALORES OPCIONALES
// =============================================

function obtenerNumeroOpcional(selector: HTMLSelectElement): number | null {
  if (selector.value === "") {
    return null;
  }

  const valor = Number(selector.value);

  if (!Number.isSafeInteger(valor)) {
    return null;
  }

  return valor;
}

function obtenerIdOpcional(selector: HTMLSelectElement): string | null {
  return selector.value === "" ? null : selector.value;
}

// =============================================
// INICIALIZAR CONTROLADOR
// =============================================

export function inicializarReporteCostosCiclo(
  opciones: OpcionesReporteCostosUI = {},
): ControladorReporteCostosUI {
  // ===========================================
  // ELEMENTOS DE LA INTERFAZ
  // ===========================================

  const filtroAnio = elemento<HTMLSelectElement>("rcc-filtro-anio");

  const filtroSemestre = elemento<HTMLSelectElement>("rcc-filtro-semestre");

  const filtroFacultad = elemento<HTMLSelectElement>("rcc-filtro-facultad");

  const filtroEscuela = elemento<HTMLSelectElement>("rcc-filtro-escuela");

  const filtroCiclo = elemento<HTMLSelectElement>("rcc-filtro-ciclo");

  const botonLimpiar = elemento<HTMLButtonElement>("rcc-limpiar");

  const botonActualizar = elemento<HTMLButtonElement>("rcc-actualizar");

  const resultados = elemento("rcc-resultados");

  const mensajePagina = elemento("rcc-mensaje");

  const estadoPeriodo = elemento("rcc-periodo-estado");

  // ===========================================
  // ESTADO INTERNO
  // ===========================================

  let catalogos: CatalogosReporteCostosCiclo | null = null;

  let reporteActual: ReporteCostosCiclo | null = null;

  let controladorConsulta: AbortController | null = null;

  let numeroConsulta = 0;

  let destruido = false;

  let cargando = false;

  // ===========================================
  // OBTENER FILTROS ACTUALES
  // ===========================================

  function obtenerFiltrosActuales(): FiltrosReporteCostosCiclo {
    return {
      anio: obtenerNumeroOpcional(filtroAnio),

      semestre_id: obtenerIdOpcional(filtroSemestre),

      facultad_id: obtenerIdOpcional(filtroFacultad),

      escuela_id: obtenerIdOpcional(filtroEscuela),

      ciclo: obtenerNumeroOpcional(filtroCiclo),
    };
  }

  // ===========================================
  // CARGAR SEMESTRES DEPENDIENTES
  // ===========================================

  function cargarSemestres(): void {
    if (!catalogos) {
      return;
    }

    const anterior = filtroSemestre.value;

    const anio = filtroAnio.value;

    const semestres = catalogos.semestres.filter(
      (semestre) => anio === "" || semestre.codigo.startsWith(`${anio}-`),
    );

    cargarOpciones(
      filtroSemestre,

      semestres.map((semestre) => ({
        valor: semestre.id,

        etiqueta: semestre.codigo,
      })),

      anio === "" ? "Todos los semestres" : "Consolidado anual",

      anterior,
    );

    filtroSemestre.disabled = semestres.length === 0;
  }

  // ===========================================
  // CARGAR ESCUELAS DEPENDIENTES
  // ===========================================

  function cargarEscuelas(): void {
    if (!catalogos) {
      return;
    }

    const anterior = filtroEscuela.value;

    const facultadId = filtroFacultad.value;

    const escuelas = catalogos.escuelas.filter(
      (escuela) => facultadId === "" || escuela.facultad_id === facultadId,
    );

    cargarOpciones(
      filtroEscuela,

      escuelas.map((escuela) => ({
        valor: escuela.id,

        etiqueta: escuela.nombre,
      })),

      "Todas las escuelas",

      anterior,
    );

    filtroEscuela.disabled = escuelas.length === 0;
  }

  // ===========================================
  // CARGAR CATALOGOS ACADEMICOS
  // ===========================================

  function cargarCatalogos(
    nuevosCatalogos: CatalogosReporteCostosCiclo,

    filtros: FiltrosReporteCostosCiclo,
  ): void {
    catalogos = nuevosCatalogos;

    // ANIOS

    cargarOpciones(
      filtroAnio,

      catalogos.anios.map((anio) => ({
        valor: String(anio),

        etiqueta: String(anio),
      })),

      "Todos los años",

      filtros.anio === null ? "" : String(filtros.anio),
    );

    // FACULTADES

    cargarOpciones(
      filtroFacultad,

      catalogos.facultades.map((facultad) => ({
        valor: facultad.id,

        etiqueta: facultad.nombre,
      })),

      "Todas las facultades",

      filtros.facultad_id ?? "",
    );

    // CICLOS

    cargarOpciones(
      filtroCiclo,

      catalogos.ciclos.map((ciclo) => ({
        valor: String(ciclo),

        etiqueta: ciclo === 0 ? "Sin ciclo" : `Ciclo ${ciclo}`,
      })),

      "Todos los ciclos",

      filtros.ciclo === null ? "" : String(filtros.ciclo),
    );

    // CATALOGOS DEPENDIENTES

    cargarSemestres();

    filtroSemestre.value = filtros.semestre_id ?? "";

    if (filtroSemestre.selectedIndex < 0) {
      filtroSemestre.value = "";
    }

    cargarEscuelas();

    filtroEscuela.value = filtros.escuela_id ?? "";

    if (filtroEscuela.selectedIndex < 0) {
      filtroEscuela.value = "";
    }

    // HABILITAR SELECTORES

    filtroAnio.disabled = catalogos.anios.length === 0;

    filtroFacultad.disabled = catalogos.facultades.length === 0;

    filtroCiclo.disabled = catalogos.ciclos.length === 0;

    botonLimpiar.disabled = false;
  }

  // ===========================================
  // MENSAJES DE PAGINA
  // ===========================================

  function ocultarMensaje(): void {
    mensajePagina.classList.add("hidden");

    mensajePagina.textContent = "";
  }

  function mostrarMensaje(
    mensaje: string,

    tipo: "exito" | "error",
  ): void {
    mensajePagina.className = "mb-4 rounded-lg border px-4 py-3 text-sm";

    if (tipo === "exito") {
      mensajePagina.classList.add(
        "border-emerald-200",
        "bg-emerald-50",
        "text-emerald-700",
      );
    } else {
      mensajePagina.classList.add(
        "border-red-200",
        "bg-red-50",
        "text-red-700",
      );
    }

    mensajePagina.textContent = mensaje;
  }

  // ===========================================
  // ESTADO VISUAL DEL REPORTE
  // ===========================================

  function establecerEstado(
    estado: "cargando" | "disponible" | "sin_resultados" | "error",
  ): void {
    const configuracion = {
      cargando: {
        etiqueta: "Consultando...",

        clase: "bg-blue-100 text-blue-700",
      },

      disponible: {
        etiqueta: "Reporte disponible",

        clase: "bg-emerald-100 text-emerald-700",
      },

      sin_resultados: {
        etiqueta: "Sin cursos",

        clase: "bg-amber-100 text-amber-800",
      },

      error: {
        etiqueta: "Error de consulta",

        clase: "bg-red-100 text-red-700",
      },
    };

    const actual = configuracion[estado];

    estadoPeriodo.className = `rounded-full px-3 py-1 text-xs font-medium ${actual.clase}`;

    estadoPeriodo.textContent = actual.etiqueta;
  }

  // ===========================================
  // CONTROL DE CARGA
  // ===========================================

  function establecerCarga(valor: boolean): void {
    cargando = valor;

    resultados.setAttribute(
      "aria-busy",

      String(valor),
    );

    botonActualizar.disabled = valor;

    botonActualizar.textContent = valor ? "Consultando..." : "Actualizar datos";

    // Los filtros permanecen habilitados
    // durante las consultas posteriores.
    // Esto permite cancelar una seleccion
    // anterior y consultar otra nueva.

    if (valor) {
      establecerEstado("cargando");
    }
  }

  // ===========================================
  // INFORMACION DEL PERIODO
  // ===========================================

  function renderizarPeriodo(reporte: ReporteCostosCiclo): void {
    const filtros = reporte.filtros;

    const catalogos = reporte.catalogos;

    const semestre = catalogos.semestres.find(
      (registro) => registro.id === filtros.semestre_id,
    );

    const facultad = catalogos.facultades.find(
      (registro) => registro.id === filtros.facultad_id,
    );

    const escuela = catalogos.escuelas.find(
      (registro) => registro.id === filtros.escuela_id,
    );

    const titulo = semestre
      ? `Resumen económico ${semestre.codigo}`
      : filtros.anio !== null
        ? `Consolidado anual ${filtros.anio}`
        : "Consolidado económico general";

    texto(
      "rcc-periodo-titulo",

      titulo,
    );

    const descripcion = [
      facultad?.nombre ?? "Todas las facultades",

      escuela?.nombre ?? "Todas las escuelas",

      filtros.ciclo === null
        ? "Todos los ciclos"
        : filtros.ciclo === 0
          ? "Sin ciclo"
          : `Ciclo ${filtros.ciclo}`,
    ];

    texto(
      "rcc-periodo-descripcion",

      descripcion.join(" · "),
    );

    establecerEstado(
      reporte.totales.cantidad_cursos > 0 ? "disponible" : "sin_resultados",
    );

    const fecha = new Date(reporte.generado_en);

    const fechaFormateada = Number.isNaN(fecha.getTime())
      ? "No disponible"
      : fecha.toLocaleString("es-PE", {
          timeZone: "America/Lima",

          dateStyle: "short",

          timeStyle: "medium",
        });

    texto(
      "rcc-generado-en",

      `Última actualización: ${fechaFormateada}`,
    );
  }

  // ===========================================
  // CONSULTAR REPORTE
  // ===========================================

  async function actualizar(): Promise<void> {
    if (destruido) {
      return;
    }

    // Invalidar consultas anteriores.

    const consultaActual = ++numeroConsulta;

    controladorConsulta?.abort();

    const controlador = new AbortController();

    controladorConsulta = controlador;

    const filtros = obtenerFiltrosActuales();

    // No conservar como vigente un reporte
    // correspondiente a filtros anteriores.

    reporteActual = null;

    ocultarMensaje();

    establecerCarga(true);

    // Ocultar los resultados anteriores
    // mientras se obtiene la nueva consulta.

    resultados.classList.add("hidden");

    texto(
      "rcc-periodo-titulo",

      "Consultando reporte económico",
    );

    texto(
      "rcc-periodo-descripcion",

      "Obteniendo información de SIMRA.",
    );

    try {
      opciones.alIniciarConsulta?.();

      const reporte = await consultarReporteCostosCiclo(
        filtros,

        controlador.signal,
      );

      // Ignorar respuestas antiguas.

      if (
        destruido ||
        consultaActual !== numeroConsulta ||
        controlador.signal.aborted
      ) {
        return;
      }

      // Actualizar catalogos y filtros.

      cargarCatalogos(
        reporte.catalogos,

        reporte.filtros,
      );

      // Actualizar informacion del periodo.

      renderizarPeriodo(reporte);

      // Comunicar resultados al renderizador.

      opciones.alRecibirReporte?.(reporte);

      reporteActual = reporte;

      resultados.classList.remove("hidden");
    } catch (error) {
      if (
        destruido ||
        consultaActual !== numeroConsulta ||
        controlador.signal.aborted ||
        esConsultaReporteCancelada(error)
      ) {
        return;
      }

      reporteActual = null;

      const mensaje = obtenerMensajeErrorReporteCostos(error);

      mostrarMensaje(
        mensaje,

        "error",
      );

      establecerEstado("error");

      texto(
        "rcc-periodo-titulo",

        "Reporte no disponible",
      );

      texto(
        "rcc-periodo-descripcion",

        "No fue posible obtener la información solicitada.",
      );

      opciones.alError?.(mensaje);
    } finally {
      if (!destruido && consultaActual === numeroConsulta) {
        controladorConsulta = null;

        establecerCarga(false);
      }
    }
  }

  // ===========================================
  // LIMPIAR FILTROS
  // ===========================================

  async function limpiarFiltros(): Promise<void> {
    if (destruido) {
      return;
    }

    filtroAnio.value = "";

    filtroSemestre.value = "";

    filtroFacultad.value = "";

    filtroEscuela.value = "";

    filtroCiclo.value = "";

    cargarSemestres();

    cargarEscuelas();

    await actualizar();
  }

  // ===========================================
  // EVENTOS DE FILTROS
  // ===========================================

  function alCambiarAnio(): void {
    cargarSemestres();

    void actualizar();
  }

  function alCambiarFacultad(): void {
    cargarEscuelas();

    void actualizar();
  }

  function alCambiarFiltro(): void {
    void actualizar();
  }

  function alActualizar(): void {
    if (!cargando) {
      void actualizar();
    }
  }

  function alLimpiar(): void {
    void limpiarFiltros();
  }

  // ===========================================
  // REGISTRAR EVENTOS
  // ===========================================

  filtroAnio.addEventListener(
    "change",

    alCambiarAnio,
  );

  filtroFacultad.addEventListener(
    "change",

    alCambiarFacultad,
  );

  filtroSemestre.addEventListener(
    "change",

    alCambiarFiltro,
  );

  filtroEscuela.addEventListener(
    "change",

    alCambiarFiltro,
  );

  filtroCiclo.addEventListener(
    "change",

    alCambiarFiltro,
  );

  botonActualizar.addEventListener(
    "click",

    alActualizar,
  );

  botonLimpiar.addEventListener(
    "click",

    alLimpiar,
  );

  // ===========================================
  // DESTRUIR CONTROLADOR
  // ===========================================

  function destruir(): void {
    destruido = true;

    numeroConsulta += 1;

    controladorConsulta?.abort();

    controladorConsulta = null;

    reporteActual = null;

    filtroAnio.removeEventListener(
      "change",

      alCambiarAnio,
    );

    filtroFacultad.removeEventListener(
      "change",

      alCambiarFacultad,
    );

    filtroSemestre.removeEventListener(
      "change",

      alCambiarFiltro,
    );

    filtroEscuela.removeEventListener(
      "change",

      alCambiarFiltro,
    );

    filtroCiclo.removeEventListener(
      "change",

      alCambiarFiltro,
    );

    botonActualizar.removeEventListener(
      "click",

      alActualizar,
    );

    botonLimpiar.removeEventListener(
      "click",

      alLimpiar,
    );
  }

  // ===========================================
  // CONTROLADOR PUBLICO
  // ===========================================

  return {
    actualizar,

    limpiarFiltros,

    obtenerReporteActual: () => reporteActual,

    obtenerFiltrosActuales,

    destruir,
  };
}
