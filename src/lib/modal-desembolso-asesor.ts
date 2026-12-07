import {
  ETIQUETAS_TIPO_ASESOR,
  ETIQUETAS_MODALIDAD_ASESORIA,
  type ServicioAsesorDetalle,
  type ServicioAsesorResumen,
  type RegistrarDesembolsoAsesorInput,
  type ResultadoCalculoDesembolsoAsesor,
} from "../types/asesor";

import { ETIQUETAS_ESTADO_PAGO } from "../types/remuneracion";

import {
  calcularDesembolsoAsesor,
  validarRegistrarDesembolsoAsesorInput,
  sumarDesembolsosAsesor,
} from "../utils/asesores";

import { obtenerFechaActualPeru } from "../utils/desembolsos";

import { formatearMoneda, solesACentimos } from "../utils/moneda";

import {
  consultarDetalleServicioAsesor,
  consultarDesembolsoAsesorPorOperacion,
  ErrorApiAsesor,
} from "./asesores-api";

import {
  ejecutarOperacionPendienteAsesor,
  limpiarOperacionPendienteAsesor,
} from "./operaciones-pendientes-asesores";

// =============================================
// CONFIGURACION
// =============================================

interface ConfiguracionModalDesembolsoAsesor {
  alActualizar: (servicio: ServicioAsesorResumen) => void;

  alConfirmar: (mensaje: string) => void;

  alRequerirRecarga: () => void;
}

// =============================================
// INICIALIZAR MODAL
// =============================================

