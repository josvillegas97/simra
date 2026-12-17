// =====================================================
// SIMRA - MONITOREO MATRICIAL
// CONTROLADOR DE CONDICION LABORAL DEL DISENADOR
// =====================================================

import type { DisenadorRecurso } from "../types/monitoreo-catalogos.ts";

// =====================================================
// 1. CONTRATOS DEL FORMULARIO
// =====================================================

export interface ContextoDisenadorMatricial {
  curso: string;

  recurso: string;

  disenador: DisenadorRecurso | null;

  retirar: boolean;

  nombre_anterior?: string;

  editar_condicion?: boolean;

  fuera_horario_actual?: boolean | null;
}

export type ResultadoDisenadorMatricial =
  | {
      confirmado: false;
    }
  | {
      confirmado: true;
      fuera_horario: boolean;
    };

// =====================================================
// 2. SOLICITAR CONFIRMACION
// =====================================================

export function solicitarCondicionDisenadorMatricial(
  raiz: HTMLElement,

  contexto: ContextoDisenadorMatricial,
): Promise<ResultadoDisenadorMatricial> {
  const modal = raiz.querySelector<HTMLDialogElement>(
    "#modal-disenador-matricial",
  );

  const formulario = raiz.querySelector<HTMLFormElement>(
    "#formulario-disenador-matricial",
  );

  const titulo = raiz.querySelector<HTMLElement>("#matricial-disenador-titulo");

  const descripcion = raiz.querySelector<HTMLElement>(
    "#matricial-disenador-descripcion",
  );

  const curso = raiz.querySelector<HTMLElement>("#matricial-disenador-curso");

  const recurso = raiz.querySelector<HTMLElement>(
    "#matricial-disenador-recurso",
  );

  const nombre = raiz.querySelector<HTMLElement>("#matricial-disenador-nombre");

  const condicion = raiz.querySelector<HTMLElement>(
    "#matricial-disenador-condicion",
  );

  const tipo = raiz.querySelector<HTMLElement>("#matricial-disenador-tipo");

  const horario = raiz.querySelector<HTMLFieldSetElement>(
    "#matricial-disenador-horario",
  );

  const aviso = raiz.querySelector<HTMLElement>("#matricial-disenador-aviso");

  const cancelar = raiz.querySelector<HTMLButtonElement>(
    "#matricial-disenador-cancelar",
  );

  const confirmar = raiz.querySelector<HTMLButtonElement>(
    "#matricial-disenador-confirmar",
  );

  if (
    !modal ||
    !formulario ||
    !titulo ||
    !descripcion ||
    !curso ||
    !recurso ||
    !nombre ||
    !condicion ||
    !tipo ||
    !horario ||
    !aviso ||
    !cancelar ||
    !confirmar
  ) {
    return Promise.reject(
      new Error("No se encontró el formulario de asignación."),
    );
  }

  if (modal.open) {
    return Promise.reject(new Error("Ya existe una asignación pendiente."));
  }

  // ===================================================
  // 3. RESTABLECER FORMULARIO
  // ===================================================

  formulario.reset();

  confirmar.disabled = true;

  condicion.hidden = false;

  horario.hidden = true;

  horario.disabled = true;

  aviso.hidden = true;

  aviso.textContent = "";

  curso.textContent = contexto.curso;

  recurso.textContent = contexto.recurso;

  tipo.textContent = "—";

  let fueraHorario: boolean | null = null;

  const disenador = contexto.disenador;

  // ===================================================
  // 4. CONFIGURAR RETIRO
  // ===================================================

  if (contexto.retirar) {
    titulo.textContent = "Confirmar retiro de diseñador";

    descripcion.textContent =
      "Confirme que desea retirar la asignación actual.";

    nombre.textContent = contexto.nombre_anterior ?? "Diseñador asignado";

    condicion.hidden = true;

    aviso.hidden = false;

    aviso.textContent =
      "Se retirará la asignación del diseñador. " +
      "El recurso continuará registrado.";

    confirmar.textContent = "Confirmar retiro";

    fueraHorario = false;

    confirmar.disabled = false;
  } else {
    // =================================================
    // 5. CONFIGURAR ASIGNACION
    // =================================================

    titulo.textContent = contexto.editar_condicion
      ? "Modificar condición laboral"
      : "Confirmar asignación de diseñador";

    descripcion.textContent = contexto.editar_condicion
      ? "Actualice el horario sin cambiar el diseñador asignado."
      : "Confirme la condición laboral correspondiente.";

    confirmar.textContent = contexto.editar_condicion
      ? "Guardar condición"
      : "Confirmar asignación";

    nombre.textContent = disenador
      ? `${disenador.apellidos} ${disenador.nombres}`.trim()
      : "Diseñador no disponible";

    tipo.textContent = disenador?.tipo_personal ?? "Sin configurar";

    // ===============================================
    // 5.1. VALIDAR VIGENCIA DEL DISENADOR
    // ===============================================

    if (!disenador || !disenador.activo) {
      aviso.hidden = false;

      aviso.textContent =
        "El diseñador no está disponible " + "para nuevas asignaciones.";

      // ===============================================
      // 5.2. PERSONAL INTERNO
      // ===============================================
    } else if (disenador.tipo_personal === "Interno") {
      horario.hidden = false;

      horario.disabled = false;

      fueraHorario = contexto.editar_condicion
        ? (contexto.fuera_horario_actual ?? null)
        : null;

      if (fueraHorario !== null) {
        const opcionActual = formulario.querySelector<HTMLInputElement>(
          `input[name="matricial-fuera-horario"][value="${fueraHorario}"]`,
        );

        if (opcionActual) {
          opcionActual.checked = true;

          confirmar.disabled = false;
        }
      }

      // ===============================================
      // 5.3. PERSONAL EXTERNO
      // ===============================================
    } else if (disenador.tipo_personal === "Externo") {
      fueraHorario = false;

      confirmar.disabled = false;

      aviso.hidden = false;

      aviso.textContent =
        "El diseñador pertenece al personal externo. " +
        "No requiere seleccionar jornada laboral o extras.";

      // ===============================================
      // 5.4. CONDICION LABORAL NO CONFIGURADA
      // ===============================================
    } else {
      aviso.hidden = false;

      aviso.textContent =
        "El diseñador no tiene una condición laboral " +
        "válida. Actualice su información en el catálogo.";
    }
  }

  // ===================================================
  // 6. ESPERAR RESPUESTA DEL USUARIO
  // ===================================================

  return new Promise<ResultadoDisenadorMatricial>((resolve, reject) => {
    const eventos = new AbortController();

    const opcionesEvento = {
      signal: eventos.signal,
    };

    let finalizado = false;

    function finalizar(resultado: ResultadoDisenadorMatricial): void {
      if (finalizado) {
        return;
      }

      finalizado = true;

      eventos.abort();

      if (modal!.open) {
        modal!.close();
      }

      resolve(resultado);
    }

    // =============================================
    // 6.1. CAMBIO DE HORARIO
    // =============================================

    horario.addEventListener(
      "change",

      () => {
        if (
          contexto.retirar ||
          !disenador?.activo ||
          disenador.tipo_personal !== "Interno"
        ) {
          return;
        }

        const seleccionado = formulario.querySelector<HTMLInputElement>(
          'input[name="matricial-fuera-horario"]:checked',
        );

        fueraHorario =
          seleccionado?.value === "true"
            ? true
            : seleccionado?.value === "false"
              ? false
              : null;

        confirmar.disabled = fueraHorario === null;
      },

      opcionesEvento,
    );

    // =============================================
    // 6.2. CONFIRMAR OPERACION
    // =============================================

    formulario.addEventListener(
      "submit",

      (evento) => {
        evento.preventDefault();

        if (confirmar.disabled || fueraHorario === null) {
          return;
        }

        finalizar({
          confirmado: true,

          fuera_horario: fueraHorario,
        });
      },

      opcionesEvento,
    );

    // =============================================
    // 6.3. CANCELAR MEDIANTE BOTON
    // =============================================

    cancelar.addEventListener(
      "click",

      () => {
        finalizar({
          confirmado: false,
        });
      },

      opcionesEvento,
    );

    // =============================================
    // 6.4. CANCELAR MEDIANTE ESCAPE
    // =============================================

    modal.addEventListener(
      "cancel",

      (evento) => {
        evento.preventDefault();

        finalizar({
          confirmado: false,
        });
      },

      opcionesEvento,
    );

    // =============================================
    // 6.5. CIERRE EXTERNO DEL MODAL
    // =============================================

    modal.addEventListener(
      "close",

      () => {
        if (!modal.open) {
          finalizar({
            confirmado: false,
          });
        }
      },

      opcionesEvento,
    );

    // =============================================
    // 6.6. MOSTRAR FORMULARIO
    // =============================================

    try {
      modal.showModal();
    } catch (error) {
      eventos.abort();

      reject(error);
    }
  });
}
