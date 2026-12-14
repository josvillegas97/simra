// =====================================================
// SIMRA - MONITOREO MATRICIAL
// EVENTOS DE REDIMENSIONAMIENTO DE COLUMNAS
// =====================================================

import { normalizarAnchoColumnaMatricial } from "./monitoreo-matricial.ts";

// =====================================================
// 1. CONTRATO DE EVENTOS
// =====================================================

export interface EventosColumnasMatriciales {
  alRedimensionar: (columnaId: string, ancho: number) => void;

  alRestablecerAncho: (columnaId: string) => void;

  alOcultar: (columnaId: string) => void;
}

// =====================================================
// 2. INICIALIZAR EVENTOS
// =====================================================

export function inicializarColumnasMatriciales(
  raiz: HTMLElement,

  eventos: EventosColumnasMatriciales,
): void {
  if (raiz.dataset.columnasInicializadas === "true") {
    return;
  }

  raiz.dataset.columnasInicializadas = "true";

  // ===================================================
  // 3. REDIMENSIONAR COLUMNA
  // ===================================================

  raiz.addEventListener("pointerdown", (evento) => {
    if (evento.button !== 0 || !(evento.target instanceof HTMLElement)) {
      return;
    }

    const control = evento.target.closest<HTMLElement>(
      ".matriz-redimensionador",
    );

    if (!control) {
      return;
    }

    const columnaId = control.dataset.columnaId;

    const encabezado = control.closest("th");

    const tabla = encabezado?.closest("table");

    if (!columnaId || !encabezado || !tabla) {
      return;
    }

    const columna = Array.from(
      tabla.querySelectorAll<HTMLTableColElement>("col[data-columna-id]"),
    ).find((elemento) => elemento.dataset.columnaId === columnaId);

    if (!columna) {
      return;
    }

    evento.preventDefault();

    const inicioX = evento.clientX;

    const anchoInicial = encabezado.getBoundingClientRect().width;

    const anchoTablaInicial = tabla.getBoundingClientRect().width;

    const anchoOriginal = columna.style.width;

    const anchoTablaOriginal = tabla.style.width;

    const minimoTablaOriginal = tabla.style.minWidth;

    const variables = [
      "--matriz-ancho-emp",
      "--matriz-offset-curso",
      "--matriz-ancho-curso",
    ];

    const valoresOriginales = variables.map((variable) =>
      raiz.style.getPropertyValue(variable),
    );

    let anchoActual = anchoInicial;

    raiz.classList.add("matriz-redimensionando");

    control.dataset.activo = "true";

    control.setPointerCapture(evento.pointerId);

    function mover(movimiento: PointerEvent): void {
      if (movimiento.pointerId !== evento.pointerId) {
        return;
      }

      anchoActual = normalizarAnchoColumnaMatricial(
        anchoInicial + movimiento.clientX - inicioX,
      );

      columna!.style.width = `${anchoActual}px`;

      const anchoTabla = anchoTablaInicial + anchoActual - anchoInicial;

      tabla!.style.width = `${anchoTabla}px`;

      tabla!.style.minWidth = `${anchoTabla}px`;

      if (columnaId === "general:emp") {
        raiz.style.setProperty("--matriz-ancho-emp", `${anchoActual}px`);

        raiz.style.setProperty("--matriz-offset-curso", `${anchoActual}px`);
      }

      if (columnaId === "general:curso") {
        raiz.style.setProperty("--matriz-ancho-curso", `${anchoActual}px`);
      }
    }

    function limpiarEventos(): void {
      control!.removeEventListener("pointermove", mover);

      control!.removeEventListener("pointerup", finalizar);

      control!.removeEventListener("pointercancel", cancelar);

      control!.removeEventListener("lostpointercapture", cancelar);

      control!.dataset.activo = "false";

      raiz.classList.remove("matriz-redimensionando");

      if (control!.hasPointerCapture(evento.pointerId)) {
        control!.releasePointerCapture(evento.pointerId);
      }
    }

    function finalizar(movimiento: PointerEvent): void {
      if (movimiento.pointerId !== evento.pointerId) {
        return;
      }

      limpiarEventos();

      if (Math.abs(anchoActual - anchoInicial) >= 1) {
        eventos.alRedimensionar(
          columnaId!,

          anchoActual,
        );
      }
    }

    function cancelar(): void {
      limpiarEventos();

      columna!.style.width = anchoOriginal;

      tabla!.style.width = anchoTablaOriginal;

      tabla!.style.minWidth = minimoTablaOriginal;

      variables.forEach((variable, indice) => {
        raiz.style.setProperty(variable, valoresOriginales[indice]);
      });
    }

    control.addEventListener("pointermove", mover);

    control.addEventListener("pointerup", finalizar);

    control.addEventListener("pointercancel", cancelar);

    control.addEventListener("lostpointercapture", cancelar);
  });

  // ===================================================
  // 4. RESTABLECER ANCHO CON DOBLE CLIC
  // ===================================================

  raiz.addEventListener("dblclick", (evento) => {
    if (!(evento.target instanceof HTMLElement)) {
      return;
    }

    const control = evento.target.closest<HTMLElement>(
      ".matriz-redimensionador",
    );

    const columnaId = control?.dataset.columnaId;

    if (!columnaId) {
      return;
    }

    evento.preventDefault();

    eventos.alRestablecerAncho(columnaId);
  });

  // ===================================================
  // 5. OCULTAR COLUMNA
  // ===================================================

  raiz.addEventListener("contextmenu", (evento) => {
    if (!(evento.target instanceof Element)) {
      return;
    }

    const encabezado = evento.target.closest<HTMLElement>(
      "th[data-columna-id]",
    );

    if (!encabezado) {
      return;
    }

    const columnaId = encabezado.dataset.columnaId;

    if (!columnaId || encabezado.dataset.ocultable !== "true") {
      return;
    }

    evento.preventDefault();

    const confirmado = window.confirm(
      `¿Desea ocultar la columna ` + `"${encabezado.textContent?.trim()}"?`,
    );

    if (confirmado) {
      eventos.alOcultar(columnaId);
    }
  });
}
