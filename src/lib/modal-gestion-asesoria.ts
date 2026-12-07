import {
  ETIQUETAS_TIPO_ASESOR,
  ETIQUETAS_MODALIDAD_ASESORIA,
  type ServicioAsesorDetalle,
  type ServicioAsesorResumen,
  type ActualizarServicioAsesorInput,
  type DatosHistorialServicioAsesor,
} from "../types/asesor";

import { ETIQUETAS_ESTADO_PAGO } from "../types/remuneracion";

import {
  calcularAsesoria,
  validarAjusteServicioAsesor,
  validarActualizarServicioAsesorInput,
  validarModalidadAsesoria,
  validarTarifaAsesoria,
  validarCantidadAsesoria,
  normalizarTextoAsesor,
} from "../utils/asesores";

import {
  formatearMoneda,
  solesACentimos,
  centimosASolesTexto,
} from "../utils/moneda";

import {
  consultarDetalleServicioAsesor,
  ejecutarOperacionAsesor,
  ErrorApiAsesor,
} from "./asesores-api";

// =============================================
// CONFIGURACION
// =============================================

interface ConfiguracionModalGestionAsesoria {
  alActualizar: (servicio: ServicioAsesorResumen) => void;

  alConfirmar: (mensaje: string) => void;

  alRequerirRecarga: () => void;
}

// =============================================
// INICIALIZAR MODAL
// =============================================

