import type {
  DetalleDesembolsos,
  RegistrarDesembolsoInput,
  ResultadoCalculoDesembolso,
} from "../types/desembolso";

import type { RemuneracionResumen } from "../types/remuneracion";

import { ETIQUETAS_ESTADO_PAGO } from "../types/remuneracion";

import {
  calcularDesembolso,
  validarModalidadPago,
  validarFechaDesembolso,
  obtenerFechaActualPeru,
  validarRegistrarDesembolsoInput,
  sumarDesembolsos,
} from "../utils/desembolsos";

import { formatearMoneda, solesACentimos } from "../utils/moneda";

import {
  consultarDetalleDesembolsos,
  consultarDesembolsoPorOperacion,
  ejecutarRegistroDesembolso,
  ErrorApiDesembolso,
} from "./desembolsos-api";

// =============================================
// CONFIGURACION
// =============================================

interface ConfiguracionModalDesembolso {
  alActualizar: (registro: RemuneracionResumen) => void;

  alConfirmar: (mensaje: string) => void;
}

// =============================================
// INICIALIZAR CONTROLADOR
// =============================================

export function inicializarModalDesembolso(
  configuracion: ConfiguracionModalDesembolso,
) {
  // =========================================
  // REFERENCIAS DOM
  // =========================================

  function elemento<T extends HTMLElement>(id: string): T {
    const referencia = document.getElementById(id);

    if (!referencia) {
      throw new Error(`Elemento no encontrado: ${id}`);
    }

    return referencia as T;
  }

  function texto(id: string, valor: string | number): void {
    elemento(id).textContent = String(valor);
  }

  function visible(id: string, mostrar: boolean): void {
    elemento(id).classList.toggle("hidden", !mostrar);
  }

  function moneda(valor: string | null): string {
    return valor === null ? "—" : formatearMoneda(valor);
  }

  const modal = elemento<HTMLDialogElement>("modal-desembolso");

  const formulario = elemento<HTMLFormElement>("des-formulario");

  const modalidad = elemento<HTMLSelectElement>("des-modalidad");

  const fecha = elemento<HTMLInputElement>("des-fecha");

  const montoParcial = elemento<HTMLInputElement>("des-monto-parcial");

  const referencia = elemento<HTMLInputElement>("des-referencia");

  const observacion = elemento<HTMLTextAreaElement>("des-observacion");

  const confirmar = elemento<HTMLInputElement>("des-confirmar");

  const guardar = elemento<HTMLButtonElement>("des-guardar");

  const verificar = elemento<HTMLButtonElement>("des-verificar-operacion");

  const reintentar = elemento<HTMLButtonElement>("des-reintentar-operacion");

  // =========================================
  // ESTADO INTERNO
  // =========================================

  let detalleActual: DetalleDesembolsos | null = null;

  let consultaActual: AbortController | null = null;

  let operacionPendiente: RegistrarDesembolsoInput | null = null;

  let operacionEnCurso = false;

  let requiereRecarga = false;

  const claveAlmacenamiento = "simra-desembolso-pendiente-v1";

  // =========================================
  // RECUPERACION DE OPERACIONES
  // =========================================

  function recuperarOperacionPendiente(): RegistrarDesembolsoInput | null {
    const contenido = sessionStorage.getItem(claveAlmacenamiento);

    if (!contenido) {
      return null;
    }

    return validarRegistrarDesembolsoInput(JSON.parse(contenido));
  }

  function conservarOperacion(operacion: RegistrarDesembolsoInput): void {
    sessionStorage.setItem(
      claveAlmacenamiento,

      JSON.stringify(operacion),
    );

    operacionPendiente = operacion;
  }

  function limpiarOperacion(): void {
    sessionStorage.removeItem(claveAlmacenamiento);

    operacionPendiente = null;

    visible("des-recuperacion", false);
  }

  function mostrarRecuperacion(): void {
    visible(
      "des-recuperacion",

      operacionPendiente !== null,
    );

    if (operacionPendiente) {
      texto(
        "des-operacion-pendiente",

        operacionPendiente.operacion_id,
      );
    }
  }

  // =========================================
  // MENSAJES
  // =========================================

  function mostrarMensaje(
    mensaje: string,

    tipo: "error" | "exito" | "aviso",
  ): void {
    const destino = elemento("des-mensaje");

    destino.className = "mb-4 rounded-lg border px-4 py-3 text-sm";

    if (tipo === "error") {
      destino.classList.add("border-red-200", "bg-red-50", "text-red-700");
    } else if (tipo === "exito") {
      destino.classList.add(
        "border-emerald-200",
        "bg-emerald-50",
        "text-emerald-700",
      );
    } else {
      destino.classList.add(
        "border-amber-200",
        "bg-amber-50",
        "text-amber-700",
      );
    }

    destino.textContent = mensaje;
  }

  function ocultarMensaje(): void {
    visible("des-mensaje", false);

    texto("des-mensaje", "");
  }

  function mensajeError(error: unknown): string {
    return error instanceof Error
      ? error.message
      : "No se pudo completar la operación.";
  }

  // =========================================
  // CONSTRUIR HISTORIAL
  // =========================================

  function celda(
    fila: HTMLTableRowElement,

    valor: string,

    clase = "",
  ): HTMLTableCellElement {
    const td = document.createElement("td");

    td.className = `px-3 py-3 align-top ${clase}`;

    td.textContent = valor;

    fila.appendChild(td);

    return td;
  }

  function renderizarHistorial(detalle: DetalleDesembolsos): void {
    const destino = elemento<HTMLTableSectionElement>("des-tabla-historial");

    destino.replaceChildren();

    texto(
      "des-total-registros",

      `${detalle.total_desembolsos} registros`,
    );

    texto(
      "des-total-historial",

      moneda(sumarDesembolsos(detalle.desembolsos)),
    );

    if (detalle.desembolsos.length === 0) {
      const fila = document.createElement("tr");

      const td = celda(
        fila,

        "No existen desembolsos registrados.",

        "py-6 text-center text-slate-500",
      );

      td.colSpan = 5;

      destino.appendChild(fila);

      return;
    }

    for (const desembolso of detalle.desembolsos) {
      const fila = document.createElement("tr");

      const fechaPago = desembolso.fecha.split("-").reverse().join("/");

      const fechaRegistro = new Date(desembolso.created_at).toLocaleString(
        "es-PE",
        {
          timeZone: "America/Lima",

          dateStyle: "short",

          timeStyle: "short",
        },
      );

      celda(fila, fechaPago);

      celda(
        fila,

        moneda(desembolso.monto),

        "whitespace-nowrap text-right font-medium",
      );

      celda(
        fila,

        desembolso.referencia ?? "—",
      );

      celda(
        fila,

        desembolso.observacion ?? "—",
      );

      celda(fila, fechaRegistro);

      destino.appendChild(fila);
    }
  }

  // =========================================
  // CALCULAR PREVISUALIZACION
  // =========================================

  const mensajesCalculo: Record<string, string> = {
    MONTO_DESEMBOLSO_INVALIDO:
      "Ingrese un importe mayor que cero, con un máximo de dos decimales.",

    DESEMBOLSO_SUPERA_SALDO_PENDIENTE:
      "El importe ingresado supera el saldo pendiente.",

    REMUNERACION_SIN_SALDO_PENDIENTE:
      "La remuneración no tiene saldo pendiente.",

    FECHA_DESEMBOLSO_INVALIDA: "Seleccione una fecha válida que no sea futura.",

    SALDO_DESEMBOLSO_INCONSISTENTE:
      "Existe una inconsistencia en los saldos económicos.",
  };

  function actualizarPrevisualizacion(): ResultadoCalculoDesembolso | null {
    guardar.disabled = true;

    if (!detalleActual || requiereRecarga) {
      return null;
    }

    texto(
      "des-preview-saldo-anterior",

      moneda(detalleActual.saldo_pendiente),
    );

    try {
      const resultado = calcularDesembolso({
        monto_remuneracion: detalleActual.remuneracion.monto,

        monto_desembolsado: detalleActual.remuneracion.monto_desembolsado,

        modalidad_pago: validarModalidadPago(modalidad.value),

        monto_parcial:
          modalidad.value === "parcial" ? montoParcial.value.trim() : null,
      });

      texto(
        "des-preview-nuevo-pago",

        moneda(resultado.monto_desembolso),
      );

      texto(
        "des-preview-total-pagado",

        moneda(resultado.monto_desembolsado_final),
      );

      texto(
        "des-preview-saldo-final",

        moneda(resultado.saldo_pendiente_final),
      );

      validarFechaDesembolso(fecha.value);

      visible("des-preview-error", false);

      guardar.disabled =
        operacionEnCurso || operacionPendiente !== null || !confirmar.checked;

      return resultado;
    } catch (error) {
      const codigo = mensajeError(error);

      texto("des-preview-nuevo-pago", "—");

      texto("des-preview-total-pagado", "—");

      texto("des-preview-saldo-final", "—");

      texto(
        "des-preview-error",

        mensajesCalculo[codigo] ?? codigo,
      );

      visible("des-preview-error", true);

      return null;
    }
  }

  // =========================================
  // CONTROLAR BLOQUEOS
  // =========================================

  function actualizarControles(): void {
    const bloqueo =
      operacionEnCurso || operacionPendiente !== null || requiereRecarga;

    const esParcial = modalidad.value === "parcial";

    visible(
      "des-campo-monto-parcial",

      esParcial,
    );

    modalidad.disabled = bloqueo;

    fecha.disabled = bloqueo;

    montoParcial.disabled = bloqueo || !esParcial;

    montoParcial.required = esParcial;

    referencia.disabled = bloqueo;

    observacion.disabled = bloqueo;

    confirmar.disabled = bloqueo;

    elemento<HTMLButtonElement>("des-restablecer").disabled = bloqueo;

    elemento<HTMLButtonElement>("des-cerrar-modal").disabled = operacionEnCurso;

    elemento<HTMLButtonElement>("des-cerrar-footer").disabled =
      operacionEnCurso;

    verificar.disabled = operacionEnCurso || !operacionPendiente;

    reintentar.disabled = operacionEnCurso || !operacionPendiente;

    mostrarRecuperacion();

    actualizarPrevisualizacion();
  }

  // =========================================
  // RESTABLECER FORMULARIO
  // =========================================

  function restablecerFormulario(): void {
    modalidad.value = "completo";

    fecha.max = obtenerFechaActualPeru();

    fecha.value = fecha.max;

    montoParcial.value = "";

    referencia.value = "";

    observacion.value = "";

    confirmar.checked = false;

    actualizarControles();
  }

  // =========================================
  // MOSTRAR DETALLE ECONOMICO
  // =========================================

  function renderizarDetalle(detalle: DetalleDesembolsos): void {
    detalleActual = detalle;

    texto("des-semestre", detalle.semestre_codigo);

    texto("des-facultad", detalle.facultad_nombre);

    texto("des-escuela", detalle.escuela_nombre);

    texto("des-curso", detalle.curso_nombre);

    texto("des-ciclo", detalle.ciclo);

    texto("des-docente", detalle.docente_nombre);

    texto("des-responsabilidad", detalle.responsabilidad_nombre);

    texto("des-cantidad", detalle.cantidad_realizada);

    texto(
      "des-estado-administrativo",

      detalle.remuneracion.estado_administrativo,
    );

    texto(
      "des-estado-pago",

      detalle.estado_pago ? ETIQUETAS_ESTADO_PAGO[detalle.estado_pago] : "—",
    );

    texto(
      "des-monto-base",

      moneda(detalle.monto_base),
    );

    texto(
      "des-monto-descuento",

      moneda(detalle.monto_descuento),
    );

    texto(
      "des-monto-reconocido",

      moneda(detalle.monto_final),
    );

    texto(
      "des-monto-desembolsado",

      moneda(detalle.monto_desembolsado),
    );

    texto(
      "des-monto-pendiente",

      moneda(detalle.saldo_pendiente),
    );

    // IDENTIFICADORES

    elemento<HTMLInputElement>("des-remuneracion-id").value =
      detalle.remuneracion.id;

    elemento<HTMLInputElement>("des-version-remuneracion").value =
      detalle.remuneracion.updated_at;

    // DISPONIBILIDAD DEL SALDO

    const tieneSaldo = solesACentimos(detalle.saldo_pendiente ?? "0.00") > 0n;

    visible(
      "des-seccion-formulario",

      tieneSaldo,
    );

    visible(
      "des-sin-saldo",

      !tieneSaldo,
    );

    texto(
      "des-ayuda-monto",

      `Saldo disponible: ${moneda(detalle.saldo_pendiente)}`,
    );

    renderizarHistorial(detalle);

    restablecerFormulario();

    visible("des-cargando", false);

    visible("des-contenido", true);
  }

  // =========================================
  // ACTUALIZAR TABLA PRINCIPAL
  // =========================================

  function notificarActualizacion(detalle: DetalleDesembolsos): void {
    const {
      remuneracion: _remuneracion,

      desembolsos: _desembolsos,

      total_desembolsos: _total,

      ...resumen
    } = detalle;

    configuracion.alActualizar(resumen);
  }

  // =========================================
  // ABRIR MODAL
  // =========================================

  async function abrir(remuneracionId: string): Promise<void> {
    if (operacionEnCurso) {
      return;
    }

    consultaActual?.abort();

    const controlador = new AbortController();

    consultaActual = controlador;

    detalleActual = null;

    requiereRecarga = false;

    ocultarMensaje();

    visible("des-contenido", false);

    visible("des-recuperacion", false);

    visible("des-cargando", true);

    if (!modal.open) {
      modal.showModal();
    }

    try {
      operacionPendiente = recuperarOperacionPendiente();

      // Si existe una operacion pendiente
      // de otra remuneracion, recuperar
      // primero esa operacion.

      const idConsulta = operacionPendiente?.remuneracion_id ?? remuneracionId;

      const detalle = await consultarDetalleDesembolsos(
        idConsulta,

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

      if (operacionPendiente) {
        mostrarMensaje(
          "Existe una operación pendiente de confirmación. Verifíquela antes de registrar otro pago.",

          "aviso",
        );
      }
    } catch (error) {
      if (controlador.signal.aborted) {
        return;
      }

      visible("des-cargando", false);

      requiereRecarga = true;

      mostrarMensaje(
        mensajeError(error),

        "error",
      );

      actualizarControles();
    }
  }

  // =========================================
  // CONFIRMAR RESULTADO DEL PAGO
  // =========================================

  async function confirmarResultado(remuneracionId: string): Promise<void> {
    try {
      limpiarOperacion();

      const detalle = await consultarDetalleDesembolsos(remuneracionId);

      renderizarDetalle(detalle);

      notificarActualizacion(detalle);

      mostrarMensaje(
        "Desembolso registrado correctamente.",

        "exito",
      );

      configuracion.alConfirmar("Desembolso registrado correctamente.");
    } catch {
      requiereRecarga = true;

      visible("des-contenido", false);

      mostrarMensaje(
        "El desembolso está confirmado, pero no se pudo actualizar la información. Recargue la página antes de continuar.",

        "aviso",
      );
    }
  }

  // =========================================
  // ENVIAR OPERACION DE PAGO
  // =========================================

  async function enviarOperacion(
    operacion: RegistrarDesembolsoInput,
  ): Promise<void> {
    if (operacionEnCurso) {
      return;
    }

    operacionEnCurso = true;

    ocultarMensaje();

    actualizarControles();

    try {
      await ejecutarRegistroDesembolso(operacion);

      await confirmarResultado(operacion.remuneracion_id);
    } catch (error) {
      // Ante cualquier error, comprobar
      // si el pago fue realmente registrado.

      try {
        const existente = await consultarDesembolsoPorOperacion(
          operacion.operacion_id,
        );

        if (existente) {
          if (
            existente.remuneracion_id === operacion.remuneracion_id &&
            existente.monto === operacion.monto &&
            existente.fecha === operacion.fecha &&
            existente.referencia === operacion.referencia &&
            existente.observacion === operacion.observacion
          ) {
            await confirmarResultado(operacion.remuneracion_id);

            return;
          }

          mostrarMensaje(
            "El identificador corresponde a un desembolso con datos diferentes. Revise la operación antes de continuar.",

            "error",
          );

          return;
        }

        // Un rechazo de validacion o
        // conflicto confirmado no genero
        // el nuevo desembolso.

        if (
          error instanceof ErrorApiDesembolso &&
          [400, 403, 409, 415].includes(error.status)
        ) {
          limpiarOperacion();

          requiereRecarga = true;

          visible("des-contenido", false);

          mostrarMensaje(
            `${error.message} Cierre el modal y consulte nuevamente la información.`,

            "error",
          );

          return;
        }
      } catch {
        // Resultado aun desconocido.
        // Conservar la operacion original.
      }

      mostrarMensaje(
        "No se pudo confirmar el registro. Verifique la operación o reintente utilizando el mismo identificador.",

        "aviso",
      );
    } finally {
      operacionEnCurso = false;

      actualizarControles();
    }
  }

  // =========================================
  // REGISTRAR NUEVO DESEMBOLSO
  // =========================================

  formulario.addEventListener(
    "submit",

    async (evento) => {
      evento.preventDefault();

      if (
        !detalleActual ||
        operacionEnCurso ||
        operacionPendiente ||
        requiereRecarga ||
        !confirmar.checked
      ) {
        return;
      }

      const resultado = actualizarPrevisualizacion();

      if (!resultado) {
        return;
      }

      try {
        const operacion = validarRegistrarDesembolsoInput({
          remuneracion_id: detalleActual.remuneracion.id,

          updated_at_esperado: detalleActual.remuneracion.updated_at,

          operacion_id: crypto.randomUUID(),

          fecha: fecha.value,

          monto: resultado.monto_desembolso,

          referencia: referencia.value.trim() || null,

          observacion: observacion.value.trim() || null,
        });

        // Guardar antes de enviar para
        // recuperar la operacion si falla
        // la comunicacion.

        conservarOperacion(operacion);

        await enviarOperacion(operacion);
      } catch (error) {
        mostrarMensaje(
          mensajeError(error),

          "error",
        );
      }
    },
  );

  // =========================================
  // VERIFICAR OPERACION PENDIENTE
  // =========================================

  verificar.addEventListener(
    "click",

    async () => {
      if (!operacionPendiente || operacionEnCurso) {
        return;
      }

      const operacion = operacionPendiente;

      operacionEnCurso = true;

      actualizarControles();

      try {
        const desembolso = await consultarDesembolsoPorOperacion(
          operacion.operacion_id,
        );

        if (!desembolso) {
          mostrarMensaje(
            "Todavía no se encontró el desembolso. Puede reintentar el mismo registro sin generar un nuevo identificador.",

            "aviso",
          );

          return;
        }

        if (
          desembolso.remuneracion_id !== operacion.remuneracion_id ||
          desembolso.monto !== operacion.monto ||
          desembolso.fecha !== operacion.fecha ||
          desembolso.referencia !== operacion.referencia ||
          desembolso.observacion !== operacion.observacion
        ) {
          throw new Error(
            "Los datos de la operación no coinciden con el desembolso registrado.",
          );
        }

        await confirmarResultado(operacion.remuneracion_id);
      } catch (error) {
        mostrarMensaje(
          mensajeError(error),

          "error",
        );
      } finally {
        operacionEnCurso = false;

        actualizarControles();
      }
    },
  );

  // =========================================
  // REINTENTAR MISMA OPERACION
  // =========================================

  reintentar.addEventListener(
    "click",

    async () => {
      if (!operacionPendiente || operacionEnCurso) {
        return;
      }

      await enviarOperacion(operacionPendiente);
    },
  );

  // =========================================
  // EVENTOS DEL FORMULARIO
  // =========================================

  modalidad.addEventListener(
    "change",

    () => {
      confirmar.checked = false;

      actualizarControles();
    },
  );

  for (const campo of [montoParcial, fecha, referencia, observacion]) {
    campo.addEventListener(
      "input",

      () => {
        confirmar.checked = false;

        actualizarPrevisualizacion();
      },
    );
  }

  confirmar.addEventListener(
    "change",

    actualizarPrevisualizacion,
  );

  elemento("des-restablecer").addEventListener(
    "click",

    () => {
      ocultarMensaje();

      restablecerFormulario();
    },
  );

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

  elemento("des-cerrar-modal").addEventListener("click", cerrar);

  elemento("des-cerrar-footer").addEventListener("click", cerrar);

  modal.addEventListener(
    "cancel",

    (evento) => {
      evento.preventDefault();

      cerrar();
    },
  );

  // =========================================
  // INTERFAZ PUBLICA DEL CONTROLADOR
  // =========================================

  return {
    abrir,

    cerrar,
  };
}
