import {
  ETIQUETAS_TIPO_ASESOR,
  type CrearServiciosAsesorMasivoInput,
  type DatosServicioAsesor,
  type ServicioAsesorResumen,
} from "../types/asesor";

import {
  calcularTotalAsesoria,
  calcularTotalServiciosAsesor,
  validarDatosServicioAsesor,
  validarCrearServiciosAsesorMasivoInput,
  obtenerTarifaReferencialAsesoria,
  validarModalidadAsesoria,
  MAXIMO_SERVICIOS_MASIVOS,
} from "../utils/asesores";

import { formatearMoneda } from "../utils/moneda";

import {
  consultarCatalogosAsesores,
  consultarServiciosAsesores,
  ErrorApiAsesor,
  type CatalogosAsesores,
} from "./asesores-api";

import {
  ejecutarOperacionPendienteAsesor,
  limpiarOperacionPendienteAsesor,
} from "./operaciones-pendientes-asesores";

// =============================================
// CONFIGURACION
// =============================================

interface ConfiguracionModalServiciosAsesor {
  alActualizar: (servicios: ServicioAsesorResumen[]) => void;

  alConfirmar: (mensaje: string) => void;

  alRequerirRecarga: () => void;
}

interface FilaServicio {
  elemento: HTMLTableRowElement;
  numero: HTMLTableCellElement;
  facultad: HTMLSelectElement;
  escuela: HTMLSelectElement;
  modalidad: HTMLSelectElement;
  cantidad: HTMLInputElement;
  tarifa: HTMLInputElement;
  descripcion: HTMLInputElement;
  observacion: HTMLInputElement;
  subtotal: HTMLTableCellElement;
  eliminar: HTMLButtonElement;
}

// =============================================
// INICIALIZAR MODAL
// =============================================

