import { ETIQUETAS_TIPO_ASESOR, type Asesor } from "../types/asesor";

import {
  validarCrearAsesorInput,
  validarActualizarAsesorInput,
} from "../utils/asesores";

import {
  consultarCatalogosAsesores,
  consultarAsesor,
  ejecutarOperacionAsesor,
  ErrorApiAsesor,
  type CatalogosAsesores,
  type OperacionAsesor,
} from "./asesores-api";

// =============================================
// CONFIGURACION
// =============================================

interface ConfiguracionModalAsesor {
  alActualizar: (catalogos: CatalogosAsesores) => void;

  alConfirmar: (mensaje: string) => void;

  alRequerirRecarga: () => void;
}

// =============================================
// INICIALIZAR MODAL
// =============================================

export function inicializarModalAsesor(
  configuracion: ConfiguracionModalAsesor,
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

  function normalizarBusqueda(valor: string): string {
    return valor
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  }

  // =========================================
  // REFERENCIAS DOM
  // =========================================

  const modal = elemento<HTMLDialogElement>("modal-asesor");

  const formulario = elemento<HTMLFormElement>("ase-formulario");

  const tipo = elemento<HTMLSelectElement>("ase-tipo");

  const buscarDocente = elemento<HTMLInputElement>("ase-buscar-docente");

  const docenteId = elemento<HTMLSelectElement>("ase-docente-id");

  const nombres = elemento<HTMLInputElement>("ase-nombres");

  const apellidos = elemento<HTMLInputElement>("ase-apellidos");

  const razonSocial = elemento<HTMLInputElement>("ase-razon-social");

  const activo = elemento<HTMLInputElement>("ase-activo");

  const guardar = elemento<HTMLButtonElement>("ase-guardar");

  const filtroBusqueda = elemento<HTMLInputElement>("ase-filtro-busqueda");

  const filtroTipo = elemento<HTMLSelectElement>("ase-filtro-tipo");

  const filtroEstado = elemento<HTMLSelectElement>("ase-filtro-estado");

  const tabla = elemento<HTMLTableSectionElement>("ase-tabla");

  // =========================================
  // ESTADO INTERNO
  // =========================================

  let catalogos: CatalogosAsesores | null = null;

  let asesorActual: Asesor | null = null;

  let consultaActual: AbortController | null = null;

  let operacionEnCurso = false;

  let requiereRecarga = false;

  // =========================================
  // MENSAJES
  // =========================================

  function mostrarMensaje(
    mensaje: string,
    estado: "exito" | "error" | "aviso",
  ): void {
    const destino = elemento("ase-mensaje");

    destino.className = "mb-4 rounded-lg border px-4 py-3 text-sm";

    const clases = {
      exito: ["border-emerald-200", "bg-emerald-50", "text-emerald-700"],

      error: ["border-red-200", "bg-red-50", "text-red-700"],

      aviso: ["border-amber-200", "bg-amber-50", "text-amber-800"],
    };

    destino.classList.add(...clases[estado]);

    destino.textContent = mensaje;
  }

  function ocultarMensaje(): void {
    visible("ase-mensaje", false);

    texto("ase-mensaje", "");
  }

  function mensajeError(error: unknown): string {
    return error instanceof Error
      ? error.message
      : "No se pudo completar la operación.";
  }

  // =========================================
  // OPCIONES DEL SELECTOR DE DOCENTES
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

  function cargarDocentes(): void {
    const seleccionado = docenteId.value;

    docenteId.replaceChildren();

    agregarOpcion(docenteId, "", "Seleccione un docente");

    if (!catalogos) {
      return;
    }

    // En edicion se conserva el docente vinculado.

    if (asesorActual?.tipo_asesor === "docente") {
      agregarOpcion(
        docenteId,
        asesorActual.docente_id!,
        asesorActual.nombre_completo,
      );

      docenteId.value = asesorActual.docente_id!;

      texto("ase-docentes-disponibles", "Docente vinculado al asesor.");

      return;
    }

    const palabras = normalizarBusqueda(buscarDocente.value)
      .split(/\s+/)
      .filter(Boolean);

    const disponibles = catalogos.docentes.filter((docente) => {
      if (docente.registrado_como_asesor) {
        return false;
      }

      const nombre = normalizarBusqueda(docente.nombre_completo);

      return palabras.every((palabra) => nombre.includes(palabra));
    });

    for (const docente of disponibles) {
      agregarOpcion(docenteId, docente.id, docente.nombre_completo);
    }

    if (disponibles.some((docente) => docente.id === seleccionado)) {
      docenteId.value = seleccionado;
    }

    texto(
      "ase-docentes-disponibles",
      `${disponibles.length} docentes disponibles`,
    );
  }

  // =========================================
  // VALIDAR FORMULARIO
  // =========================================

  function obtenerOperacion(): OperacionAsesor {
    if (asesorActual) {
      // Validar nombres y apellidos segun
      // el tipo original del asesor.

      const identidad = validarCrearAsesorInput({
        tipo_asesor: asesorActual.tipo_asesor,

        docente_id: asesorActual.docente_id,

        nombres: nombres.value,

        apellidos: apellidos.value,

        razon_social: razonSocial.value,
      });

      return {
        accion: "actualizar_asesor",

        ...validarActualizarAsesorInput({
          id: asesorActual.id,

          updated_at_esperado: asesorActual.updated_at,

          nombres: identidad.nombres,

          apellidos: identidad.apellidos,

          razon_social: identidad.razon_social,

          activo: activo.checked,
        }),
      };
    }

    return {
      accion: "crear_asesor",

      ...validarCrearAsesorInput({
        tipo_asesor: tipo.value,

        docente_id: docenteId.value || null,

        nombres: nombres.value,

        apellidos: apellidos.value,

        razon_social: razonSocial.value,
      }),
    };
  }

  function actualizarDisponibilidadGuardado(): void {
    guardar.disabled = true;

    if (!catalogos || operacionEnCurso || requiereRecarga) {
      return;
    }

    try {
      const operacion = obtenerOperacion();

      if (asesorActual && operacion.accion === "actualizar_asesor") {
        const sinCambios =
          operacion.nombres === asesorActual.nombres &&
          operacion.apellidos === asesorActual.apellidos &&
          operacion.razon_social === asesorActual.razon_social &&
          operacion.activo === asesorActual.activo;

        guardar.disabled = sinCambios;
      } else {
        guardar.disabled = false;
      }
    } catch {
      guardar.disabled = true;
    }
  }

  // =========================================
  // CAMPOS SEGUN TIPO DE ASESOR
  // =========================================

  function actualizarFormulario(): void {
    const esDocente = tipo.value === "docente";

    const esPersona = tipo.value === "persona_externa";

    const esEmpresa = tipo.value === "empresa_externa";

    const editando = asesorActual !== null;

    const bloqueo = operacionEnCurso || requiereRecarga || !catalogos;

    visible("ase-campo-docente", esDocente);

    const campoPersona = elemento("ase-campo-persona");

    campoPersona.classList.toggle("hidden", !esPersona);

    campoPersona.classList.toggle("grid", esPersona);

    visible("ase-campo-empresa", esEmpresa);

    visible("ase-campo-estado", editando);

    tipo.disabled = bloqueo || editando;

    buscarDocente.disabled = bloqueo || !esDocente || editando;

    docenteId.disabled = bloqueo || !esDocente || editando;

    docenteId.required = esDocente && !editando;

    nombres.disabled = bloqueo || !esPersona;

    nombres.required = esPersona;

    apellidos.disabled = bloqueo || !esPersona;

    apellidos.required = esPersona;

    razonSocial.disabled = bloqueo || !esEmpresa;

    razonSocial.required = esEmpresa;

    activo.disabled = bloqueo || !editando;

    elemento<HTMLButtonElement>("ase-restablecer").disabled = bloqueo;

    elemento<HTMLButtonElement>("ase-cerrar").disabled = operacionEnCurso;

    elemento<HTMLButtonElement>("ase-cerrar-footer").disabled =
      operacionEnCurso;

    texto(
      "ase-titulo-formulario",
      editando ? "Modificar asesor" : "Registrar nuevo asesor",
    );

    guardar.textContent = editando ? "Guardar cambios" : "Registrar asesor";

    actualizarDisponibilidadGuardado();
  }

  // =========================================
  // RESTABLECER FORMULARIO
  // =========================================

  function restablecerFormulario(): void {
    asesorActual = null;

    formulario.reset();

    elemento<HTMLInputElement>("ase-id").value = "";

    elemento<HTMLInputElement>("ase-version").value = "";

    tipo.value = "docente";

    buscarDocente.value = "";

    nombres.value = "";

    apellidos.value = "";

    razonSocial.value = "";

    activo.checked = true;

    cargarDocentes();

    actualizarFormulario();
  }

  // =========================================
  // INDICADORES DEL CATALOGO
  // =========================================

  function renderizarIndicadores(): void {
    const asesores = catalogos?.asesores ?? [];

    texto("ase-total-total", asesores.length);

    texto(
      "ase-total-docentes",
      asesores.filter((asesor) => asesor.tipo_asesor === "docente").length,
    );

    texto(
      "ase-total-externos",
      asesores.filter((asesor) => asesor.tipo_asesor === "persona_externa")
        .length,
    );

    texto(
      "ase-total-empresas",
      asesores.filter((asesor) => asesor.tipo_asesor === "empresa_externa")
        .length,
    );
  }

  // =========================================
  // EDITAR ASESOR
  // =========================================

  async function editarAsesor(id: string): Promise<void> {
    if (operacionEnCurso || requiereRecarga) {
      return;
    }

    consultaActual?.abort();

    const controlador = new AbortController();

    consultaActual = controlador;

    operacionEnCurso = true;

    ocultarMensaje();

    actualizarFormulario();

    renderizarTabla();

    try {
      const asesor = await consultarAsesor(id, controlador.signal);

      if (
        controlador.signal.aborted ||
        consultaActual !== controlador ||
        !modal.open
      ) {
        return;
      }

      asesorActual = asesor;

      elemento<HTMLInputElement>("ase-id").value = asesor.id;

      elemento<HTMLInputElement>("ase-version").value = asesor.updated_at;

      tipo.value = asesor.tipo_asesor;

      nombres.value = asesor.nombres ?? "";

      apellidos.value = asesor.apellidos ?? "";

      razonSocial.value = asesor.razon_social ?? "";

      activo.checked = asesor.activo;

      buscarDocente.value = "";

      cargarDocentes();

      formulario.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    } catch (error) {
      if (!controlador.signal.aborted) {
        mostrarMensaje(mensajeError(error), "error");
      }
    } finally {
      operacionEnCurso = false;

      actualizarFormulario();

      renderizarTabla();
    }
  }

  // =========================================
  // CONSTRUIR TABLA DE ASESORES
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

  function renderizarTabla(): void {
    tabla.replaceChildren();

    const palabras = normalizarBusqueda(filtroBusqueda.value)
      .split(/\s+/)
      .filter(Boolean);

    const registros = (catalogos?.asesores ?? []).filter((asesor) => {
      const coincideTipo =
        filtroTipo.value === "todos" || asesor.tipo_asesor === filtroTipo.value;

      const coincideEstado =
        filtroEstado.value === "todos" ||
        (filtroEstado.value === "activo" && asesor.activo) ||
        (filtroEstado.value === "inactivo" && !asesor.activo);

      const nombre = normalizarBusqueda(asesor.nombre_completo);

      const coincideBusqueda = palabras.every((palabra) =>
        nombre.includes(palabra),
      );

      return coincideTipo && coincideEstado && coincideBusqueda;
    });

    texto("ase-total-resultados", registros.length);

    if (registros.length === 0) {
      const fila = document.createElement("tr");

      const celda = agregarCelda(
        fila,
        "No existen asesores que coincidan con la consulta.",
        "py-6 text-center text-slate-500",
      );

      celda.colSpan = 4;

      tabla.appendChild(fila);

      return;
    }

    for (const asesor of registros) {
      const fila = document.createElement("tr");

      fila.className = "hover:bg-slate-50";

      agregarCelda(fila, asesor.nombre_completo, "font-medium text-slate-800");

      agregarCelda(fila, ETIQUETAS_TIPO_ASESOR[asesor.tipo_asesor]);

      const celdaEstado = agregarCelda(fila, "");

      const estado = document.createElement("span");

      estado.className = asesor.activo
        ? "rounded-full bg-emerald-50 px-2 py-1 text-xs text-emerald-700"
        : "rounded-full bg-slate-100 px-2 py-1 text-xs text-slate-600";

      estado.textContent = asesor.activo ? "Activo" : "Inactivo";

      celdaEstado.appendChild(estado);

      const acciones = agregarCelda(fila, "", "text-center");

      const boton = document.createElement("button");

      boton.type = "button";

      boton.textContent = "Gestionar";

      boton.className =
        "rounded-lg border border-blue-200 px-3 py-2 text-xs font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-50";

      boton.disabled = operacionEnCurso || requiereRecarga;

      boton.addEventListener("click", () => {
        void editarAsesor(asesor.id);
      });

      acciones.appendChild(boton);

      tabla.appendChild(fila);
    }
  }

  // =========================================
  // ACTUALIZAR CATALOGOS
  // =========================================

  function aplicarCatalogos(datos: CatalogosAsesores): void {
    catalogos = datos;

    renderizarIndicadores();

    renderizarTabla();

    cargarDocentes();

    actualizarFormulario();

    configuracion.alActualizar(datos);
  }

  // =========================================
  // ABRIR MODAL
  // =========================================

  async function abrir(): Promise<void> {
    if (operacionEnCurso || requiereRecarga) {
      return;
    }

    consultaActual?.abort();

    const controlador = new AbortController();

    consultaActual = controlador;

    catalogos = null;

    asesorActual = null;

    ocultarMensaje();

    visible("ase-contenido", false);

    visible("ase-cargando", true);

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

      aplicarCatalogos(datos);

      restablecerFormulario();

      visible("ase-contenido", true);

      visible("ase-cargando", false);
    } catch (error) {
      if (controlador.signal.aborted) {
        return;
      }

      visible("ase-cargando", false);

      mostrarMensaje(mensajeError(error), "error");
    }
  }

  // =========================================
  // GUARDAR ASESOR
  // =========================================

  formulario.addEventListener("submit", async (evento) => {
    evento.preventDefault();

    if (operacionEnCurso || requiereRecarga || guardar.disabled) {
      return;
    }

    let operacion: OperacionAsesor;

    try {
      operacion = obtenerOperacion();
    } catch (error) {
      mostrarMensaje(mensajeError(error), "error");

      return;
    }

    operacionEnCurso = true;

    ocultarMensaje();

    actualizarFormulario();

    renderizarTabla();

    let guardadoConfirmado = false;

    try {
      const resultado = await ejecutarOperacionAsesor(operacion);

      guardadoConfirmado = true;

      const datos = await consultarCatalogosAsesores();

      aplicarCatalogos(datos);

      restablecerFormulario();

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
            ? "El asesor fue guardado, pero no se pudo actualizar el catálogo. Recargue la página."
            : `${mensajeError(error)} Recargue la página y verifique el catálogo antes de volver a registrar.`,

          "aviso",
        );
      }
    } finally {
      operacionEnCurso = false;

      actualizarFormulario();

      renderizarTabla();
    }
  });

  // =========================================
  // EVENTOS
  // =========================================

  tipo.addEventListener("change", () => {
    actualizarFormulario();
  });

  buscarDocente.addEventListener("input", () => {
    cargarDocentes();

    actualizarDisponibilidadGuardado();
  });

  docenteId.addEventListener("change", actualizarDisponibilidadGuardado);

  for (const campo of [nombres, apellidos, razonSocial]) {
    campo.addEventListener("input", actualizarDisponibilidadGuardado);
  }

  activo.addEventListener("change", actualizarDisponibilidadGuardado);

  filtroBusqueda.addEventListener("input", renderizarTabla);

  filtroTipo.addEventListener("change", renderizarTabla);

  filtroEstado.addEventListener("change", renderizarTabla);

  elemento("ase-restablecer").addEventListener("click", () => {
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

    asesorActual = null;

    modal.close();
  }

  elemento("ase-cerrar").addEventListener("click", cerrar);

  elemento("ase-cerrar-footer").addEventListener("click", cerrar);

  modal.addEventListener("cancel", (evento) => {
    evento.preventDefault();

    cerrar();
  });

  return {
    abrir,
    cerrar,
  };
}
