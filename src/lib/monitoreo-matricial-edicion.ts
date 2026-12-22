// =====================================================
// SIMRA - MONITOREO MATRICIAL
// CONTROLADOR DE EVENTOS DE EDICION
// =====================================================

import { esEnlaceRecursosValido } from "./monitoreo-enlaces.ts";

import type {
  CambioCeldaMatricial,
  ControlEditableMatricial,
} from "./monitoreo-matricial-controles.ts";

import {
  obtenerControlEditableMatricial,
  obtenerCambioCeldaMatricial,
  validarSeleccionMatricial,
  restaurarControlMatricial,
} from "./monitoreo-matricial-controles.ts";

// =====================================================
// 1. CONTRATO DEL CONTROLADOR
// =====================================================

export interface EventosEdicionMatricial {
  alCambiar: (
    cambio: CambioCeldaMatricial,

    control: ControlEditableMatricial,
  ) => void;

  alError: (mensaje: string) => void;

  alEditarObservacion?: (control: HTMLTextAreaElement) => void;

  alCancelarObservacion?: (control: HTMLTextAreaElement) => void;
}

// =====================================================
// 2. INICIALIZAR EVENTOS
// =====================================================

export function inicializarEdicionMatricial(
  raiz: HTMLElement,

  eventos: EventosEdicionMatricial,
): void {
  if (raiz.dataset.edicionInicializada === "true") {
    return;
  }

  raiz.dataset.edicionInicializada = "true";

  // ===================================================
  // 2.1. PROCESAR CAMBIO
  // ===================================================

  function procesarCambio(control: ControlEditableMatricial): void {
    if (control.disabled || control.dataset.bloqueado === "true") {
      return;
    }

    const cambio = obtenerCambioCeldaMatricial(control);

    if (!cambio) {
      restaurarControlMatricial(control);

      return;
    }

    if (!validarSeleccionMatricial(control)) {
      restaurarControlMatricial(control);

      eventos.alError("Seleccione una opción oficial activa.");

      return;
    }

    if (
      cambio.campo === "recursos_url" &&
      cambio.valor_nuevo !== null &&
      !esEnlaceRecursosValido(cambio.valor_nuevo)
    ) {
      restaurarControlMatricial(control);
      eventos.alError("Ingrese un enlace HTTP o HTTPS válido, sin espacios.");
      return;
    }

    if (cambio.valor_nuevo?.includes("\0")) {
      restaurarControlMatricial(control);

      eventos.alError("La información contiene caracteres no permitidos.");

      return;
    }

    eventos.alCambiar(cambio, control);
  }

  // ===================================================
  // 2.2. CAMBIO DE SELECTORES
  // ===================================================

  raiz.addEventListener(
    "change",

    (evento) => {
      if (
        evento.target instanceof HTMLSelectElement &&
        evento.target.hasAttribute("data-matriz-nuevo-recurso")
      ) {
        return;
      }

      const control = obtenerControlEditableMatricial(evento.target);

      if (!(control instanceof HTMLSelectElement)) {
        return;
      }

      procesarCambio(control);
    },
  );

  // ===================================================
  // 2.2.1. CAPTURAR BORRADOR DE OBSERVACION
  // ===================================================

  raiz.addEventListener(
    "input",

    (evento) => {
      const control = obtenerControlEditableMatricial(evento.target);

      if (
        !(control instanceof HTMLTextAreaElement) ||
        control.disabled ||
        control.readOnly ||
        control.dataset.estadoBorrador === "conflicto" ||
        control.dataset.bloqueado === "true"
      ) {
        return;
      }

      eventos.alEditarObservacion?.(control);
    },
  );

  // ===================================================
  // 2.3. CONFIRMAR OBSERVACIONES AL SALIR
  // ===================================================

  raiz.addEventListener(
    "focusout",

    (evento) => {
      const control = obtenerControlEditableMatricial(evento.target);

      if (!(control instanceof HTMLTextAreaElement)) {
        return;
      }

      if (control.readOnly || control.dataset.estadoBorrador === "conflicto") {
        return;
      }

      procesarCambio(control);
    },
  );

  // ===================================================
  // 2.4. ATAJOS DE TECLADO
  // ===================================================

  raiz.addEventListener(
    "keydown",

    (evento) => {
      const control = obtenerControlEditableMatricial(evento.target);

      if (
        !control ||
        control.disabled ||
        control.dataset.bloqueado === "true"
      ) {
        return;
      }

      if (
        control instanceof HTMLTextAreaElement &&
        (control.readOnly || control.dataset.estadoBorrador === "conflicto")
      ) {
        return;
      }

      // Escape: cancelar la modificacion.

      if (evento.key === "Escape") {
        evento.preventDefault();

        if (control instanceof HTMLTextAreaElement) {
          eventos.alCancelarObservacion?.(control);
        }

        restaurarControlMatricial(control);

        control.blur();

        return;
      }

      // Ctrl + Enter: confirmar observacion.
      // El evento focusout procesara el cambio.

      if (
        control instanceof HTMLTextAreaElement &&
        (evento.ctrlKey || control.dataset.campo === "recursos_url") &&
        evento.key === "Enter"
      ) {
        evento.preventDefault();

        control.blur();
      }
    },
  );
}
