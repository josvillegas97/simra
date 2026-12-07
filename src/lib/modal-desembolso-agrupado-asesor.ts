import {
  ETIQUETAS_MODALIDAD_ASESORIA,
  type ServicioAsesorResumen,
  type RegistrarDesembolsoAsesorAgrupadoInput,
} from "../types/asesor";

import {
  calcularDistribucionDesembolsoAsesor,
  validarRegistrarDesembolsoAsesorAgrupadoInput,
  validarMontoAsesoria,
  validarMontoDesembolsoAgrupadoAsesor,
  MAXIMO_DESEMBOLSOS_AGRUPADOS,
} from "../utils/asesores";

import {
  formatearMoneda,
  solesACentimos,
  centimosASolesTexto,
} from "../utils/moneda";

import { obtenerFechaActualPeru } from "../utils/desembolsos";

import {
  consultarServiciosAsesores,
  consultarDesembolsoAsesorAgrupado,
  ErrorApiAsesor,
} from "./asesores-api";

import {
  ejecutarOperacionPendienteAsesor,
  limpiarOperacionPendienteAsesor,
  existeOperacionPendienteAsesor,
} from "./operaciones-pendientes-asesores";

// =============================================
// CONFIGURACION
// =============================================

interface ConfiguracionModalDesembolsoAgrupado {
  alActualizar: (servicios: ServicioAsesorResumen[]) => void;

  alConfirmar: (mensaje: string) => void;

  alRequerirRecarga: () => void;
}

interface FilaDistribucion {
  servicio: ServicioAsesorResumen;
  seleccionar: HTMLInputElement;
  monto: HTMLInputElement;
  saldo: HTMLTableCellElement;
}

// =============================================
// INICIALIZAR MODAL
// =============================================