export function inicializarModalDesembolsoAsesor(
  configuracion: ConfiguracionModalDesembolsoAsesor,
) {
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

  function visible(id: string, mostrar: boolean): void {
    elemento(id).classList.toggle("hidden", !mostrar);
  }

  function fechaCorta(valor: string): string {
    return valor.split("-").reverse().join("/");
  }

  // =========================================
  // REFERENCIAS DOM
  // =========================================

  const modal = elemento<HTMLDialogElement>("modal-desembolso-asesor");

  const formulario = elemento<HTMLFormElement>("asp-formulario");

  const modalidad = elemento<HTMLSelectElement>("asp-modalidad-pago");

  const fecha = elemento<HTMLInputElement>("asp-fecha");

  const monto = elemento<HTMLInputElement>("asp-monto-pago");

  const referencia = elemento<HTMLInputElement>("asp-referencia");

  const observacion = elemento<HTMLTextAreaElement>("asp-observacion");

  const confirmar = elemento<HTMLInputElement>("asp-confirmar");

  const guardar = elemento<HTMLButtonElement>("asp-guardar");

  const tablaHistorial = elemento<HTMLTableSectionElement>(
    "asp-tabla-historial",
  );

  // =========================================
  // ESTADO INTERNO
  // =========================================

  let detalleActual: ServicioAsesorDetalle | null = null;

  let consultaActual: AbortController | null = null;

  let operacionEnCurso = false;

  let requiereRecarga = false;

  // =========================================
  // MENSAJES
  // =========================================

  function mostrarMensaje(
    mensaje: string,
    tipo: "exito" | "error" | "aviso",
  ): void {
    const destino = elemento("asp-mensaje");

    destino.className = "mb-4 rounded-lg border px-4 py-3 text-sm";

    const clases = {
      exito: ["border-emerald-200", "bg-emerald-50", "text-emerald-700"],

      error: ["border-red-200", "bg-red-50", "text-red-700"],

      aviso: ["border-amber-200", "bg-amber-50", "text-amber-800"],
    };

    destino.classList.add(...clases[tipo]);

    destino.textContent = mensaje;
  }

  function ocultarMensaje(): void {
    visible("asp-mensaje", false);

    texto("asp-mensaje", "");
  }

  function mensajeError(error: unknown): string {
    const codigo = error instanceof Error ? error.message : "";

    const mensajes: Record<string, string> = {
      MONTO_DESEMBOLSO_ASESOR_INVALIDO:
        "Ingrese un importe positivo y con un máximo de dos decimales.",

      FECHA_DESEMBOLSO_ASESOR_INVALIDA:
        "Ingrese una fecha válida que no sea futura.",

      DESEMBOLSO_ASESOR_SUPERA_SALDO:
        "El desembolso supera el saldo pendiente.",

      ASESORIA_SIN_SALDO_PENDIENTE: "La asesoría no tiene saldo pendiente.",

      SALDO_ASESORIA_INVALIDO:
        "La información financiera presenta inconsistencias.",
    };

    return mensajes[codigo] ?? (codigo || "No se pudo completar la operación.");
  }

  // =========================================
  // VERIFICAR SALDO
  // =========================================

  function tieneSaldoPendiente(): boolean {
    return (
      detalleActual !== null &&
      solesACentimos(detalleActual.saldo_pendiente) > 0n
    );
  }

  // =========================================
  // CALCULAR DESEMBOLSO
  // =========================================

  function obtenerCalculo(): ResultadoCalculoDesembolsoAsesor {
    if (!detalleActual) {
      throw new Error("SERVICIO_ASESOR_NO_ENCONTRADO");
    }

    if (modalidad.value !== "completo" && modalidad.value !== "parcial") {
      throw new Error("MODALIDAD_PAGO_INVALIDA");
    }

    return calcularDesembolsoAsesor({
      monto_total: detalleActual.monto_total,

      monto_desembolsado: detalleActual.monto_desembolsado,

      modalidad_pago: modalidad.value,

      monto_parcial: modalidad.value === "parcial" ? monto.value.trim() : null,
    });
  }

  // =========================================
  // CONSTRUIR OPERACION
  // =========================================

  function obtenerOperacion(
    operacionId: string,
  ): RegistrarDesembolsoAsesorInput {
    if (!detalleActual) {
      throw new Error("SERVICIO_ASESOR_NO_ENCONTRADO");
    }

    const calculo = obtenerCalculo();

    return validarRegistrarDesembolsoAsesorInput({
      pago_asesor_id: detalleActual.id,

      updated_at_esperado: detalleActual.updated_at,

      operacion_id: operacionId,

      fecha: fecha.value,

      monto: calculo.monto_desembolso,

      referencia: referencia.value,

      observacion: observacion.value,
    });
  }

  // =========================================
  // PREVISUALIZACION
  // =========================================

  function actualizarPrevisualizacion(): void {
    guardar.disabled = true;

    if (!detalleActual || requiereRecarga || !tieneSaldoPendiente()) {
      return;
    }

    texto(
      "asp-preview-anterior",
      formatearMoneda(detalleActual.saldo_pendiente),
    );

    try {
      const calculo = obtenerCalculo();

      texto("asp-preview-pago", formatearMoneda(calculo.monto_desembolso));

      texto(
        "asp-preview-acumulado",
        formatearMoneda(calculo.monto_desembolsado_final),
      );

      texto(
        "asp-preview-saldo",
        formatearMoneda(calculo.saldo_pendiente_final),
      );

      // Validar tambien los datos del registro.
      // Este UUID solo se utiliza en la validacion.

      obtenerOperacion("00000000-0000-4000-8000-000000000001");

      visible("asp-preview-error", false);

      guardar.disabled = operacionEnCurso || !confirmar.checked;
    } catch (error) {
      texto("asp-preview-error", mensajeError(error));

      visible("asp-preview-error", true);

      texto("asp-preview-pago", "—");

      texto("asp-preview-acumulado", "—");

      texto("asp-preview-saldo", "—");
    }
  }

  // =========================================
  // MODALIDAD DE PAGO
  // =========================================

  function actualizarModalidad(limpiarMontoParcial = false): void {
    if (!detalleActual) {
      return;
    }

    const esCompleto = modalidad.value === "completo";

    monto.readOnly = esCompleto;

    if (esCompleto) {
      monto.value = detalleActual.saldo_pendiente;

      texto(
        "asp-ayuda-monto",
        "Se registrará el pago de todo el saldo pendiente.",
      );
    } else {
      if (limpiarMontoParcial) {
        monto.value = "";
      }

      texto(
        "asp-ayuda-monto",
        `Importe máximo: ${formatearMoneda(detalleActual.saldo_pendiente)}.`,
      );
    }
  }

  // =========================================
  // BLOQUEAR CONTROLES
  // =========================================

  function actualizarControles(): void {
    const bloqueo =
      operacionEnCurso || requiereRecarga || !tieneSaldoPendiente();

    modalidad.disabled = bloqueo;

    fecha.disabled = bloqueo;

    monto.disabled = bloqueo;

    referencia.disabled = bloqueo;

    observacion.disabled = bloqueo;

    confirmar.disabled = bloqueo;

    elemento<HTMLButtonElement>("asp-restablecer").disabled = bloqueo;

    elemento<HTMLButtonElement>("asp-cerrar").disabled = operacionEnCurso;

    elemento<HTMLButtonElement>("asp-cerrar-footer").disabled =
      operacionEnCurso;

    actualizarPrevisualizacion();
  }

  // =========================================
  // RESTABLECER FORMULARIO
  // =========================================

  function restablecerFormulario(): void {
    formulario.reset();

    modalidad.value = "completo";

    const hoy = obtenerFechaActualPeru();

    fecha.value = hoy;

    fecha.max = hoy;

    referencia.value = "";

    observacion.value = "";

    confirmar.checked = false;

    visible("asp-preview-error", false);

    actualizarModalidad();

    actualizarControles();
  }

  // =========================================
  // HISTORIAL DE DESEMBOLSOS
  // =========================================

  function agregarCelda(
    fila: HTMLTableRowElement,
    valor: string,
    clase = "",
  ): HTMLTableCellElement {
    const celda = document.createElement("td");

    celda.className = `px-3 py-3 align-top ${clase}`;

    celda.textContent = valor;

    fila.appendChild(celda);

    return celda;
  }

  function renderizarHistorial(detalle: ServicioAsesorDetalle): void {
    tablaHistorial.replaceChildren();

    texto("asp-total-historial", `${detalle.desembolsos.length} desembolsos`);

    texto(
      "asp-historial-total",
      formatearMoneda(sumarDesembolsosAsesor(detalle.desembolsos)),
    );

    if (detalle.desembolsos.length === 0) {
      const fila = document.createElement("tr");

      const celda = agregarCelda(
        fila,
        "No existen desembolsos registrados.",
        "py-6 text-center text-slate-500",
      );

      celda.colSpan = 5;

      tablaHistorial.appendChild(fila);

      return;
    }

    for (const desembolso of detalle.desembolsos) {
      const fila = document.createElement("tr");

      const fechaRegistro = new Date(desembolso.created_at).toLocaleString(
        "es-PE",
        {
          timeZone: "America/Lima",

          dateStyle: "short",

          timeStyle: "short",
        },
      );

      agregarCelda(fila, fechaCorta(desembolso.fecha), "whitespace-nowrap");

      agregarCelda(fila, desembolso.referencia ?? "—");

      agregarCelda(
        fila,
        formatearMoneda(desembolso.monto),
        "whitespace-nowrap text-right font-medium text-emerald-700",
      );

      agregarCelda(fila, desembolso.observacion ?? "—");

      agregarCelda(fila, fechaRegistro);

      tablaHistorial.appendChild(fila);
    }
  }

  // =========================================
  // RENDERIZAR DETALLE
  // =========================================

  function renderizarDetalle(detalle: ServicioAsesorDetalle): void {
    detalleActual = detalle;

    texto("asp-info-asesor", detalle.asesor_nombre);

    texto("asp-info-tipo", ETIQUETAS_TIPO_ASESOR[detalle.tipo_asesor]);

    texto("asp-info-semestre", detalle.semestre_codigo);

    texto("asp-info-facultad", detalle.facultad_nombre);

    texto("asp-info-escuela", detalle.escuela_nombre);

    texto(
      "asp-info-modalidad",
      ETIQUETAS_MODALIDAD_ASESORIA[detalle.modalidad],
    );

    texto("asp-info-cantidad", detalle.cantidad);

    texto("asp-info-tarifa", formatearMoneda(detalle.monto_unitario));

    texto("asp-info-estado", detalle.estado_administrativo);

    texto("asp-monto-total", formatearMoneda(detalle.monto_total));

    texto(
      "asp-monto-desembolsado",
      formatearMoneda(detalle.monto_desembolsado),
    );

    texto("asp-monto-pendiente", formatearMoneda(detalle.saldo_pendiente));

    texto("asp-monto-estado", ETIQUETAS_ESTADO_PAGO[detalle.estado_pago]);

    const tieneSaldo = tieneSaldoPendiente();

    visible("asp-seccion-formulario", tieneSaldo);

    visible("asp-sin-saldo", !tieneSaldo);

    if (!tieneSaldo) {
      texto(
        "asp-sin-saldo",

        detalle.estado_pago === "sin_importe"
          ? "Esta asesoría no tiene un importe económico pendiente de desembolso."
          : "Esta asesoría se encuentra totalmente pagada.",
      );
    }

    renderizarHistorial(detalle);

    restablecerFormulario();

    visible("asp-cargando", false);

    visible("asp-contenido", true);
  }

  // =========================================
  // ACTUALIZAR PAGINA PRINCIPAL
  // =========================================

  function notificarActualizacion(detalle: ServicioAsesorDetalle): void {
    const {
      historial: _historial,
      desembolsos: _desembolsos,
      total_desembolsos: _total,
      ...resumen
    } = detalle;

    configuracion.alActualizar(resumen);
  }

  // =========================================
  // ABRIR MODAL
  // =========================================

  async function abrir(servicioId: string): Promise<void> {
    if (operacionEnCurso || requiereRecarga) {
      return;
    }

    consultaActual?.abort();

    const controlador = new AbortController();

    consultaActual = controlador;

    detalleActual = null;

    ocultarMensaje();

    visible("asp-contenido", false);

    visible("asp-cargando", true);

    if (!modal.open) {
      modal.showModal();
    }

    try {
      const detalle = await consultarDetalleServicioAsesor(
        servicioId,
        controlador.signal,
      );

      if (
        controlador.signal.aborted ||
        consultaActual !== controlador ||
        !modal.open
      ) {
        return;
      }

      renderizarDetalle(detalle);

      notificarActualizacion(detalle);
    } catch (error) {
      if (controlador.signal.aborted) {
        return;
      }

      visible("asp-cargando", false);

      mostrarMensaje(mensajeError(error), "error");
    }
  }

  // =========================================
  // VERIFICAR OPERACION REGISTRADA
  // =========================================

  async function verificarOperacion(
    entrada: RegistrarDesembolsoAsesorInput,
  ): Promise<boolean> {
    try {
      const desembolso = await consultarDesembolsoAsesorPorOperacion(
        entrada.operacion_id,
      );

      if (!desembolso) {
        return false;
      }

      return (
        desembolso.operacion_id === entrada.operacion_id &&
        desembolso.pago_asesor_id === entrada.pago_asesor_id &&
        desembolso.fecha === entrada.fecha &&
        solesACentimos(desembolso.monto) === solesACentimos(entrada.monto) &&
        desembolso.referencia === entrada.referencia &&
        desembolso.observacion === entrada.observacion
      );
    } catch {
      return false;
    }
  }

  // =========================================
  // ACTUALIZAR DESPUES DEL PAGO
  // =========================================

  async function confirmarDesembolso(
    entrada: RegistrarDesembolsoAsesorInput,
  ): Promise<void> {
    const detalle = await consultarDetalleServicioAsesor(
      entrada.pago_asesor_id,
    );

    if (
      !detalle.desembolsos.some(
        (registro) => registro.operacion_id === entrada.operacion_id,
      )
    ) {
      throw new Error("No se pudo verificar el desembolso en el historial.");
    }

    limpiarOperacionPendienteAsesor(entrada.operacion_id);

    renderizarDetalle(detalle);

    notificarActualizacion(detalle);

    const mensaje = "Desembolso registrado correctamente.";

    mostrarMensaje(mensaje, "exito");

    configuracion.alConfirmar(mensaje);
  }

  // =========================================
  // BLOQUEAR OPERACIONES INCIERTAS
  // =========================================

  function bloquearPorIncertidumbre(mensaje: string): void {
    requiereRecarga = true;

    mostrarMensaje(mensaje, "aviso");

    configuracion.alRequerirRecarga();
  }

  // =========================================
  // REGISTRAR DESEMBOLSO
  // =========================================

  formulario.addEventListener("submit", async (evento) => {
    evento.preventDefault();

    if (
      !detalleActual ||
      operacionEnCurso ||
      requiereRecarga ||
      !confirmar.checked
    ) {
      return;
    }

    actualizarPrevisualizacion();

    if (guardar.disabled) {
      return;
    }

    let entrada: RegistrarDesembolsoAsesorInput;

    try {
      entrada = obtenerOperacion(crypto.randomUUID());
    } catch (error) {
      mostrarMensaje(mensajeError(error), "error");

      return;
    }

    operacionEnCurso = true;

    ocultarMensaje();

    actualizarControles();

    let guardadoConfirmado = false;

    try {
      await ejecutarOperacionPendienteAsesor({
        accion: "registrar_desembolso",
        datos: entrada,
      });

      guardadoConfirmado = true;

      await confirmarDesembolso(entrada);
    } catch (error) {
      if (guardadoConfirmado) {
        bloquearPorIncertidumbre(
          `El desembolso fue registrado, pero no se pudo actualizar la información. Recargue la página. Operación: ${entrada.operacion_id}`,
        );
      } else if (error instanceof ErrorApiAsesor && error.status === 400) {
        limpiarOperacionPendienteAsesor(entrada.operacion_id);

        mostrarMensaje(error.message, "error");

        confirmar.checked = false;
      } else {
        // Si la respuesta fue interrumpida,
        // consultar la operacion original.
        // No generar un segundo desembolso.

        const registrado = await verificarOperacion(entrada);

        if (registrado) {
          try {
            await confirmarDesembolso(entrada);
          } catch {
            bloquearPorIncertidumbre(
              `Se confirmó el desembolso, pero no se pudo actualizar el historial. Recargue la página. Operación: ${entrada.operacion_id}`,
            );
          }
        } else {
          bloquearPorIncertidumbre(
            `${mensajeError(error)} No repita el desembolso sin verificar el historial. Operación: ${entrada.operacion_id}`,
          );
        }
      }
    } finally {
      operacionEnCurso = false;

      actualizarControles();
    }
  });

  // =========================================
  // EVENTOS DEL FORMULARIO
  // =========================================

  function notificarCambio(): void {
    confirmar.checked = false;

    actualizarPrevisualizacion();
  }

  modalidad.addEventListener("change", () => {
    actualizarModalidad(true);

    notificarCambio();
  });

  fecha.addEventListener("change", notificarCambio);

  for (const campo of [monto, referencia, observacion]) {
    campo.addEventListener("input", notificarCambio);
  }

  confirmar.addEventListener("change", actualizarPrevisualizacion);

  elemento("asp-restablecer").addEventListener("click", () => {
    if (operacionEnCurso || requiereRecarga) {
      return;
    }

    ocultarMensaje();

    restablecerFormulario();
  });

  // =========================================
  // CERRAR MODAL
  // =========================================

  function cerrar(): void {
    if (operacionEnCurso) {
      return;
    }

    consultaActual?.abort();

    consultaActual = null;

    detalleActual = null;

    modal.close();
  }

  elemento("asp-cerrar").addEventListener("click", cerrar);

  elemento("asp-cerrar-footer").addEventListener("click", cerrar);

  modal.addEventListener("cancel", (evento) => {
    evento.preventDefault();

    cerrar();
  });

  return {
    abrir,
    cerrar,
  };
}