export function inicializarModalGestionAsesoria(
  configuracion: ConfiguracionModalGestionAsesoria,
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

  const modal = elemento<HTMLDialogElement>("modal-gestion-asesoria");

  const formulario = elemento<HTMLFormElement>("asg-formulario");

  const modalidad = elemento<HTMLSelectElement>("asg-modalidad");

  const cantidad = elemento<HTMLInputElement>("asg-cantidad");

  const tarifa = elemento<HTMLInputElement>("asg-tarifa");

  const estado = elemento<HTMLSelectElement>("asg-estado");

  const descripcion = elemento<HTMLTextAreaElement>("asg-descripcion");

  const observacion = elemento<HTMLTextAreaElement>("asg-observacion");

  const justificacion = elemento<HTMLTextAreaElement>("asg-justificacion");

  const guardar = elemento<HTMLButtonElement>("asg-guardar");

  const tablaHistorial = elemento<HTMLTableSectionElement>(
    "asg-tabla-historial",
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
    const destino = elemento("asg-mensaje");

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
    visible("asg-mensaje", false);

    texto("asg-mensaje", "");
  }

  function mensajeError(error: unknown): string {
    const codigo = error instanceof Error ? error.message : "";

    const mensajes: Record<string, string> = {
      CANTIDAD_ASESORIA_INVALIDA: "Ingrese una cantidad entera mayor que cero.",

      TARIFA_ASESORIA_INVALIDA:
        "Ingrese una tarifa válida con un máximo de dos decimales.",

      TOTAL_ASESORIA_INVALIDO: "El importe total supera el límite permitido.",

      TOTAL_ASESORIA_INFERIOR_A_DESEMBOLSADO:
        "El nuevo importe no puede ser inferior a lo desembolsado.",

      JUSTIFICACION_ASESORIA_REQUERIDA:
        "Ingrese la justificación del nuevo ajuste.",

      MODALIDAD_ASESORIA_PROTEGIDA:
        "No puede modificar la modalidad de una asesoría con desembolsos.",
    };

    return mensajes[codigo] ?? (codigo || "No se pudo completar la operación.");
  }

  // =========================================
  // OBTENER CAMBIO ECONOMICO
  // =========================================

  function existeCambioEconomico(): boolean {
    if (!detalleActual) {
      return false;
    }

    const nuevaModalidad = validarModalidadAsesoria(modalidad.value);

    const nuevaCantidad = validarCantidadAsesoria(Number(cantidad.value));

    const nuevaTarifa = validarTarifaAsesoria(tarifa.value.trim());

    return (
      nuevaModalidad !== detalleActual.modalidad ||
      nuevaCantidad !== detalleActual.cantidad ||
      nuevaTarifa !== solesACentimos(detalleActual.monto_unitario)
    );
  }

  // =========================================
  // OBTENER OPERACION
  // =========================================

  function obtenerOperacion(): ActualizarServicioAsesorInput {
    if (!detalleActual) {
      throw new Error("SERVICIO_ASESOR_NO_ENCONTRADO");
    }

    const cambioEconomico = existeCambioEconomico();

    const nuevaObservacion = cambioEconomico
      ? normalizarTextoAsesor(justificacion.value)
      : normalizarTextoAsesor(observacion.value);

    const datos = validarActualizarServicioAsesorInput({
      id: detalleActual.id,

      updated_at_esperado: detalleActual.updated_at,

      modalidad: modalidad.value,

      cantidad: Number(cantidad.value),

      monto_unitario: tarifa.value.trim(),

      descripcion: descripcion.value,

      observacion: nuevaObservacion,

      estado_administrativo: estado.value,
    });

    validarAjusteServicioAsesor(detalleActual, datos);

    return datos;
  }

  // =========================================
  // PREVISUALIZACION ECONOMICA
  // =========================================

  function actualizarPrevisualizacion(): void {
    guardar.disabled = true;

    if (!detalleActual || requiereRecarga) {
      return;
    }

    texto("asg-preview-anterior", formatearMoneda(detalleActual.monto_total));

    try {
      const cambioEconomico = existeCambioEconomico();

      visible("asg-campo-justificacion", cambioEconomico);

      justificacion.required = cambioEconomico;

      observacion.disabled = operacionEnCurso || cambioEconomico;

      const calculo = calcularAsesoria({
        cantidad: Number(cantidad.value),

        monto_unitario: tarifa.value.trim(),

        monto_desembolsado: detalleActual.monto_desembolsado,
      });

      const variacion =
        solesACentimos(calculo.monto_total) -
        solesACentimos(detalleActual.monto_total);

      texto("asg-preview-nuevo", formatearMoneda(calculo.monto_total));

      texto(
        "asg-preview-variacion",
        formatearMoneda(centimosASolesTexto(variacion)),
      );

      texto("asg-preview-pendiente", formatearMoneda(calculo.saldo_pendiente));

      const datos = obtenerOperacion();

      const sinCambios =
        !cambioEconomico &&
        datos.descripcion === detalleActual.descripcion &&
        datos.observacion === detalleActual.observacion &&
        datos.estado_administrativo === detalleActual.estado_administrativo;

      visible("asg-preview-error", false);

      guardar.disabled = operacionEnCurso || sinCambios;
    } catch (error) {
      texto("asg-preview-error", mensajeError(error));

      visible("asg-preview-error", true);

      const codigo = error instanceof Error ? error.message : "";

      // Conservar los calculos cuando
      // solamente falta la justificacion.

      if (codigo !== "JUSTIFICACION_ASESORIA_REQUERIDA") {
        texto("asg-preview-nuevo", "—");

        texto("asg-preview-variacion", "—");

        texto("asg-preview-pendiente", "—");
      }
    }
  }

  // =========================================
  // BLOQUEAR CONTROLES
  // =========================================

  function actualizarControles(): void {
    const bloqueo = operacionEnCurso || requiereRecarga || !detalleActual;

    const tieneDesembolsos =
      detalleActual !== null &&
      solesACentimos(detalleActual.monto_desembolsado) > 0n;

    modalidad.disabled = bloqueo || tieneDesembolsos;

    cantidad.disabled = bloqueo;

    tarifa.disabled = bloqueo;

    estado.disabled = bloqueo;

    descripcion.disabled = bloqueo;

    observacion.disabled = bloqueo;

    justificacion.disabled = bloqueo;

    visible("asg-aviso-modalidad", tieneDesembolsos);

    elemento<HTMLButtonElement>("asg-restablecer").disabled = bloqueo;

    elemento<HTMLButtonElement>("asg-cerrar").disabled = operacionEnCurso;

    elemento<HTMLButtonElement>("asg-cerrar-footer").disabled =
      operacionEnCurso;

    actualizarPrevisualizacion();
  }

  // =========================================
  // HISTORIAL ECONOMICO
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

  function describirCondiciones(
    datos: DatosHistorialServicioAsesor | null,
  ): string {
    if (!datos) {
      return "—";
    }

    return [
      ETIQUETAS_MODALIDAD_ASESORIA[datos.modalidad],

      `Cantidad: ${datos.cantidad}`,

      `Tarifa: ${formatearMoneda(datos.monto_unitario)}`,
    ].join(" · ");
  }

  function renderizarHistorial(detalle: ServicioAsesorDetalle): void {
    tablaHistorial.replaceChildren();

    texto("asg-total-historial", `${detalle.historial.length} registros`);

    if (detalle.historial.length === 0) {
      const fila = document.createElement("tr");

      const celda = agregarCelda(
        fila,
        "No existen modificaciones registradas.",
        "py-6 text-center text-slate-500",
      );

      celda.colSpan = 8;

      tablaHistorial.appendChild(fila);

      return;
    }

    for (const registro of detalle.historial) {
      const fila = document.createElement("tr");

      const anterior = registro.datos_anteriores;

      const nuevo = registro.datos_nuevos;

      const variacion = anterior
        ? solesACentimos(nuevo.monto_total) -
          solesACentimos(anterior.monto_total)
        : null;

      const fecha = new Date(registro.created_at).toLocaleString("es-PE", {
        timeZone: "America/Lima",

        dateStyle: "short",

        timeStyle: "short",
      });

      agregarCelda(fila, fecha);

      agregarCelda(
        fila,
        registro.tipo_operacion === "creacion" ? "Creación" : "Ajuste",
      );

      agregarCelda(fila, describirCondiciones(anterior));

      agregarCelda(fila, describirCondiciones(nuevo));

      agregarCelda(
        fila,
        anterior ? formatearMoneda(anterior.monto_total) : "—",
        "whitespace-nowrap text-right",
      );

      agregarCelda(
        fila,
        formatearMoneda(nuevo.monto_total),
        "whitespace-nowrap text-right font-medium",
      );

      agregarCelda(
        fila,
        variacion === null
          ? "—"
          : formatearMoneda(centimosASolesTexto(variacion)),

        variacion !== null && variacion < 0n
          ? "whitespace-nowrap text-right text-red-600"
          : "whitespace-nowrap text-right text-emerald-700",
      );

      agregarCelda(fila, nuevo.observacion ?? "—");

      tablaHistorial.appendChild(fila);
    }
  }

  // =========================================
  // RESTABLECER FORMULARIO
  // =========================================

  function restablecerFormulario(): void {
    if (!detalleActual) {
      return;
    }

    modalidad.value = detalleActual.modalidad;

    cantidad.value = String(detalleActual.cantidad);

    tarifa.value = detalleActual.monto_unitario;

    estado.value = detalleActual.estado_administrativo;

    descripcion.value = detalleActual.descripcion ?? "";

    observacion.value = detalleActual.observacion ?? "";

    justificacion.value = "";

    justificacion.required = false;

    visible("asg-campo-justificacion", false);

    actualizarControles();
  }

  // =========================================
  // RENDERIZAR DETALLE
  // =========================================

  function renderizarDetalle(detalle: ServicioAsesorDetalle): void {
    detalleActual = detalle;

    texto("asg-info-asesor", detalle.asesor_nombre);

    texto("asg-info-tipo", ETIQUETAS_TIPO_ASESOR[detalle.tipo_asesor]);

    texto("asg-info-semestre", detalle.semestre_codigo);

    texto("asg-info-facultad", detalle.facultad_nombre);

    texto("asg-info-escuela", detalle.escuela_nombre);

    texto("asg-info-estado-pago", ETIQUETAS_ESTADO_PAGO[detalle.estado_pago]);

    texto("asg-monto-total", formatearMoneda(detalle.monto_total));

    texto(
      "asg-monto-desembolsado",
      formatearMoneda(detalle.monto_desembolsado),
    );

    texto("asg-monto-pendiente", formatearMoneda(detalle.saldo_pendiente));

    renderizarHistorial(detalle);

    restablecerFormulario();

    visible("asg-cargando", false);

    visible("asg-contenido", true);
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

    visible("asg-contenido", false);

    visible("asg-cargando", true);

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

      visible("asg-cargando", false);

      mostrarMensaje(mensajeError(error), "error");
    }
  }

  // =========================================
  // GUARDAR CAMBIOS
  // =========================================

  formulario.addEventListener("submit", async (evento) => {
    evento.preventDefault();

    if (
      !detalleActual ||
      operacionEnCurso ||
      requiereRecarga ||
      guardar.disabled
    ) {
      return;
    }

    let entrada: ActualizarServicioAsesorInput;

    try {
      entrada = obtenerOperacion();
    } catch (error) {
      mostrarMensaje(mensajeError(error), "error");

      return;
    }

    operacionEnCurso = true;

    ocultarMensaje();

    actualizarControles();

    let guardadoConfirmado = false;

    try {
      const resultado = await ejecutarOperacionAsesor({
        accion: "actualizar_servicio",

        ...entrada,
      });

      guardadoConfirmado = true;

      const detalle = await consultarDetalleServicioAsesor(entrada.id);

      renderizarDetalle(detalle);

      notificarActualizacion(detalle);

      mostrarMensaje(resultado.mensaje, "exito");

      configuracion.alConfirmar(resultado.mensaje);
    } catch (error) {
      if (
        !guardadoConfirmado &&
        error instanceof ErrorApiAsesor &&
        error.status === 400
      ) {
        mostrarMensaje(error.message, "error");
      } else {
        requiereRecarga = true;

        configuracion.alRequerirRecarga();

        mostrarMensaje(
          guardadoConfirmado
            ? "Los cambios fueron guardados, pero no se pudo actualizar la información. Recargue la página."
            : `${mensajeError(error)} Recargue la página y verifique el servicio antes de volver a modificarlo.`,

          "aviso",
        );
      }
    } finally {
      operacionEnCurso = false;

      actualizarControles();
    }
  });

  // =========================================
  // EVENTOS
  // =========================================

  modalidad.addEventListener("change", () => {
    justificacion.value = "";

    actualizarPrevisualizacion();
  });

  estado.addEventListener("change", actualizarPrevisualizacion);

  for (const campo of [
    cantidad,

    tarifa,

    descripcion,

    observacion,

    justificacion,
  ]) {
    campo.addEventListener("input", actualizarPrevisualizacion);
  }

  elemento("asg-restablecer").addEventListener("click", () => {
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

  elemento("asg-cerrar").addEventListener("click", cerrar);

  elemento("asg-cerrar-footer").addEventListener("click", cerrar);

  modal.addEventListener("cancel", (evento) => {
    evento.preventDefault();

    cerrar();
  });

  return {
    abrir,
    cerrar,
  };
}
