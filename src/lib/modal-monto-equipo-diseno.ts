import {
  ETIQUETAS_CONCEPTO_EQUIPO_DISENO,
  type ConceptoEquipoDiseno,
  type MontoEquipoDiseno,
  type EquiposDisenoSemestral,
  type DetalleMontoEquipoDiseno,
  type HistorialMontoEquipoDiseno,
} from "../types/monto-equipo-diseno";

import {
  validarCrearMontoEquipoDisenoInput,
  validarActualizarMontoEquipoDisenoInput,
  validarAjusteMontoEquipoDiseno,
  calcularDiferenciaMontoEquipoDiseno,
} from "../utils/montos-equipos-diseno";

import { formatearMoneda, solesACentimos } from "../utils/moneda";

import {
  consultarDetalleMontoEquipoDiseno,
  consultarEquiposDisenoSemestrales,
  ejecutarOperacionMontoEquipoDiseno,
} from "./montos-equipos-diseno-api";

// =============================================
// CONFIGURACION DEL MODAL
// =============================================

interface OpcionesModalMontoEquipoDiseno {
  alActualizar: (registros: EquiposDisenoSemestral[]) => void;

  alConfirmar: (mensaje: string) => void;

  alRequerirRecarga: (mensaje: string) => void;
}

type ModoModal = "crear" | "actualizar" | "historial";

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

function texto(id: string, valor: string): void {
  elemento(id).textContent = valor;
}

function mostrar(id: string, visible: boolean): void {
  elemento(id).classList.toggle("hidden", !visible);
}

// =============================================
// FORMATEAR FECHA
// =============================================

function formatearFecha(fecha: string): string {
  return new Intl.DateTimeFormat("es-PE", {
    dateStyle: "medium",
    timeStyle: "medium",
    timeZone: "America/Lima",
  }).format(new Date(fecha));
}

// =============================================
// INICIALIZAR MODAL
// =============================================

