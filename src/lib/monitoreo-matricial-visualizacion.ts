// =====================================================
// SIMRA - MONITOREO MATRICIAL
// CONTROLADOR DE VISUALIZACION
// =====================================================

import type {
  EstructuraVisualMatricial,
  ConfiguracionVisualMatricial,
} from "../types/monitoreo-matricial.ts";

import {
  crearConfiguracionVisualMatricial,
  obtenerSesionesDisponiblesMatricial,
  normalizarAnchoColumnaMatricial,
  formatearNumeroSesion,
  CANTIDAD_SESIONES_INICIALES,
} from "./monitoreo-matricial.ts";

// =====================================================
// 1. CONTRATO DEL CONTROLADOR
// =====================================================

export type TipoCambioVisualizacionMatricial =
  "formato" | "seleccion" | "restablecer";

export interface EventosVisualizacionMatricial {
  alCambiar: (
    configuracion: ConfiguracionVisualMatricial,

    tipo: TipoCambioVisualizacionMatricial,
  ) => void;
}

export interface ControladorVisualizacionMatricial {
  actualizar: (
    estructura: EstructuraVisualMatricial,
    configuracion: ConfiguracionVisualMatricial,
  ) => void;

  limpiar: () => void;
}

// =====================================================
// 2. INICIALIZAR CONTROLADOR
// =====================================================