export function inicializarModalServiciosAsesor(
  configuracion: ConfiguracionModalServiciosAsesor,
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

  const modal = elemento<HTMLDialogElement>("modal-servicios-asesor");

  const formulario = elemento<HTMLFormElement>("asa-formulario");

  const semestre = elemento<HTMLSelectElement>("asa-semestre");

  const asesor = elemento<HTMLSelectElement>("asa-asesor");

  const tabla = elemento<HTMLTableSectionElement>("asa-tabla-servicios");

  const confirmar = elemento<HTMLInputElement>("asa-confirmar");

  const agregar = elemento<HTMLButtonElement>("asa-agregar-fila");

  const guardar = elemento<HTMLButtonElement>("asa-guardar");

  // =========================================
  // ESTADO INTERNO
  // =========================================

  let catalogos: CatalogosAsesores | null = null;

  let filas: FilaServicio[] = [];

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
    const destino = elemento("asa-mensaje");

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
    visible("asa-mensaje", false);

    texto("asa-mensaje", "");
  }

  function mensajeError(error: unknown): string {
    return error instanceof Error
      ? error.message
      : "No se pudo completar la operación.";
  }

  // =========================================
  // CONSTRUIR CONTROLES
  // =========================================

  const CLASE_CAMPO =
    "w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs disabled:bg-slate-100";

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

  function crearSelector(etiqueta: string, ancho: string): HTMLSelectElement {
    const selector = document.createElement("select");

    selector.className = `${CLASE_CAMPO} ${ancho}`;

    selector.required = true;

    selector.setAttribute("aria-label", etiqueta);

    return selector;
  }

  function crearCampo(
    etiqueta: string,
    ancho: string,
    placeholder = "",
  ): HTMLInputElement {
    const campo = document.createElement("input");

    campo.type = "text";

    campo.className = `${CLASE_CAMPO} ${ancho}`;

    campo.placeholder = placeholder;

    campo.setAttribute("aria-label", etiqueta);

    return campo;
  }

  function agregarCelda(
    fila: HTMLTableRowElement,
    contenido?: HTMLElement,
    clase = "",
  ): HTMLTableCellElement {
    const celda = document.createElement("td");

    celda.className = `px-2 py-3 align-middle ${clase}`;

    if (contenido) {
      celda.appendChild(contenido);
    }

    fila.appendChild(celda);

    return celda;
  }

  // =========================================
  // CARGAR CATALOGOS GENERALES
  // =========================================

  function cargarCatalogos(semestrePreferido?: string): void {
    semestre.replaceChildren();

    asesor.replaceChildren();

    agregarOpcion(semestre, "", "Seleccione un semestre");

    agregarOpcion(asesor, "", "Seleccione un asesor");

    if (!catalogos) {
      return;
    }

    for (const registro of catalogos.semestres) {
      agregarOpcion(semestre, registro.id, registro.codigo);
    }

    if (
      semestrePreferido &&
      catalogos.semestres.some((registro) => registro.id === semestrePreferido)
    ) {
      semestre.value = semestrePreferido;
    }

    for (const registro of catalogos.asesores) {
      if (!registro.activo) {
        continue;
      }

      agregarOpcion(asesor, registro.id, registro.nombre_completo);
    }

    actualizarTipoAsesor();
  }

  function actualizarTipoAsesor(): void {
    const seleccionado = catalogos?.asesores.find(
      (registro) => registro.id === asesor.value,
    );

    texto(
      "asa-tipo-asesor",
      seleccionado ? ETIQUETAS_TIPO_ASESOR[seleccionado.tipo_asesor] : "",
    );
  }

  // =========================================
  // CARGAR ESCUELAS SEGUN FACULTAD
  // =========================================

  function cargarEscuelas(fila: FilaServicio): void {
    fila.escuela.replaceChildren();

    agregarOpcion(fila.escuela, "", "Seleccione escuela");

    const escuelas =
      catalogos?.escuelas.filter(
        (registro) => registro.facultad_id === fila.facultad.value,
      ) ?? [];

    for (const escuela of escuelas) {
      agregarOpcion(fila.escuela, escuela.id, escuela.nombre);
    }

    fila.escuela.disabled =
      operacionEnCurso || requiereRecarga || escuelas.length === 0;
  }

  // =========================================
  // OBTENER DATOS DE UNA FILA
  // =========================================

  function obtenerDatosFila(fila: FilaServicio): DatosServicioAsesor {
    const escuela = catalogos?.escuelas.find(
      (registro) => registro.id === fila.escuela.value,
    );

    if (!escuela || escuela.facultad_id !== fila.facultad.value) {
      throw new Error("ESCUELA_ASESORIA_REQUERIDA");
    }

    return validarDatosServicioAsesor({
      escuela_id: fila.escuela.value,

      modalidad: fila.modalidad.value,

      cantidad: Number(fila.cantidad.value),

      monto_unitario: fila.tarifa.value.trim(),

      descripcion: fila.descripcion.value,

      observacion: fila.observacion.value,
    });
  }

  function obtenerOperacion(
    operacionId = "00000000-0000-4000-8000-000000000001",
  ): CrearServiciosAsesorMasivoInput {
    return validarCrearServiciosAsesorMasivoInput({
      operacion_id: operacionId,
      asesor_id: asesor.value,
      semestre_id: semestre.value,
      servicios: filas.map((fila) => obtenerDatosFila(fila)),
    });
  }

  // =========================================
  // ACTUALIZAR INDICADORES
  // =========================================

  function actualizarTotales(mostrarErrores = false): void {
    guardar.disabled = true;

    let cursos = 0;

    let sesiones = 0;

    let errorDetectado = false;

    const serviciosValidos: DatosServicioAsesor[] = [];

    filas.forEach((fila, indice) => {
      fila.numero.textContent = String(indice + 1);

      fila.eliminar.disabled =
        operacionEnCurso || requiereRecarga || filas.length <= 1;

      try {
        const cantidad = Number(fila.cantidad.value);

        const modalidad = validarModalidadAsesoria(fila.modalidad.value);

        const total = calcularTotalAsesoria(cantidad, fila.tarifa.value.trim());

        fila.subtotal.textContent = formatearMoneda(total);

        if (modalidad === "curso") {
          cursos += cantidad;
        } else {
          sesiones += cantidad;
        }

        serviciosValidos.push(obtenerDatosFila(fila));
      } catch {
        errorDetectado = true;

        fila.subtotal.textContent = "—";
      }
    });

    texto("asa-total-servicios", filas.length);

    texto("asa-total-cursos", errorDetectado ? "—" : cursos);

    texto("asa-total-sesiones", errorDetectado ? "—" : sesiones);

    texto(
      "asa-total-monto",
      errorDetectado
        ? "—"
        : formatearMoneda(calcularTotalServiciosAsesor(serviciosValidos)),
    );

    visible("asa-error-servicios", mostrarErrores && errorDetectado);

    if (errorDetectado) {
      texto(
        "asa-error-servicios",
        "Complete las facultades, escuelas, cantidades y tarifas de todos los servicios.",
      );
    }

    agregar.disabled =
      operacionEnCurso ||
      requiereRecarga ||
      filas.length >= MAXIMO_SERVICIOS_MASIVOS;

    if (
      errorDetectado ||
      operacionEnCurso ||
      requiereRecarga ||
      !confirmar.checked ||
      !catalogos
    ) {
      return;
    }

    try {
      obtenerOperacion();

      guardar.disabled = false;
    } catch {
      guardar.disabled = true;
    }
  }

  // =========================================
  // DETECTAR CAMBIOS
  // =========================================

  function notificarCambio(): void {
    confirmar.checked = false;

    actualizarTotales();
  }

  // =========================================
  // AGREGAR FILA DE SERVICIO
  // =========================================

  function agregarFila(): void {
    if (
      !catalogos ||
      operacionEnCurso ||
      requiereRecarga ||
      filas.length >= MAXIMO_SERVICIOS_MASIVOS
    ) {
      return;
    }

    const tr = document.createElement("tr");

    const facultad = crearSelector("Facultad", "min-w-[150px]");

    const escuela = crearSelector("Escuela profesional", "min-w-[180px]");

    const modalidad = crearSelector("Modalidad de asesoría", "min-w-[100px]");

    const cantidad = crearCampo("Cantidad", "min-w-[75px]");

    cantidad.type = "number";
    cantidad.min = "1";
    cantidad.max = "2147483647";
    cantidad.step = "1";
    cantidad.required = true;
    cantidad.value = "1";

    const tarifa = crearCampo("Tarifa unitaria", "min-w-[110px]");

    tarifa.inputMode = "decimal";
    tarifa.required = true;
    tarifa.value = "800.00";

    const descripcion = crearCampo(
      "Descripción del servicio",
      "min-w-[160px]",
      "Detalle opcional",
    );

    const observacion = crearCampo(
      "Observación del servicio",
      "min-w-[160px]",
      "Observación opcional",
    );

    const eliminar = document.createElement("button");

    eliminar.type = "button";

    eliminar.textContent = "Quitar";

    eliminar.className =
      "rounded-lg border border-red-200 px-2 py-2 text-xs text-red-600 hover:bg-red-50 disabled:opacity-40";

    agregarOpcion(facultad, "", "Seleccione facultad");

    for (const registro of catalogos.facultades) {
      agregarOpcion(facultad, registro.id, registro.nombre);
    }

    agregarOpcion(modalidad, "curso", "Curso");

    agregarOpcion(modalidad, "sesion", "Sesión");

    const numero = agregarCelda(tr, undefined, "text-center text-slate-500");

    agregarCelda(tr, facultad);
    agregarCelda(tr, escuela);
    agregarCelda(tr, modalidad);
    agregarCelda(tr, cantidad);
    agregarCelda(tr, tarifa);
    agregarCelda(tr, descripcion);
    agregarCelda(tr, observacion);

    const subtotal = agregarCelda(
      tr,
      undefined,
      "whitespace-nowrap text-right font-medium",
    );

    agregarCelda(tr, eliminar, "text-center");

    const fila: FilaServicio = {
      elemento: tr,
      numero,
      facultad,
      escuela,
      modalidad,
      cantidad,
      tarifa,
      descripcion,
      observacion,
      subtotal,
      eliminar,
    };

    facultad.addEventListener("change", () => {
      cargarEscuelas(fila);

      notificarCambio();
    });

    escuela.addEventListener("change", notificarCambio);

    modalidad.addEventListener("change", () => {
      tarifa.value =
        obtenerTarifaReferencialAsesoria(
          validarModalidadAsesoria(modalidad.value),
        ) ?? "";

      notificarCambio();
    });

    for (const campo of [cantidad, tarifa, descripcion, observacion]) {
      campo.addEventListener("input", notificarCambio);
    }

    eliminar.addEventListener("click", () => {
      if (operacionEnCurso || requiereRecarga || filas.length <= 1) {
        return;
      }

      filas = filas.filter((registro) => registro !== fila);

      fila.elemento.remove();

      notificarCambio();
    });

    filas.push(fila);

    tabla.appendChild(tr);

    cargarEscuelas(fila);

    notificarCambio();
  }

  // =========================================
  // BLOQUEAR CONTROLES
  // =========================================

  function actualizarControles(): void {
    const bloqueo = operacionEnCurso || requiereRecarga || !catalogos;

    semestre.disabled = bloqueo;

    asesor.disabled = bloqueo;

    confirmar.disabled = bloqueo;

    elemento<HTMLButtonElement>("asa-restablecer").disabled = bloqueo;

    elemento<HTMLButtonElement>("asa-cerrar").disabled = operacionEnCurso;

    elemento<HTMLButtonElement>("asa-cerrar-footer").disabled =
      operacionEnCurso;

    for (const fila of filas) {
      fila.facultad.disabled = bloqueo;

      fila.escuela.disabled = bloqueo || !fila.facultad.value;

      fila.modalidad.disabled = bloqueo;

      fila.cantidad.disabled = bloqueo;

      fila.tarifa.disabled = bloqueo;

      fila.descripcion.disabled = bloqueo;

      fila.observacion.disabled = bloqueo;
    }

    actualizarTotales();
  }

  // =========================================
  // RESTABLECER FORMULARIO
  // =========================================

  function restablecerFormulario(conservarSeleccion = false): void {
    const semestreAnterior = semestre.value;

    const asesorAnterior = asesor.value;

    formulario.reset();

    filas = [];

    tabla.replaceChildren();

    cargarCatalogos(conservarSeleccion ? semestreAnterior : undefined);

    if (conservarSeleccion) {
      asesor.value = asesorAnterior;
    }

    confirmar.checked = false;

    actualizarTipoAsesor();

    agregarFila();

    actualizarControles();
  }

  // =========================================
  // ABRIR MODAL
  // =========================================

  async function abrir(semestrePreferido?: string): Promise<void> {
    if (operacionEnCurso || requiereRecarga) {
      return;
    }

    consultaActual?.abort();

    const controlador = new AbortController();

    consultaActual = controlador;

    catalogos = null;

    ocultarMensaje();

    visible("asa-contenido", false);

    visible("asa-cargando", true);

    if (!modal.open) {
      modal.showModal();
    }

    try {
      const datos = await consultarCatalogosAsesores(controlador.signal);

      if (
        controlador.signal.aborted ||
        consultaActual !== controlador ||
        !modal.open
      ) {
        return;
      }

      catalogos = datos;

      restablecerFormulario();

      if (
        semestrePreferido &&
        datos.semestres.some((registro) => registro.id === semestrePreferido)
      ) {
        semestre.value = semestrePreferido;
      }

      visible("asa-cargando", false);

      visible("asa-contenido", true);

      actualizarControles();

      if (!datos.asesores.some((registro) => registro.activo)) {
        mostrarMensaje(
          "No existen asesores activos. Registre o active un asesor desde el catálogo.",
          "aviso",
        );
      }
    } catch (error) {
      if (controlador.signal.aborted) {
        return;
      }

      visible("asa-cargando", false);

      mostrarMensaje(mensajeError(error), "error");
    }
  }

  // =========================================
  // REGISTRAR SERVICIOS
  // =========================================

  formulario.addEventListener("submit", async (evento) => {
    evento.preventDefault();

    if (operacionEnCurso || requiereRecarga || !confirmar.checked) {
      return;
    }

    actualizarTotales(true);

    if (guardar.disabled) {
      return;
    }

    let entrada: CrearServiciosAsesorMasivoInput;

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
      const resultado = await ejecutarOperacionPendienteAsesor({
        accion: "crear_servicios_masivo",
        datos: entrada,
      });

      guardadoConfirmado = true;

      const registros = await consultarServiciosAsesores();

      const idsRegistrados = new Set(registros.map((registro) => registro.id));

      if (!resultado.servicios_ids?.every((id) => idsRegistrados.has(id))) {
        throw new Error(
          "No se pudieron verificar todos los servicios registrados.",
        );
      }

      limpiarOperacionPendienteAsesor(entrada.operacion_id);

      configuracion.alActualizar(registros);

      operacionEnCurso = false;

      restablecerFormulario(true);

      const mensaje = `${entrada.servicios.length} servicio(s) de asesoría registrado(s) correctamente.`;

      mostrarMensaje(mensaje, "exito");

      configuracion.alConfirmar(mensaje);
    } catch (error) {
      if (
        !guardadoConfirmado &&
        error instanceof ErrorApiAsesor &&
        error.status === 400
      ) {
        limpiarOperacionPendienteAsesor(entrada.operacion_id);

        mostrarMensaje(error.message, "error");

        confirmar.checked = false;
      } else {
        requiereRecarga = true;

        configuracion.alRequerirRecarga();

        mostrarMensaje(
          guardadoConfirmado
            ? "Los servicios fueron registrados, pero no se pudo actualizar el listado. Recargue la página."
            : `${mensajeError(error)} Recargue y verifique los servicios registrados antes de repetir la operación.`,

          "aviso",
        );
      }
    } finally {
      operacionEnCurso = false;

      actualizarControles();
    }
  });

  // =========================================
  // EVENTOS DEL FORMULARIO
  // =========================================

  agregar.addEventListener("click", agregarFila);

  semestre.addEventListener("change", notificarCambio);

  asesor.addEventListener("change", () => {
    actualizarTipoAsesor();

    notificarCambio();
  });

  confirmar.addEventListener("change", () => actualizarTotales(true));

  elemento("asa-restablecer").addEventListener("click", () => {
    if (operacionEnCurso || requiereRecarga) {
      return;
    }

    ocultarMensaje();

    restablecerFormulario(true);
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

    modal.close();
  }

  elemento("asa-cerrar").addEventListener("click", cerrar);

  elemento("asa-cerrar-footer").addEventListener("click", cerrar);

  modal.addEventListener("cancel", (evento) => {
    evento.preventDefault();

    cerrar();
  });

  return {
    abrir,
    cerrar,
  };
}
