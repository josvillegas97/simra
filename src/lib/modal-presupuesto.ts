import {
  ETIQUETAS_ESTADO_PRESUPUESTO,
  type PresupuestoDetalle,
  type PresupuestoSemestral,
} from "../types/presupuesto";

import {
  validarMontoPresupuesto,
  validarAjustePresupuesto,
  normalizarObservacionPresupuesto,
  calcularPresupuesto,
  validarCrearPresupuestoInput,
  validarActualizarPresupuestoInput,
} from "../utils/presupuestos";

import {
  formatearMoneda,
  centimosASolesTexto,
  solesACentimos,
} from "../utils/moneda";

import {
  consultarDetallePresupuesto,
  ejecutarOperacionPresupuesto,
  ErrorApiPresupuesto,
  type OperacionPresupuesto,
} from "./presupuestos-api";

// =============================================
// CONFIGURACION
// =============================================

interface ConfiguracionModalPresupuesto {
  alActualizar: (registro: PresupuestoSemestral) => void;

  alConfirmar: (mensaje: string) => void;

  alRequerirRecarga: () => void;
}

// =============================================
// INICIALIZAR MODAL
// =============================================

export function inicializarModalPresupuesto(
  configuracion: ConfiguracionModalPresupuesto,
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

  function moneda(importe: string | null): string {
    return importe === null ? "Por determinar" : formatearMoneda(importe);
  }

  function fechaCorta(fecha: string): string {
    return fecha.split("-").reverse().join("/");
  }

  // =========================================
  // REFERENCIAS DOM
  // =========================================

  const modal = elemento<HTMLDialogElement>("modal-presupuesto");

  const formulario = elemento<HTMLFormElement>("pre-formulario");

  const monto = elemento<HTMLInputElement>("pre-input-monto-asignado");

  const observacion = elemento<HTMLTextAreaElement>("pre-observacion");

  const guardar = elemento<HTMLButtonElement>("pre-guardar");

  // =========================================
  // ESTADO INTERNO
  // =========================================

  let detalleActual: PresupuestoDetalle | null = null;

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
    const destino = elemento("pre-mensaje");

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
    visible("pre-mensaje", false);

    texto("pre-mensaje", "");
  }

  // =========================================
  // HISTORIAL
  // =========================================

  function agregarCelda(
    fila: HTMLTableRowElement,
    contenido: string,
    clase = "",
  ): HTMLTableCellElement {
    const celda = document.createElement("td");

    celda.className = `px-3 py-3 align-top ${clase}`;

    celda.textContent = contenido;

    fila.appendChild(celda);

    return celda;
  }

  function renderizarHistorial(detalle: PresupuestoDetalle): void {
    const destino = elemento<HTMLTableSectionElement>("pre-tabla-historial");

    destino.replaceChildren();

    texto("pre-total-historial", `${detalle.historial.length} registros`);

    if (detalle.historial.length === 0) {
      const fila = document.createElement("tr");

      const celda = agregarCelda(
        fila,
        "No existen modificaciones registradas.",
        "py-6 text-center text-slate-500",
      );

      celda.colSpan = 6;

      destino.appendChild(fila);

      return;
    }

    for (const registro of detalle.historial) {
      const fila = document.createElement("tr");

      const fecha = new Date(registro.created_at).toLocaleString("es-PE", {
        timeZone: "America/Lima",
        dateStyle: "short",
        timeStyle: "short",
      });

      const variacion =
        registro.monto_anterior === null
          ? null
          : solesACentimos(registro.monto_nuevo) -
            solesACentimos(registro.monto_anterior);

      agregarCelda(fila, fecha);

      agregarCelda(
        fila,
        registro.tipo_operacion === "creacion" ? "Creación" : "Ajuste",
      );

      agregarCelda(
        fila,
        registro.monto_anterior === null
          ? "—"
          : moneda(registro.monto_anterior),
        "whitespace-nowrap text-right",
      );

      agregarCelda(
        fila,
        moneda(registro.monto_nuevo),
        "whitespace-nowrap text-right font-medium",
      );

      agregarCelda(
        fila,
        variacion === null ? "—" : moneda(centimosASolesTexto(variacion)),
        variacion !== null && variacion < 0n
          ? "whitespace-nowrap text-right text-red-600"
          : "whitespace-nowrap text-right text-emerald-700",
      );

      agregarCelda(fila, registro.observacion ?? "—");

      destino.appendChild(fila);
    }
  }

  // =========================================
  // PREVISUALIZACION
  // =========================================

  function actualizarPrevisualizacion(): string | null {
    guardar.disabled = true;

    if (!detalleActual || requiereRecarga) {
      return null;
    }

    const presupuestoActual = detalleActual.presupuesto;

    texto(
      "pre-preview-anterior",
      presupuestoActual
        ? moneda(presupuestoActual.monto_asignado)
        : "Sin registrar",
    );

    try {
      const nuevoMonto = centimosASolesTexto(
        validarMontoPresupuesto(monto.value.trim()),
      );

      const cambioMonetario =
        presupuestoActual !== null &&
        nuevoMonto !== presupuestoActual.monto_asignado;

      observacion.required = cambioMonetario;

      texto(
        "pre-etiqueta-observacion",
        cambioMonetario ? "Justificación del ajuste" : "Observación",
      );

      texto(
        "pre-ayuda-observacion",
        cambioMonetario
          ? "Debe justificar la modificación del presupuesto."
          : "Información complementaria del presupuesto.",
      );

      texto("pre-preview-nuevo", moneda(nuevoMonto));

      const variacion = presupuestoActual
        ? solesACentimos(nuevoMonto) -
          solesACentimos(presupuestoActual.monto_asignado)
        : null;

      texto(
        "pre-preview-variacion",
        variacion === null ? "—" : moneda(centimosASolesTexto(variacion)),
      );

      const resultado = calcularPresupuesto({
        monto_asignado: nuevoMonto,

        pago_docentes: detalleActual.pago_docentes,

        pago_asesores: detalleActual.pago_asesores,

        trabajos_extras: detalleActual.trabajos_extras,

        disenadores_externos: detalleActual.disenadores_externos,

        monto_equipo_extras: detalleActual.monto_equipo_extras,

        monto_disenadores_externos: detalleActual.monto_disenadores_externos,
      });

      texto("pre-preview-saldo", moneda(resultado.saldo_proyectado));

      const justificacion = normalizarObservacionPresupuesto(observacion.value);

      if (presupuestoActual) {
        validarAjustePresupuesto(
          presupuestoActual.monto_asignado,

          nuevoMonto,

          justificacion,
        );
      }

      visible("pre-preview-error", false);

      const sinCambios =
        presupuestoActual !== null &&
        nuevoMonto === presupuestoActual.monto_asignado &&
        justificacion === presupuestoActual.observacion;

      guardar.disabled = operacionEnCurso || sinCambios;

      return nuevoMonto;
    } catch (error) {
      const codigo = error instanceof Error ? error.message : "";

      const mensajes: Record<string, string> = {
        MONTO_PRESUPUESTO_INVALIDO:
          "Ingrese un importe válido, no negativo y con un máximo de dos decimales.",

        JUSTIFICACION_PRESUPUESTO_REQUERIDA:
          "Ingrese la justificación del ajuste presupuestario.",
      };

      if (codigo === "MONTO_PRESUPUESTO_INVALIDO") {
        texto("pre-preview-nuevo", "—");
        texto("pre-preview-variacion", "—");
        texto("pre-preview-saldo", "—");
      }

      texto(
        "pre-preview-error",
        mensajes[codigo] ?? "No se pudo calcular el presupuesto.",
      );

      visible("pre-preview-error", true);

      return null;
    }
  }

  // =========================================
  // BLOQUEAR CONTROLES
  // =========================================

  function actualizarControles(): void {
    const bloqueo = operacionEnCurso || requiereRecarga;

    monto.disabled = bloqueo;

    observacion.disabled = bloqueo;

    elemento<HTMLButtonElement>("pre-restablecer").disabled = bloqueo;

    elemento<HTMLButtonElement>("pre-cerrar-modal").disabled = operacionEnCurso;

    elemento<HTMLButtonElement>("pre-cerrar-footer").disabled =
      operacionEnCurso;

    actualizarPrevisualizacion();
  }

  // =========================================
  // RESTABLECER FORMULARIO
  // =========================================

  function restablecerFormulario(): void {
    if (!detalleActual) {
      return;
    }

    monto.value = detalleActual.presupuesto?.monto_asignado ?? "";

    observacion.value = detalleActual.presupuesto?.observacion ?? "";

    observacion.required = false;

    actualizarControles();

    if (!detalleActual.presupuesto) {
      visible("pre-preview-error", false);
    }
  }

  // =========================================
  // RENDERIZAR DETALLE
  // =========================================

  function renderizarDetalle(detalle: PresupuestoDetalle): void {
    detalleActual = detalle;

    texto("pre-semestre", detalle.semestre_codigo);

    texto("pre-inicio", fechaCorta(detalle.inicio));

    texto("pre-fin", fechaCorta(detalle.fin));

    texto("pre-estado", ETIQUETAS_ESTADO_PRESUPUESTO[detalle.estado]);

    texto(
      "pre-monto-asignado",
      detalle.monto_asignado === null
        ? "Sin registrar"
        : moneda(detalle.monto_asignado),
    );

    texto("pre-monto-materiales", moneda(detalle.costo_materiales));

    texto("pre-monto-docentes", moneda(detalle.pago_docentes));

    texto("pre-monto-desembolsado", moneda(detalle.desembolsado_docentes));

    // INFORMACION ECONOMICA DE ASESORES

    texto("pre-monto-asesores-reconocido", moneda(detalle.pago_asesores));

    texto(
      "pre-monto-asesores-desembolsado",
      moneda(detalle.desembolsado_asesores),
    );

    texto("pre-monto-asesores-pendiente", moneda(detalle.pendiente_asesores));

    texto("pre-monto-gasto", moneda(detalle.gasto_proyecto));

    texto("pre-monto-saldo", moneda(detalle.saldo_presupuestario));

    // PROYECCION ECONOMICA

    texto("pre-monto-diseno-extras", moneda(detalle.monto_equipo_extras));

    texto(
      "pre-monto-diseno-externos",
      moneda(detalle.monto_disenadores_externos),
    );

    texto("pre-monto-diseno-total", moneda(detalle.total_asignado_diseno));

    texto("pre-monto-gasto-proyectado", moneda(detalle.gasto_proyectado));

    texto("pre-monto-saldo-proyectado", moneda(detalle.saldo_proyectado));

    texto(
      "pre-monto-porcentaje-proyectado",
      detalle.porcentaje_proyectado === null
        ? "Por determinar"
        : `${detalle.porcentaje_proyectado} %`,
    );

    visible("pre-aviso-integracion", !detalle.integracion_completa);

    elemento<HTMLInputElement>("pre-semestre-id").value = detalle.semestre_id;

    elemento<HTMLInputElement>("pre-presupuesto-id").value =
      detalle.presupuesto?.id ?? "";

    elemento<HTMLInputElement>("pre-version").value =
      detalle.presupuesto?.updated_at ?? "";

    texto(
      "pre-titulo-formulario",
      detalle.presupuesto
        ? "Modificar presupuesto asignado"
        : "Registrar presupuesto inicial",
    );

    renderizarHistorial(detalle);

    restablecerFormulario();

    visible("pre-cargando", false);

    visible("pre-contenido", true);
  }

  // =========================================
  // NOTIFICAR CAMBIOS
  // =========================================

  function notificarActualizacion(detalle: PresupuestoDetalle): void {
    const {
      presupuesto: _presupuesto,
      historial: _historial,
      ...resumen
    } = detalle;

    configuracion.alActualizar(resumen);
  }

  // =========================================
  // ABRIR MODAL
  // =========================================

  async function abrir(semestreId: string): Promise<void> {
    if (operacionEnCurso || requiereRecarga) {
      return;
    }

    consultaActual?.abort();

    const controlador = new AbortController();

    consultaActual = controlador;

    detalleActual = null;

    ocultarMensaje();

    visible("pre-contenido", false);

    visible("pre-cargando", true);

    if (!modal.open) {
      modal.showModal();
    }

    try {
      const detalle = await consultarDetallePresupuesto(
        semestreId,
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

      visible("pre-cargando", false);

      mostrarMensaje(
        error instanceof Error
          ? error.message
          : "No se pudo consultar el presupuesto.",
        "error",
      );
    }
  }

  // =========================================
  // GUARDAR PRESUPUESTO
  // =========================================

  formulario.addEventListener(
    "submit",

    async (evento) => {
      evento.preventDefault();

      if (!detalleActual || operacionEnCurso || requiereRecarga) {
        return;
      }

      const nuevoMonto = actualizarPrevisualizacion();

      if (nuevoMonto === null || guardar.disabled) {
        return;
      }

      const semestreId = detalleActual.semestre_id;

      let operacion: OperacionPresupuesto;

      try {
        if (detalleActual.presupuesto) {
          operacion = {
            accion: "actualizar",

            ...validarActualizarPresupuestoInput({
              id: detalleActual.presupuesto.id,

              updated_at_esperado: detalleActual.presupuesto.updated_at,

              monto_asignado: nuevoMonto,

              observacion: observacion.value,
            }),
          };
        } else {
          operacion = {
            accion: "crear",

            ...validarCrearPresupuestoInput({
              semestre_id: semestreId,

              monto_asignado: nuevoMonto,

              observacion: observacion.value,
            }),
          };
        }
      } catch (error) {
        mostrarMensaje(
          error instanceof Error
            ? error.message
            : "Datos presupuestarios inválidos.",
          "error",
        );

        return;
      }

      operacionEnCurso = true;

      ocultarMensaje();

      actualizarControles();

      let guardadoConfirmado = false;

      try {
        await ejecutarOperacionPresupuesto(operacion);

        guardadoConfirmado = true;

        const detalle = await consultarDetallePresupuesto(semestreId);

        renderizarDetalle(detalle);

        notificarActualizacion(detalle);

        const mensaje =
          operacion.accion === "crear"
            ? "Presupuesto registrado correctamente."
            : "Presupuesto actualizado correctamente.";

        mostrarMensaje(mensaje, "exito");

        configuracion.alConfirmar(mensaje);
      } catch (error) {
        if (
          !guardadoConfirmado &&
          error instanceof ErrorApiPresupuesto &&
          error.status === 400
        ) {
          mostrarMensaje(error.message, "error");
        } else {
          requiereRecarga = true;

          configuracion.alRequerirRecarga();

          mostrarMensaje(
            guardadoConfirmado
              ? "El presupuesto fue guardado, pero no se pudo actualizar la información. Recargue la página."
              : "No se pudo confirmar el resultado de la operación. Recargue la página y consulte el presupuesto antes de volver a registrar.",

            "aviso",
          );
        }
      } finally {
        operacionEnCurso = false;

        actualizarControles();
      }
    },
  );

  // =========================================
  // EVENTOS
  // =========================================

  monto.addEventListener("input", actualizarPrevisualizacion);

  observacion.addEventListener("input", actualizarPrevisualizacion);

  elemento("pre-restablecer").addEventListener("click", () => {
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

  elemento("pre-cerrar-modal").addEventListener("click", cerrar);

  elemento("pre-cerrar-footer").addEventListener("click", cerrar);

  modal.addEventListener("cancel", (evento) => {
    evento.preventDefault();

    cerrar();
  });

  return {
    abrir,
    cerrar,
  };
}