export function inicializarVisualizacionMatricial(
  raiz: HTMLElement,

  eventos: EventosVisualizacionMatricial,
): ControladorVisualizacionMatricial | null {
  const fieldset = raiz.querySelector<HTMLFieldSetElement>(
    "#matricial-controles-fieldset",
  );

  const unidad = raiz.querySelector<HTMLSelectElement>(
    "#matricial-unidad-visible",
  );

  const modo = raiz.querySelector<HTMLSelectElement>("#matricial-modo-visual");

  const selectorSesiones = raiz.querySelector<HTMLElement>(
    "#matricial-selector-sesiones",
  );

  const gruposSesiones = raiz.querySelector<HTMLElement>(
    "#matricial-grupos-sesiones",
  );

  const contadorSesiones = raiz.querySelector<HTMLElement>(
    "#matricial-contador-sesiones",
  );

  const generales = raiz.querySelector<HTMLInputElement>(
    "#matricial-mostrar-generales",
  );

  const lms = raiz.querySelector<HTMLInputElement>("#matricial-mostrar-lms");

  const inactivos = raiz.querySelector<HTMLInputElement>(
    "#matricial-mostrar-inactivos",
  );

  const ancho = raiz.querySelector<HTMLInputElement>(
    "#matricial-ancho-columnas",
  );

  const anchoValor = raiz.querySelector<HTMLElement>("#matricial-ancho-valor");

  const botonTodas = raiz.querySelector<HTMLButtonElement>(
    "#matricial-sesiones-todas",
  );

  const botonPrimeras = raiz.querySelector<HTMLButtonElement>(
    "#matricial-sesiones-primeras",
  );

  const botonNinguna = raiz.querySelector<HTMLButtonElement>(
    "#matricial-sesiones-ninguna",
  );

  const botonRestablecer = raiz.querySelector<HTMLButtonElement>(
    "#matricial-restablecer-visual",
  );

  if (
    !fieldset ||
    !unidad ||
    !modo ||
    !selectorSesiones ||
    !gruposSesiones ||
    !contadorSesiones ||
    !generales ||
    !lms ||
    !inactivos ||
    !ancho ||
    !anchoValor ||
    !botonTodas ||
    !botonPrimeras ||
    !botonNinguna ||
    !botonRestablecer
  ) {
    return null;
  }

  // ===================================================
  // 3. ESTADO INTERNO
  // ===================================================

  let estructura: EstructuraVisualMatricial | null = null;

  let configuracion: ConfiguracionVisualMatricial | null = null;

  // ===================================================
  // 4. RECUPERAR SESIONES DISPONIBLES
  // ===================================================

  function obtenerDisponibles(): number[] {
    if (!estructura || !configuracion) {
      return [];
    }

    return obtenerSesionesDisponiblesMatricial(
      estructura,

      configuracion.unidades_visibles,
    ).map((sesion) => sesion.numero);
  }

  // ===================================================
  // 5. NOTIFICAR CAMBIOS
  // ===================================================

  function notificarCambio(
    tipo: TipoCambioVisualizacionMatricial = "formato",
  ): void {
    if (!configuracion) {
      return;
    }

    eventos.alCambiar(
      {
        ...configuracion,

        unidades_visibles: [...configuracion.unidades_visibles],

        sesiones_visibles: [...configuracion.sesiones_visibles],

        anchos_individuales: {
          ...configuracion.anchos_individuales,
        },

        columnas_ocultas: [...configuracion.columnas_ocultas],
      },

      tipo,
    );
  }

  // ===================================================
  // 6. GENERAR BOTONES
  // ===================================================

  function crearBoton(texto: string, seleccionado = false): HTMLButtonElement {
    const boton = document.createElement("button");

    boton.type = "button";

    boton.textContent = texto;

    boton.className =
      "rounded-md border px-3 py-1.5 " +
      "text-xs font-medium " +
      (seleccionado
        ? "border-blue-600 bg-blue-600 text-white"
        : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100");

    return boton;
  }

  // ===================================================
  // 7. RENDERIZAR SESIONES
  // ===================================================

  function renderizarSesiones(): void {
    if (
      !configuracion ||
      !selectorSesiones ||
      !gruposSesiones ||
      !contadorSesiones
    ) {
      return;
    }

    const disponibles = obtenerDisponibles();

    const seleccionadas = new Set(configuracion.sesiones_visibles);

    selectorSesiones.replaceChildren();

    gruposSesiones.replaceChildren();

    for (const numero of disponibles) {
      const seleccionado = seleccionadas.has(numero);

      const boton = crearBoton(
        formatearNumeroSesion(numero),

        seleccionado,
      );

      boton.dataset.sesion = String(numero);

      boton.setAttribute("aria-pressed", String(seleccionado));

      boton.title = `Sesión ${numero}`;

      selectorSesiones.append(boton);
    }

    // Grupos dinamicos de cuatro sesiones.

    for (
      let indice = 0;
      indice < disponibles.length;
      indice += CANTIDAD_SESIONES_INICIALES
    ) {
      const grupo = disponibles.slice(
        indice,
        indice + CANTIDAD_SESIONES_INICIALES,
      );

      const primera = grupo[0];

      const ultima = grupo[grupo.length - 1];

      const boton = crearBoton(
        primera === ultima ? `Sesión ${primera}` : `${primera} – ${ultima}`,
      );

      boton.dataset.grupo = grupo.join(",");

      gruposSesiones.append(boton);
    }

    const cantidad = disponibles.filter((numero) =>
      seleccionadas.has(numero),
    ).length;

    contadorSesiones.textContent = `${cantidad} de ${disponibles.length} sesiones seleccionadas`;

    if (disponibles.length === 0) {
      const mensaje = document.createElement("span");

      mensaje.className = "text-sm text-slate-400";

      mensaje.textContent = "No existen sesiones disponibles.";

      selectorSesiones.append(mensaje);
    }
  }

  // ===================================================
  // 8. ACTUALIZAR INTERFAZ
  // ===================================================

  function actualizarInterfaz(): void {
    if (
      !estructura ||
      !configuracion ||
      !fieldset ||
      !unidad ||
      !modo ||
      !generales ||
      !lms ||
      !inactivos ||
      !ancho ||
      !anchoValor
    ) {
      return;
    }

    fieldset.disabled = false;

    unidad.replaceChildren(new Option("Todas las unidades", ""));

    for (const registro of estructura.unidades) {
      unidad.add(new Option(registro.etiqueta, String(registro.numero)));
    }

    unidad.value =
      configuracion.unidades_visibles.length > 0
        ? String(configuracion.unidades_visibles[0])
        : "";

    modo.value = configuracion.modo;

    generales.checked = configuracion.mostrar_datos_generales;

    lms.checked = configuracion.mostrar_lms;

    inactivos.checked = configuracion.mostrar_inactivos;

    ancho.value = String(configuracion.ancho_columnas);

    anchoValor.textContent = `${configuracion.ancho_columnas} px`;

    renderizarSesiones();
  }

  // ===================================================
  // 9. SELECCION DE UNIDAD
  // ===================================================

  unidad.addEventListener("change", () => {
    if (!configuracion) {
      return;
    }

    configuracion.unidades_visibles = unidad.value
      ? [Number(unidad.value)]
      : [];

    configuracion.sesiones_visibles = obtenerDisponibles().slice(
      0,
      CANTIDAD_SESIONES_INICIALES,
    );

    renderizarSesiones();

    notificarCambio("seleccion");
  });

  // ===================================================
  // 10. SELECCION INDIVIDUAL DE SESIONES
  // ===================================================

  selectorSesiones.addEventListener("click", (evento) => {
    if (!configuracion || !(evento.target instanceof Element)) {
      return;
    }

    const boton = evento.target.closest<HTMLButtonElement>(
      "button[data-sesion]",
    );

    if (!boton) {
      return;
    }

    const numero = Number(boton.dataset.sesion);

    if (!obtenerDisponibles().includes(numero)) {
      return;
    }

    const seleccionadas = new Set(configuracion.sesiones_visibles);

    if (seleccionadas.has(numero)) {
      seleccionadas.delete(numero);
    } else {
      seleccionadas.add(numero);
    }

    configuracion.sesiones_visibles = Array.from(seleccionadas).sort(
      (a, b) => a - b,
    );

    renderizarSesiones();

    notificarCambio("seleccion");
  });

  // ===================================================
  // 11. SELECCION POR GRUPOS
  // ===================================================

  gruposSesiones.addEventListener("click", (evento) => {
    if (!configuracion || !(evento.target instanceof Element)) {
      return;
    }

    const boton =
      evento.target.closest<HTMLButtonElement>("button[data-grupo]");

    if (!boton) {
      return;
    }

    const disponibles = obtenerDisponibles();

    configuracion.sesiones_visibles = (boton.dataset.grupo ?? "")
      .split(",")
      .map(Number)
      .filter((numero) => disponibles.includes(numero));

    renderizarSesiones();

    notificarCambio("seleccion");
  });

  // ===================================================
  // 12. ACCIONES RAPIDAS
  // ===================================================

  botonTodas.addEventListener("click", () => {
    if (!configuracion) {
      return;
    }

    configuracion.sesiones_visibles = obtenerDisponibles();

    renderizarSesiones();

    notificarCambio("seleccion");
  });

  botonPrimeras.addEventListener("click", () => {
    if (!configuracion) {
      return;
    }

    configuracion.sesiones_visibles = obtenerDisponibles().slice(
      0,
      CANTIDAD_SESIONES_INICIALES,
    );

    renderizarSesiones();

    notificarCambio("seleccion");
  });

  botonNinguna.addEventListener("click", () => {
    if (!configuracion) {
      return;
    }

    configuracion.sesiones_visibles = [];

    renderizarSesiones();

    notificarCambio("seleccion");
  });

  // ===================================================
  // 13. MODO Y GRUPOS DE COLUMNAS
  // ===================================================

  modo.addEventListener("change", () => {
    if (!configuracion) {
      return;
    }

    configuracion.modo = modo.value === "compacto" ? "compacto" : "detallado";

    notificarCambio();
  });

  generales.addEventListener("change", () => {
    if (!configuracion) {
      return;
    }

    configuracion.mostrar_datos_generales = generales.checked;

    notificarCambio();
  });

  lms.addEventListener("change", () => {
    if (!configuracion) {
      return;
    }

    configuracion.mostrar_lms = lms.checked;

    notificarCambio();
  });

  inactivos.addEventListener("change", () => {
    if (!configuracion) {
      return;
    }

    configuracion.mostrar_inactivos = inactivos.checked;

    notificarCambio();
  });

  // ===================================================
  // 14. ANCHO GENERAL
  // ===================================================

  ancho.addEventListener("input", () => {
    anchoValor.textContent = `${ancho.value} px`;
  });

  ancho.addEventListener("change", () => {
    if (!configuracion) {
      return;
    }

    configuracion.ancho_columnas = normalizarAnchoColumnaMatricial(
      Number(ancho.value),
    );

    notificarCambio();
  });

  // ===================================================
  // 15. RESTABLECER CONFIGURACION
  // ===================================================

  botonRestablecer.addEventListener("click", () => {
    if (!estructura) {
      return;
    }

    configuracion = crearConfiguracionVisualMatricial(estructura);

    actualizarInterfaz();

    notificarCambio("restablecer");
  });

  // ===================================================
  // 16. CONTROLADOR PUBLICO
  // ===================================================

  return {
    actualizar(nuevaEstructura, nuevaConfiguracion) {
      estructura = nuevaEstructura;

      configuracion = {
        ...nuevaConfiguracion,

        unidades_visibles: [...nuevaConfiguracion.unidades_visibles],

        sesiones_visibles: [...nuevaConfiguracion.sesiones_visibles],

        anchos_individuales: {
          ...nuevaConfiguracion.anchos_individuales,
        },

        columnas_ocultas: [...nuevaConfiguracion.columnas_ocultas],
      };

      actualizarInterfaz();
    },

    limpiar() {
      estructura = null;

      configuracion = null;

      fieldset.disabled = true;

      unidad.replaceChildren(new Option("Todas las unidades", ""));

      selectorSesiones.textContent =
        "Consulte los cursos para recuperar sus sesiones.";

      gruposSesiones.replaceChildren();

      contadorSesiones.textContent = "0 sesiones seleccionadas";

      generales.checked = true;

      lms.checked = false;

      inactivos.checked = false;

      modo.value = "detallado";

      ancho.value = "120";

      anchoValor.textContent = "120 px";
    },
  };
}