export function inicializarModalDesembolsoAgrupadoAsesor(
  configuracion: ConfiguracionModalDesembolsoAgrupado,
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

  // =========================================
  // REFERENCIAS DOM
  // =========================================

  const modal = elemento<HTMLDialogElement>("modal-desembolso-agrupado-asesor");

  const formulario = elemento<HTMLFormElement>("apa-formulario");

  const semestre = elemento<HTMLSelectElement>("apa-semestre");

  const asesor = elemento<HTMLSelectElement>("apa-asesor");

  const fecha = elemento<HTMLInputElement>("apa-fecha");

  const montoTotal = elemento<HTMLInputElement>("apa-monto");

  const referencia = elemento<HTMLInputElement>("apa-referencia");

  const observacion = elemento<HTMLTextAreaElement>("apa-observacion");

  const confirmar = elemento<HTMLInputElement>("apa-confirmar");

  const guardar = elemento<HTMLButtonElement>("apa-guardar");

  const tabla = elemento<HTMLTableSectionElement>("apa-tabla-servicios");

  // =========================================
  // ESTADO INTERNO
  // =========================================

  let servicios: ServicioAsesorResumen[] = [];
  let filas: FilaDistribucion[] = [];

  let consultaActual: AbortController | null = null;

  let operacionEnCurso = false;
  let requiereRecarga = false;

  // =========================================
  // MENSAJES
  // =========================================

  function mostrarMensaje(
    mensaje: string,
    tipo: "error" | "exito" | "aviso",
  ): void {
    const destino = elemento("apa-mensaje");

    destino.className = "mb-4 rounded-lg border px-4 py-3 text-sm";

    const clases = {
      error: ["border-red-200", "bg-red-50", "text-red-700"],
      exito: ["border-emerald-200", "bg-emerald-50", "text-emerald-700"],
      aviso: ["border-amber-200", "bg-amber-50", "text-amber-800"],
    };

    destino.classList.add(...clases[tipo]);
    destino.textContent = mensaje;
  }

  function ocultarMensaje(): void {
    visible("apa-mensaje", false);
    texto("apa-mensaje", "");
  }

  function mensajeError(error: unknown): string {
    const codigo = error instanceof Error ? error.message : "";

    const mensajes: Record<string, string> = {
      MONTO_GRUPO_DESEMBOLSO_INVALIDO:
        "Ingrese un importe de comprobante válido.",

      MONTO_DESEMBOLSO_ASESOR_INVALIDO: "Ingrese un desembolso mayor que cero.",

      TOTAL_ASESORIA_INVALIDO: "Uno de los importes ingresados no es válido.",

      MONTO_GRUPO_SUPERA_SALDO_DISPONIBLE:
        "El comprobante supera el saldo disponible de los servicios seleccionados.",

      DISTRIBUCION_SUPERA_MONTO_TOTAL:
        "El importe distribuido supera el comprobante.",

      DISTRIBUCION_NO_COINCIDE_MONTO_TOTAL:
        "La distribución debe coincidir con el importe del comprobante.",

      DESEMBOLSO_ASESOR_SUPERA_SALDO:
        "Un desembolso supera el saldo pendiente de su servicio.",

      CANTIDAD_DESEMBOLSOS_GRUPO_INVALIDA:
        "Seleccione entre 1 y 100 servicios.",

      FECHA_DESEMBOLSO_ASESOR_INVALIDA:
        "Ingrese una fecha de desembolso válida.",

      EXISTE_OPERACION_ASESOR_PENDIENTE:
        "Existe una operación pendiente. Recupérela antes de continuar.",
    };

    return mensajes[codigo] ?? (codigo || "No se pudo completar la operación.");
  }

  // =========================================
  // OPCIONES DE SELECTORES
  // =========================================

  function agregarOpcion(
    selector: HTMLSelectElement,
    valor: string,
    etiqueta: string,
  ): void {
    const opcion = document.createElement("option");
    opcion.value = valor;
    opcion.textContent = etiqueta;
    selector.appendChild(opcion);
  }

  function cargarSemestres(semestrePreferido?: string): void {
    semestre.replaceChildren();

    agregarOpcion(semestre, "", "Seleccione un semestre");

    const periodos = new Map<string, string>();

    for (const registro of servicios) {
      periodos.set(registro.semestre_id, registro.semestre_codigo);
    }

    const opciones = [...periodos.entries()].sort((a, b) =>
      b[1].localeCompare(a[1]),
    );

    for (const [id, codigo] of opciones) {
      agregarOpcion(semestre, id, codigo);
    }

    if (semestrePreferido && periodos.has(semestrePreferido)) {
      semestre.value = semestrePreferido;
    }
  }

  function cargarAsesores(asesorPreferido?: string): void {
    asesor.replaceChildren();

    agregarOpcion(asesor, "", "Seleccione un asesor");

    const asesores = new Map<string, string>();

    for (const registro of servicios) {
      if (
        registro.semestre_id !== semestre.value ||
        solesACentimos(registro.saldo_pendiente) <= 0n
      ) {
        continue;
      }

      asesores.set(
        registro.asesor_id,
        registro.asesor_nombre + (registro.asesor_activo ? "" : " (Inactivo)"),
      );
    }

    const opciones = [...asesores.entries()].sort((a, b) =>
      a[1].localeCompare(b[1], "es"),
    );

    for (const [id, nombre] of opciones) {
      agregarOpcion(asesor, id, nombre);
    }

    if (asesorPreferido && asesores.has(asesorPreferido)) {
      asesor.value = asesorPreferido;
    }
  }

  // =========================================
  // SERVICIOS DEL ASESOR
  // =========================================

  function obtenerServiciosAsesor(): ServicioAsesorResumen[] {
    return servicios.filter(
      (registro) =>
        registro.semestre_id === semestre.value &&
        registro.asesor_id === asesor.value,
    );
  }

  function actualizarIndicadores(): void {
    const registros = obtenerServiciosAsesor();

    let reconocido = 0n;
    let desembolsado = 0n;

    for (const registro of registros) {
      reconocido += solesACentimos(registro.monto_total);
      desembolsado += solesACentimos(registro.monto_desembolsado);
    }

    texto(
      "apa-total-reconocido",
      formatearMoneda(centimosASolesTexto(reconocido)),
    );

    texto(
      "apa-total-desembolsado",
      formatearMoneda(centimosASolesTexto(desembolsado)),
    );

    texto(
      "apa-total-pendiente",
      formatearMoneda(centimosASolesTexto(reconocido - desembolsado)),
    );

    texto("apa-total-servicios", filas.length);
  }

  // =========================================
  // CONSTRUIR TABLA
  // =========================================

  function agregarCelda(
    fila: HTMLTableRowElement,
    valor: string,
    clase = "",
  ): HTMLTableCellElement {
    const celda = document.createElement("td");
    celda.className = `px-3 py-3 align-middle ${clase}`;
    celda.textContent = valor;
    fila.appendChild(celda);

    return celda;
  }

  function renderizarServicios(): void {
    tabla.replaceChildren();
    filas = [];

    const pendientes = obtenerServiciosAsesor().filter(
      (registro) => solesACentimos(registro.saldo_pendiente) > 0n,
    );

    for (const servicio of pendientes) {
      const tr = document.createElement("tr");

      const seleccionar = document.createElement("input");
      seleccionar.type = "checkbox";
      seleccionar.className = "h-4 w-4";

      seleccionar.setAttribute(
        "aria-label",
        `Seleccionar ${servicio.escuela_nombre}`,
      );

      agregarCelda(tr, "").appendChild(seleccionar);

      agregarCelda(tr, servicio.facultad_nombre);
      agregarCelda(tr, servicio.escuela_nombre);

      agregarCelda(tr, ETIQUETAS_MODALIDAD_ASESORIA[servicio.modalidad]);

      agregarCelda(tr, String(servicio.cantidad), "text-center");

      agregarCelda(
        tr,
        formatearMoneda(servicio.monto_total),
        "whitespace-nowrap text-right",
      );

      agregarCelda(
        tr,
        formatearMoneda(servicio.saldo_pendiente),
        "whitespace-nowrap text-right text-amber-700",
      );

      const monto = document.createElement("input");

      monto.type = "text";
      monto.inputMode = "decimal";
      monto.value = "0.00";
      monto.disabled = true;

      monto.className =
        "w-32 rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100";

      monto.setAttribute(
        "aria-label",
        `Desembolso de ${servicio.escuela_nombre}`,
      );

      agregarCelda(tr, "").appendChild(monto);

      const saldo = agregarCelda(
        tr,
        formatearMoneda(servicio.saldo_pendiente),
        "whitespace-nowrap text-right font-medium",
      );

      const fila: FilaDistribucion = {
        servicio,
        seleccionar,
        monto,
        saldo,
      };

      seleccionar.addEventListener("change", () => {
        monto.disabled = !seleccionar.checked;

        monto.value = seleccionar.checked ? servicio.saldo_pendiente : "0.00";

        notificarCambio();
      });

      monto.addEventListener("input", notificarCambio);

      filas.push(fila);
      tabla.appendChild(tr);
    }

    if (filas.length === 0) {
      const tr = document.createElement("tr");

      const celda = agregarCelda(
        tr,
        "No existen servicios pendientes para la selección actual.",
        "py-8 text-center text-slate-500",
      );

      celda.colSpan = 9;
      tabla.appendChild(tr);
    }

    actualizarIndicadores();
    actualizarControles();
  }

  // =========================================
  // DISTRIBUCION SELECCIONADA
  // =========================================

  function obtenerDistribucion() {
    return filas
      .filter((fila) => fila.seleccionar.checked)
      .map((fila) => ({
        pago_asesor_id: fila.servicio.id,
        saldo_pendiente: fila.servicio.saldo_pendiente,
        monto: fila.monto.value.trim(),
      }));
  }

  function construirOperacion(
    operacionId: string,
    generarIdentificadores = false,
  ): RegistrarDesembolsoAsesorAgrupadoInput {
    const seleccionadas = filas.filter((fila) => fila.seleccionar.checked);

    return validarRegistrarDesembolsoAsesorAgrupadoInput({
      operacion_id: operacionId,
      asesor_id: asesor.value,
      semestre_id: semestre.value,
      fecha: fecha.value,
      monto_total: montoTotal.value.trim(),
      referencia: referencia.value,
      observacion: observacion.value,

      distribucion: seleccionadas.map((fila, indice) => ({
        pago_asesor_id: fila.servicio.id,

        operacion_id: generarIdentificadores
          ? crypto.randomUUID()
          : `00000000-0000-4000-8000-${String(indice + 1).padStart(12, "0")}`,

        updated_at_esperado: fila.servicio.updated_at,

        monto: fila.monto.value.trim(),
      })),
    });
  }

  // =========================================
  // PREVISUALIZACION
  // =========================================

  function actualizarPrevisualizacion(): void {
    guardar.disabled = true;

    let saldoGeneral = 0n;
    let distribuido = 0n;
    let errorFila = false;

    for (const fila of filas) {
      const pendiente = solesACentimos(fila.servicio.saldo_pendiente);

      saldoGeneral += pendiente;

      try {
        const pago = fila.seleccionar.checked
          ? validarMontoAsesoria(fila.monto.value.trim())
          : 0n;

        if (pago > pendiente) {
          throw new Error("DESEMBOLSO_ASESOR_SUPERA_SALDO");
        }

        distribuido += pago;

        fila.saldo.textContent = formatearMoneda(
          centimosASolesTexto(pendiente - pago),
        );

        fila.monto.classList.remove("border-red-500");
      } catch {
        errorFila = true;
        fila.saldo.textContent = "—";
        fila.monto.classList.add("border-red-500");
      }
    }

    texto(
      "apa-preview-distribuido",
      errorFila ? "—" : formatearMoneda(centimosASolesTexto(distribuido)),
    );

    texto(
      "apa-preview-saldo",
      errorFila
        ? "—"
        : formatearMoneda(centimosASolesTexto(saldoGeneral - distribuido)),
    );

    texto("apa-preview-comprobante", "—");
    texto("apa-preview-diferencia", "—");

    visible("apa-preview-error", false);

    if (!semestre.value || !asesor.value || filas.length === 0) {
      return;
    }

    if (errorFila) {
      texto(
        "apa-preview-error",
        "Revise los importes de los servicios seleccionados.",
      );

      visible("apa-preview-error", true);
      return;
    }

    try {
      const total = validarMontoDesembolsoAgrupadoAsesor(
        montoTotal.value.trim(),
      );

      texto(
        "apa-preview-comprobante",
        formatearMoneda(centimosASolesTexto(total)),
      );

      texto(
        "apa-preview-diferencia",
        formatearMoneda(centimosASolesTexto(total - distribuido)),
      );

      const resultado = calcularDistribucionDesembolsoAsesor(
        montoTotal.value.trim(),
        obtenerDistribucion(),
      );

      if (!resultado.distribucion_completa) {
        throw new Error("DISTRIBUCION_NO_COINCIDE_MONTO_TOTAL");
      }

      // Validar sin crear identificadores reales.

      construirOperacion("00000000-0000-4000-8000-999999999999");

      guardar.disabled =
        operacionEnCurso || requiereRecarga || !confirmar.checked;
    } catch (error) {
      texto("apa-preview-error", mensajeError(error));

      visible("apa-preview-error", true);
    }
  }

  function notificarCambio(): void {
    confirmar.checked = false;
    actualizarPrevisualizacion();
  }

  // =========================================
  // BLOQUEAR CONTROLES
  // =========================================

  function actualizarControles(): void {
    const bloqueo = operacionEnCurso || requiereRecarga;

    semestre.disabled = bloqueo;
    asesor.disabled = bloqueo;
    fecha.disabled = bloqueo;
    montoTotal.disabled = bloqueo;
    referencia.disabled = bloqueo;
    observacion.disabled = bloqueo;
    confirmar.disabled = bloqueo;

    elemento<HTMLButtonElement>("apa-cerrar").disabled = operacionEnCurso;

    elemento<HTMLButtonElement>("apa-cerrar-footer").disabled =
      operacionEnCurso;

    elemento<HTMLButtonElement>("apa-pagar-todo").disabled =
      bloqueo ||
      filas.length === 0 ||
      filas.length > MAXIMO_DESEMBOLSOS_AGRUPADOS;

    elemento<HTMLButtonElement>("apa-limpiar").disabled =
      bloqueo || filas.length === 0;

    for (const fila of filas) {
      fila.seleccionar.disabled = bloqueo;

      fila.monto.disabled = bloqueo || !fila.seleccionar.checked;
    }

    actualizarPrevisualizacion();
  }

  // =========================================
  // LIMPIAR DISTRIBUCION
  // =========================================

  function limpiarDistribucion(): void {
    if (operacionEnCurso || requiereRecarga) {
      return;
    }

    for (const fila of filas) {
      fila.seleccionar.checked = false;
      fila.monto.value = "0.00";
    }

    montoTotal.value = "";
    confirmar.checked = false;

    actualizarControles();
  }

  // =========================================
  // PAGAR TODOS LOS SALDOS
  // =========================================

  function pagarTodosLosSaldos(): void {
    if (
      operacionEnCurso ||
      requiereRecarga ||
      filas.length === 0 ||
      filas.length > MAXIMO_DESEMBOLSOS_AGRUPADOS
    ) {
      return;
    }

    let total = 0n;

    for (const fila of filas) {
      total += solesACentimos(fila.servicio.saldo_pendiente);
    }

    try {
      validarMontoDesembolsoAgrupadoAsesor(centimosASolesTexto(total));
    } catch (error) {
      mostrarMensaje(mensajeError(error), "error");
      return;
    }

    for (const fila of filas) {
      fila.seleccionar.checked = true;
      fila.monto.value = fila.servicio.saldo_pendiente;
    }

    montoTotal.value = centimosASolesTexto(total);
    confirmar.checked = false;

    actualizarControles();
  }

  // =========================================
  // ABRIR MODAL
  // =========================================

  async function abrir(
    semestrePreferido?: string,
    asesorPreferido?: string,
  ): Promise<void> {
    if (operacionEnCurso || requiereRecarga) {
      return;
    }

    try {
      if (existeOperacionPendienteAsesor()) {
        configuracion.alRequerirRecarga();
        return;
      }
    } catch {
      configuracion.alRequerirRecarga();
      return;
    }

    consultaActual?.abort();

    const controlador = new AbortController();
    consultaActual = controlador;

    ocultarMensaje();

    visible("apa-formulario", false);
    visible("apa-cargando", true);

    if (!modal.open) {
      modal.showModal();
    }

    try {
      const registros = await consultarServiciosAsesores(controlador.signal);

      if (
        controlador.signal.aborted ||
        consultaActual !== controlador ||
        !modal.open
      ) {
        return;
      }

      servicios = registros;

      formulario.reset();

      const hoy = obtenerFechaActualPeru();

      fecha.value = hoy;
      fecha.max = hoy;

      montoTotal.value = "";
      referencia.value = "";
      observacion.value = "";
      confirmar.checked = false;

      cargarSemestres(semestrePreferido);
      cargarAsesores(asesorPreferido);

      renderizarServicios();

      visible("apa-cargando", false);
      visible("apa-formulario", true);
    } catch (error) {
      if (controlador.signal.aborted) {
        return;
      }

      visible("apa-cargando", false);
      mostrarMensaje(mensajeError(error), "error");
    }
  }

  // =========================================
  // CONFIRMAR REGISTRO EN SUPABASE
  // =========================================

  async function confirmarRegistro(
    entrada: RegistrarDesembolsoAsesorAgrupadoInput,
  ): Promise<void> {
    const grupo = await consultarDesembolsoAsesorAgrupado(entrada.operacion_id);

    if (
      !grupo ||
      grupo.id !== entrada.operacion_id ||
      grupo.asesor_id !== entrada.asesor_id ||
      grupo.semestre_id !== entrada.semestre_id ||
      grupo.fecha !== entrada.fecha ||
      grupo.referencia !== entrada.referencia ||
      grupo.observacion !== entrada.observacion ||
      solesACentimos(grupo.monto_total) !==
        solesACentimos(entrada.monto_total) ||
      grupo.distribucion.length !== entrada.distribucion.length
    ) {
      throw new Error("No se pudo verificar el desembolso agrupado.");
    }

    const distribucionOriginal = new Map(
      entrada.distribucion.map((registro) => [
        registro.pago_asesor_id,
        registro,
      ]),
    );

    for (const registro of grupo.distribucion) {
      const original = distribucionOriginal.get(registro.pago_asesor_id);

      if (
        !original ||
        original.operacion_id !== registro.operacion_id ||
        solesACentimos(original.monto) !== solesACentimos(registro.monto)
      ) {
        throw new Error(
          "La distribución registrada no coincide con la operación original.",
        );
      }

      distribucionOriginal.delete(registro.pago_asesor_id);
    }

    if (distribucionOriginal.size !== 0) {
      throw new Error("La distribución registrada está incompleta.");
    }

    const registros = await consultarServiciosAsesores();

    servicios = registros;

    configuracion.alActualizar(registros);

    limpiarOperacionPendienteAsesor(entrada.operacion_id);

    const mensaje = `Desembolso de ${formatearMoneda(entrada.monto_total)} registrado correctamente en ${entrada.distribucion.length} servicio(s).`;

    montoTotal.value = "";
    referencia.value = "";
    observacion.value = "";
    confirmar.checked = false;

    cargarAsesores(entrada.asesor_id);
    renderizarServicios();

    mostrarMensaje(mensaje, "exito");

    configuracion.alConfirmar(mensaje);
  }

  // =========================================
  // REGISTRAR DESEMBOLSO
  // =========================================

  formulario.addEventListener("submit", async (evento) => {
    evento.preventDefault();

    if (operacionEnCurso || requiereRecarga || !confirmar.checked) {
      return;
    }

    actualizarPrevisualizacion();

    if (guardar.disabled) {
      return;
    }

    let entrada: RegistrarDesembolsoAsesorAgrupadoInput;

    try {
      entrada = construirOperacion(crypto.randomUUID(), true);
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
        accion: "registrar_desembolso_agrupado",
        datos: entrada,
      });

      guardadoConfirmado = true;

      await confirmarRegistro(entrada);
    } catch (error) {
      if (
        !guardadoConfirmado &&
        error instanceof ErrorApiAsesor &&
        error.status === 400
      ) {
        limpiarOperacionPendienteAsesor(entrada.operacion_id);

        confirmar.checked = false;

        mostrarMensaje(error.message, "error");
      } else {
        // Consultar el identificador original.
        // No generar una segunda operacion.

        let recuperado = false;

        try {
          await confirmarRegistro(entrada);
          recuperado = true;
        } catch {
          recuperado = false;
        }

        if (!recuperado) {
          requiereRecarga = true;

          mostrarMensaje(
            `${mensajeError(error)} Verifique o recupere la operación original antes de volver a registrar. Identificador: ${entrada.operacion_id}`,
            "aviso",
          );

          configuracion.alRequerirRecarga();
        }
      }
    } finally {
      operacionEnCurso = false;
      actualizarControles();
    }
  });

  // =========================================
  // EVENTOS
  // =========================================

  semestre.addEventListener("change", () => {
    cargarAsesores();
    montoTotal.value = "";
    confirmar.checked = false;
    renderizarServicios();
  });

  asesor.addEventListener("change", () => {
    montoTotal.value = "";
    confirmar.checked = false;
    renderizarServicios();
  });

  fecha.addEventListener("change", notificarCambio);

  for (const campo of [montoTotal, referencia, observacion]) {
    campo.addEventListener("input", notificarCambio);
  }

  confirmar.addEventListener("change", actualizarPrevisualizacion);

  elemento("apa-pagar-todo").addEventListener("click", pagarTodosLosSaldos);

  elemento("apa-limpiar").addEventListener("click", limpiarDistribucion);

  // =========================================
  // CERRAR MODAL
  // =========================================

  function cerrar(): void {
    if (operacionEnCurso) {
      return;
    }

    consultaActual?.abort();
    consultaActual = null;

    modal.close();
  }

  elemento("apa-cerrar").addEventListener("click", cerrar);

  elemento("apa-cerrar-footer").addEventListener("click", cerrar);

  modal.addEventListener("cancel", (evento) => {
    evento.preventDefault();
    cerrar();
  });

  return {
    abrir,
    cerrar,
  };
}