export function inicializarModalMontoEquipoDiseno(
  opciones: OpcionesModalMontoEquipoDiseno,
) {
  const modal = elemento<HTMLDialogElement>("med-modal");

  const formulario = elemento<HTMLFormElement>("med-modal-formulario");

  const inputMonto = elemento<HTMLInputElement>("med-modal-monto");

  const inputObservacion = elemento<HTMLTextAreaElement>(
    "med-modal-observacion",
  );

  const botonGuardar = elemento<HTMLButtonElement>("med-modal-guardar");

  const botonCerrar = elemento<HTMLButtonElement>("med-modal-cerrar");

  const botonCancelar = elemento<HTMLButtonElement>("med-modal-cancelar");

  let modo: ModoModal = "crear";

  let semestreActual: EquiposDisenoSemestral | null = null;

  let conceptoActual: ConceptoEquipoDiseno | null = null;

  let detalleActual: DetalleMontoEquipoDiseno | null = null;

  let ocupado = false;

  let bloqueado = false;

  // ===========================================
  // MENSAJES
  // ===========================================

  function ocultarMensaje(): void {
    mostrar("med-modal-mensaje", false);
  }

  function mostrarMensaje(
    mensaje: string,
    tipo: "error" | "aviso" = "error",
  ): void {
    const destino = elemento("med-modal-mensaje");

    destino.className = "mb-4 rounded-lg border px-4 py-3 text-sm";

    if (tipo === "error") {
      destino.classList.add("border-red-200", "bg-red-50", "text-red-700");
    } else {
      destino.classList.add(
        "border-amber-200",
        "bg-amber-50",
        "text-amber-800",
      );
    }

    destino.textContent = mensaje;
  }

  // ===========================================
  // BLOQUEAR CONTROLES
  // ===========================================

  function actualizarControles(): void {
    inputMonto.disabled = ocupado || bloqueado;

    inputObservacion.disabled = ocupado || bloqueado;

    botonGuardar.disabled = ocupado || bloqueado || modo === "historial";

    botonCerrar.disabled = ocupado;

    botonCancelar.disabled = ocupado;
  }

  function establecerOcupado(valor: boolean): void {
    ocupado = valor;

    actualizarControles();
  }

  // ===========================================
  // REINICIAR FORMULARIO
  // ===========================================

  function reiniciar(): void {
    formulario.reset();

    ocultarMensaje();

    mostrar("med-modal-cargando", false);

    mostrar("med-modal-formulario", true);

    mostrar("med-modal-vigente", false);

    mostrar("med-modal-ajuste", false);

    mostrar("med-modal-historial", false);

    mostrar("med-modal-guardar", true);

    elemento("med-modal-historial-lista").replaceChildren();

    texto("med-modal-diferencia", "S/ 0.00");

    detalleActual = null;

    semestreActual = null;

    conceptoActual = null;

    bloqueado = false;

    establecerOcupado(false);
  }

  // ===========================================
  // OBTENER REGISTRO DEL CONCEPTO
  // ===========================================

  function obtenerRegistro(
    semestre: EquiposDisenoSemestral,
    concepto: ConceptoEquipoDiseno,
  ): MontoEquipoDiseno | null {
    return concepto === "equipo_extras"
      ? semestre.registro_equipo_extras
      : semestre.registro_disenadores_externos;
  }

  // ===========================================
  // RENDERIZAR HISTORIAL
  // ===========================================

  function renderizarHistorial(
    registros: readonly HistorialMontoEquipoDiseno[],
  ): void {
    const lista = elemento("med-modal-historial-lista");

    lista.replaceChildren();

    for (const registro of registros) {
      const tarjeta = document.createElement("article");

      tarjeta.className = "rounded-lg border border-slate-200 bg-white p-4";

      const encabezado = document.createElement("div");

      encabezado.className =
        "flex flex-wrap items-center justify-between gap-2";

      const tipo = document.createElement("p");

      tipo.className = "text-sm font-medium text-slate-700";

      tipo.textContent =
        registro.tipo_operacion === "creacion"
          ? "Registro inicial"
          : "Ajuste económico";

      const fecha = document.createElement("p");

      fecha.className = "text-xs text-slate-500";

      fecha.textContent = formatearFecha(registro.created_at);

      encabezado.append(tipo, fecha);

      const importe = document.createElement("p");

      importe.className = "mt-2 text-lg font-semibold text-slate-800";

      importe.textContent = formatearMoneda(registro.monto_nuevo);

      tarjeta.append(encabezado, importe);

      if (registro.monto_anterior !== null) {
        const anterior = document.createElement("p");

        anterior.className = "mt-1 text-xs text-slate-500";

        anterior.textContent = `Importe anterior: ${formatearMoneda(
          registro.monto_anterior,
        )}`;

        tarjeta.appendChild(anterior);

        const diferencia = document.createElement("p");

        diferencia.className = "mt-1 text-sm font-medium text-slate-700";

        diferencia.textContent = `Variación: ${formatearMoneda(
          calcularDiferenciaMontoEquipoDiseno(
            registro.monto_anterior,
            registro.monto_nuevo,
          ),
        )}`;

        tarjeta.appendChild(diferencia);
      }

      const observacion = document.createElement("p");

      observacion.className =
        "mt-3 whitespace-pre-wrap break-words border-t border-slate-100 pt-3 text-sm text-slate-600";

      observacion.textContent = registro.observacion;

      tarjeta.appendChild(observacion);

      lista.appendChild(tarjeta);
    }

    mostrar("med-modal-historial", true);
  }

  // ===========================================
  // MOSTRAR MONTO VIGENTE
  // ===========================================

  function renderizarMontoVigente(detalle: DetalleMontoEquipoDiseno): void {
    texto("med-modal-monto-vigente", formatearMoneda(detalle.monto_asignado));

    texto("med-modal-observacion-vigente", detalle.observacion);

    mostrar("med-modal-vigente", true);
  }

  // ===========================================
  // PREVISUALIZAR AJUSTE
  // ===========================================

  function actualizarPrevisualizacion(): void {
    if (modo !== "actualizar" || !detalleActual) {
      return;
    }

    const destino = elemento("med-modal-diferencia");

    try {
      const diferencia = calcularDiferenciaMontoEquipoDiseno(
        detalleActual.monto_asignado,
        inputMonto.value,
      );

      const centimos = solesACentimos(diferencia);

      destino.className = "mt-2 text-xl font-semibold";

      if (centimos > 0n) {
        destino.classList.add("text-amber-700");

        destino.textContent = `+ ${formatearMoneda(diferencia)}`;
      } else if (centimos < 0n) {
        destino.classList.add("text-emerald-700");

        destino.textContent = formatearMoneda(diferencia);
      } else {
        destino.classList.add("text-slate-700");

        destino.textContent = formatearMoneda("0.00");
      }

      mostrar("med-modal-ajuste", true);
    } catch {
      destino.textContent = "Ingrese un importe válido.";
    }
  }

  // ===========================================
  // ABRIR MODAL DE CREACION O EDICION
  // ===========================================

  async function abrir(
    semestre: EquiposDisenoSemestral,
    concepto: ConceptoEquipoDiseno,
    soloHistorial = false,
  ): Promise<void> {
    if (modal.open || ocupado) {
      return;
    }

    reiniciar();

    semestreActual = semestre;

    conceptoActual = concepto;

    const registro = obtenerRegistro(semestre, concepto);

    modo = soloHistorial ? "historial" : registro ? "actualizar" : "crear";

    const etiqueta = ETIQUETAS_CONCEPTO_EQUIPO_DISENO[concepto];

    texto(
      "med-modal-titulo",
      modo === "crear"
        ? "Registrar monto asignado"
        : modo === "historial"
          ? "Historial económico"
          : "Modificar monto asignado",
    );

    texto("med-modal-subtitulo", `${semestre.semestre_codigo} — ${etiqueta}`);

    texto(
      "med-modal-observacion-label",
      modo === "actualizar" ? "Justificación del ajuste" : "Observación",
    );

    botonGuardar.textContent =
      modo === "crear" ? "Registrar monto" : "Guardar ajuste";

    modal.showModal();

    if (!registro) {
      if (soloHistorial) {
        bloqueado = true;

        mostrarMensaje("Este concepto todavía no tiene historial.", "aviso");

        mostrar("med-modal-formulario", false);

        mostrar("med-modal-guardar", false);

        actualizarControles();

        return;
      }

      inputMonto.focus();

      return;
    }

    establecerOcupado(true);

    mostrar("med-modal-cargando", true);

    mostrar("med-modal-formulario", false);

    try {
      const detalle = await consultarDetalleMontoEquipoDiseno(registro.id);

      if (
        detalle.semestre_id !== semestre.semestre_id ||
        detalle.concepto !== concepto
      ) {
        throw new Error(
          "El detalle recibido no corresponde al concepto seleccionado.",
        );
      }

      detalleActual = detalle;

      renderizarMontoVigente(detalle);

      renderizarHistorial(detalle.historial);

      if (modo === "historial") {
        mostrar("med-modal-guardar", false);

        mostrar("med-modal-formulario", true);

        inputMonto.value = detalle.monto_asignado;

        inputObservacion.value = detalle.observacion;

        bloqueado = true;
      } else {
        mostrar("med-modal-formulario", true);

        inputMonto.value = detalle.monto_asignado;

        inputObservacion.value = "";

        actualizarPrevisualizacion();
      }
    } catch (error) {
      bloqueado = true;

      mostrarMensaje(
        error instanceof Error
          ? error.message
          : "No se pudo consultar el registro.",
      );
    } finally {
      mostrar("med-modal-cargando", false);

      establecerOcupado(false);
    }
  }

  // ===========================================
  // GUARDAR MONTO
  // ===========================================

  formulario.addEventListener("submit", async (evento) => {
    evento.preventDefault();

    if (
      ocupado ||
      bloqueado ||
      modo === "historial" ||
      !semestreActual ||
      !conceptoActual
    ) {
      return;
    }

    ocultarMensaje();

    let operacion: Parameters<typeof ejecutarOperacionMontoEquipoDiseno>[0];

    // Validar localmente antes de enviar.

    try {
      if (modo === "crear") {
        const datos = validarCrearMontoEquipoDisenoInput({
          semestre_id: semestreActual.semestre_id,

          concepto: conceptoActual,

          monto_asignado: inputMonto.value,

          observacion: inputObservacion.value,
        });

        operacion = {
          accion: "crear",
          ...datos,
        };
      } else {
        if (!detalleActual) {
          throw new Error("No se dispone del registro vigente.");
        }

        validarAjusteMontoEquipoDiseno(
          detalleActual.monto_asignado,
          inputMonto.value,
          inputObservacion.value,
        );

        const datos = validarActualizarMontoEquipoDisenoInput({
          monto_equipo_id: detalleActual.id,

          updated_at_esperado: detalleActual.updated_at,

          monto_asignado: inputMonto.value,

          observacion: inputObservacion.value,
        });

        operacion = {
          accion: "actualizar",
          ...datos,
        };
      }
    } catch (error) {
      const codigo = error instanceof Error ? error.message : "";

      const mensajes: Record<string, string> = {
        MONTO_EQUIPO_DISENO_INVALIDO:
          "Ingrese un monto válido con un máximo de dos decimales.",

        JUSTIFICACION_MONTO_EQUIPO_REQUERIDA:
          "Ingrese una observación o justificación válida.",

        MONTO_EQUIPO_DISENO_SIN_CAMBIOS:
          "El nuevo monto debe ser diferente del importe vigente.",
      };

      mostrarMensaje(
        Object.hasOwn(mensajes, codigo)
          ? mensajes[codigo]
          : "Verifique los datos ingresados.",
      );

      return;
    }

    const confirmar = window.confirm(
      modo === "crear"
        ? "¿Desea registrar este monto asignado?"
        : "¿Desea guardar el ajuste económico? El cambio quedará registrado en el historial.",
    );

    if (!confirmar) {
      return;
    }

    establecerOcupado(true);

    const etiquetaOriginal = botonGuardar.textContent ?? "Guardar";

    botonGuardar.textContent = "Guardando...";

    try {
      const resultado = await ejecutarOperacionMontoEquipoDiseno(operacion);

      const registros = await consultarEquiposDisenoSemestrales();

      opciones.alActualizar(registros);

      opciones.alConfirmar(resultado.mensaje);

      modal.close();
    } catch (error) {
      // No reenviar automaticamente una
      // operacion cuyo resultado es incierto.

      bloqueado = true;

      const mensaje =
        error instanceof Error
          ? error.message
          : "No se pudo confirmar el registro.";

      mostrarMensaje(
        `${mensaje} Cierre el formulario y actualice la página antes de realizar otra operación.`,
        "aviso",
      );

      opciones.alRequerirRecarga(
        "Consulte nuevamente la información económica antes de realizar otro registro.",
      );
    } finally {
      botonGuardar.textContent = etiquetaOriginal;

      establecerOcupado(false);
    }
  });

  // ===========================================
  // EVENTOS
  // ===========================================

  inputMonto.addEventListener("input", actualizarPrevisualizacion);

  botonCerrar.addEventListener("click", () => {
    if (!ocupado) {
      modal.close();
    }
  });

  botonCancelar.addEventListener("click", () => {
    if (!ocupado) {
      modal.close();
    }
  });

  modal.addEventListener("cancel", (evento) => {
    if (ocupado) {
      evento.preventDefault();
    }
  });

  return {
    abrir,
  };
}
