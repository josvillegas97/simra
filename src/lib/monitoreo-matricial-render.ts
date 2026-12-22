// =====================================================
// SIMRA - MONITOREO MATRICIAL
// ETAPA 31.4.11
// RENDERIZADO DINAMICO TIPO EXCEL
// =====================================================

import type {
  EstructuraVisualMatricial,
  ConfiguracionVisualMatricial,
  CatalogosRenderizadoMatricial,
  FilaVisualMatricial,
  BloqueSesionMatricial,
} from "../types/monitoreo-matricial.ts";

import {
  obtenerSesionesVisiblesMatricial,
  obtenerBloquesSesionMatricial,
  normalizarAnchoColumnaMatricial,
  calcularAvanceSesionMatricial,
} from "./monitoreo-matricial.ts";

import { enlaceSeguroMonitoreo, MAX_ENLACE_RECURSOS } from "./monitoreo-enlaces.ts";

import { esTransicionRecursoPermitidaConTI } from "./monitoreo-estados-recurso.ts";

import {
  crearSelectorMatricial,
  crearObservacionMatricial,
  convertirCatalogoMatricial,
  convertirEmpresasMatriciales,
  convertirPersonalMatricial,
  convertirCatalogoLMSMatricial,
} from "./monitoreo-matricial-controles.ts";

import type { DefinicionColumnaMatricial } from "./monitoreo-matricial-columnas.ts";

import {
  COLUMNAS_GENERALES_MATRICIALES,
  COLUMNAS_LMS_MATRICIALES,
  COLUMNAS_DETALLADAS_SESION_MATRICIALES,
  obtenerColumnasSesionMatricial,
  obtenerAnchoColumnaMatricial,
  esColumnaVisibleMatricial,
} from "./monitoreo-matricial-columnas.ts";

// =====================================================
// 1. DEFINICION DE COLUMNAS
// =====================================================

const COLUMNAS_GENERALES = COLUMNAS_GENERALES_MATRICIALES.map(
  (columna) => columna.etiqueta,
);

const COLUMNAS_SESION = COLUMNAS_DETALLADAS_SESION_MATRICIALES.map(
  (columna) => columna.etiqueta,
);

const COLUMNAS_LMS = [
  "Observaciones Despliegue",
  "Programa Curricular",
  "Planificación Base",
  "Ciclo LMS",
  "Obs",
];

// =====================================================
// 2. FUNCIONES AUXILIARES
// =====================================================

function crearCelda(
  fila: HTMLTableRowElement,
  valor: string | number | null | undefined,
  clase = "",
  rowSpan = 1,
  colSpan = 1,
): HTMLTableCellElement {
  const celda = fila.insertCell();

  celda.textContent =
    valor === null || valor === undefined || valor === "" ? "—" : String(valor);

  celda.className = clase;

  celda.rowSpan = rowSpan;

  celda.colSpan = colSpan;

  return celda;
}

function crearEncabezado(
  fila: HTMLTableRowElement,
  texto: string,
  clase = "",
  colSpan = 1,
): HTMLTableCellElement {
  const encabezado = document.createElement("th");

  encabezado.textContent = texto;

  encabezado.className = clase;

  encabezado.colSpan = colSpan;

  encabezado.scope = colSpan > 1 ? "colgroup" : "col";

  fila.append(encabezado);

  return encabezado;
}

// =====================================================
// 4. APLICAR COLORES OFICIALES
// =====================================================

function aplicarColorEstado(
  celda: HTMLTableCellElement,
  color: string | undefined,
): void {
  if (!color || !/^#[0-9a-f]{6}$/i.test(color)) {
    return;
  }

  celda.style.backgroundColor = `${color}26`;

  celda.style.borderLeft = `3px solid ${color}`;

  celda.style.fontWeight = "600";
}

function crearCeldaEstado(
  fila: HTMLTableRowElement,
  registros: readonly {
    id: string;
    nombre: string;
    color: string;
  }[],
  id: string | null | undefined,
  rowSpan = 1,
): HTMLTableCellElement {
  const estado = registros.find((registro) => registro.id === id);

  const celda = crearCelda(
    fila,
    estado?.nombre ?? (id ? "Referencia no disponible" : "Sin asignar"),
    "matriz-celda-centro",
    rowSpan,
  );

  aplicarColorEstado(celda, estado?.color);

  return celda;
}

// =====================================================
// 5. CALCULAR FILAS DE UNA SESION
// =====================================================

function cantidadFilasBloque(bloque: BloqueSesionMatricial): number {
  if (bloque.sesion.tipo_sesion === "evaluacion") {
    return 1;
  }

  return Math.max(1, bloque.recursos.length);
}

function cantidadFilasSesion(bloques: BloqueSesionMatricial[]): number {
  return bloques.reduce(
    (total, bloque) => total + cantidadFilasBloque(bloque),
    0,
  );
}

// =====================================================
// 6. RENDERIZAR DATOS GENERALES
// =====================================================

function renderizarDatosGenerales(
  filaHTML: HTMLTableRowElement,
  fila: FilaVisualMatricial,
  catalogos: CatalogosRenderizadoMatricial,
  configuracion: ConfiguracionVisualMatricial,
  cantidadFilas: number,
): void {
  const curso = fila.curso;

  const monitoreo = fila.monitoreo;

  if (configuracion.mostrar_datos_generales) {
    const celdaEmpresa = crearCelda(
      filaHTML,

      null,

      "matriz-columna-emp",

      cantidadFilas,
    );

    const selectorEmpresa = crearSelectorMatricial({
      entidad: "curso",

      campo: "empresa_id",

      registro_id: monitoreo?.id ?? null,

      curso_semestre_id: curso.id,

      updated_at: monitoreo?.updated_at ?? null,

      valor: monitoreo?.empresa_id ?? null,

      opciones: convertirEmpresasMatriciales(catalogos.empresas),

      permitir_vacio: true,

      etiqueta_vacio: "—",

      bloqueado: !monitoreo || !monitoreo.updated_at,

      motivo_bloqueo: !monitoreo
        ? "El curso todavía no tiene monitoreo registrado."
        : !monitoreo.updated_at
          ? "No se dispone de la versión del registro."
          : undefined,
    });

    celdaEmpresa.replaceChildren(selectorEmpresa);
  }

  // El curso siempre permanece visible.

  const celdaCurso = crearCelda(
    filaHTML,
    curso.nombre_curso,
    "matriz-columna-curso matriz-nombre-curso",
    cantidadFilas,
  );

  celdaCurso.dataset.cursoSemestreId = curso.id;

  const carpeta = enlaceSeguroMonitoreo(curso.carpeta_url);
  if (carpeta) {
    const enlace = document.createElement("a");
    enlace.href = carpeta;
    enlace.target = "_blank";
    enlace.rel = "noopener noreferrer";
    enlace.className = "matriz-enlace-externo";
    enlace.textContent = curso.nombre_curso;
    enlace.title = "Abrir carpeta del curso";
    celdaCurso.replaceChildren(enlace);
  }

  if (!monitoreo) {
    const aviso = document.createElement("div");

    aviso.className = "matriz-celda-secundaria";

    aviso.textContent = "Monitoreo automático no disponible";

    celdaCurso.append(aviso);
  }

  if (!configuracion.mostrar_datos_generales) {
    return;
  }

  const celdaRecursos = crearCelda(filaHTML, null, "", cantidadFilas);
  const editorRecursos = crearObservacionMatricial({
    entidad: "curso",
    campo: "recursos_url",
    registro_id: monitoreo?.id ?? null,
    curso_semestre_id: curso.id,
    updated_at: monitoreo?.updated_at ?? null,
    valor: monitoreo?.recursos_url ?? null,
    maxlength: MAX_ENLACE_RECURSOS,
    placeholder: "Asignar enlace...",
    bloqueado: !monitoreo || !monitoreo.updated_at,
  });
  editorRecursos.rows = 1;
  editorRecursos.setAttribute("aria-label", "Enlace de recursos de " + curso.nombre_curso);
  editorRecursos.title = "Pegue el enlace y salga del campo para guardar.";
  celdaRecursos.replaceChildren(editorRecursos);

  const recursos = enlaceSeguroMonitoreo(monitoreo?.recursos_url);
  if (recursos) {
    const enlace = document.createElement("a");
    enlace.href = recursos;
    enlace.target = "_blank";
    enlace.rel = "noopener noreferrer";
    enlace.className = "matriz-enlace-externo matriz-enlace-recursos";
    enlace.dataset.matrizNoExportar = "true";
    enlace.textContent = "Abrir recursos";
    celdaRecursos.append(enlace);
  }

  crearCelda(filaHTML, curso.nombre_facultad, "", cantidadFilas);

  crearCelda(filaHTML, curso.nombre_escuela, "", cantidadFilas);

  crearCelda(filaHTML, curso.ciclo, "matriz-celda-centro", cantidadFilas);

  // Docentes institucionales agrupados.

  const celdaDocentes = crearCelda(filaHTML, null, "", cantidadFilas);

  if (curso.docentes.length > 0) {
    celdaDocentes.textContent = "";

    const contenedor = document.createElement("div");

    contenedor.className = "matriz-docentes";

    for (const docente of curso.docentes) {
      const elemento = document.createElement("div");

      elemento.className = "matriz-docente";

      elemento.textContent = docente.nombre_completo;

      contenedor.append(elemento);
    }

    celdaDocentes.append(contenedor);
  }

  // Estado MDI.

  const celdaMDI = crearCeldaEstado(
    filaHTML,

    catalogos.estados_mdi,

    monitoreo?.estado_mdi_id,

    cantidadFilas,
  );

  const selectorMDI = crearSelectorMatricial({
    entidad: "curso",

    campo: "estado_mdi_id",

    registro_id: monitoreo?.id ?? null,

    curso_semestre_id: curso.id,

    updated_at: monitoreo?.updated_at ?? null,

    valor: monitoreo?.estado_mdi_id ?? null,

    opciones: convertirCatalogoMatricial(catalogos.estados_mdi),

    permitir_vacio: false,

    etiqueta_vacio: "Sin registrar",

    bloqueado: !monitoreo || !monitoreo.updated_at,

    motivo_bloqueo: !monitoreo
      ? "El curso todavía no tiene monitoreo registrado."
      : !monitoreo.updated_at
        ? "No se dispone de la versión del registro."
        : undefined,
  });

  celdaMDI.replaceChildren(selectorMDI);

  // Diseñador instruccional.

  const celdaDI = crearCelda(
    filaHTML,

    null,

    "matriz-fin-grupo",

    cantidadFilas,
  );

  const selectorDI = crearSelectorMatricial({
    entidad: "curso",

    campo: "di_id",

    registro_id: monitoreo?.id ?? null,

    curso_semestre_id: curso.id,

    updated_at: monitoreo?.updated_at ?? null,

    valor: monitoreo?.di_id ?? null,

    opciones: convertirPersonalMatricial(catalogos.disenadores_instruccionales),

    permitir_vacio: true,

    etiqueta_vacio: "Sin asignar",

    bloqueado: !monitoreo || !monitoreo.updated_at,

    motivo_bloqueo: !monitoreo
      ? "El curso todavía no tiene monitoreo registrado."
      : !monitoreo.updated_at
        ? "No se dispone de la versión del registro."
        : undefined,
  });

  celdaDI.replaceChildren(selectorDI);
}

// =====================================================
// 6.1. CREAR SELECTOR DE RESPONSABLE TI
// =====================================================

function crearSelectorTIMatricial(
  bloque: BloqueSesionMatricial,
  catalogos: CatalogosRenderizadoMatricial,
  cursoSemestreId: string,
): HTMLSelectElement {
  const despliegue = bloque.sesion.despliegue;

  const avance = bloque.sesion.avance;

  const responsableAsignado = Boolean(despliegue?.responsable_ti_id);

  // ===============================================
  // VALIDAR DISPONIBILIDAD DE ASIGNACION TI
  // ===============================================

  let motivoBloqueoTI: string | undefined;

  if (!bloque.unidad.activo) {
    motivoBloqueoTI = "La unidad académica está inactiva.";
  } else if (!bloque.sesion.activo) {
    motivoBloqueoTI = "La sesión académica está inactiva.";
  } else if (bloque.sesion.tipo_sesion !== "recursos") {
    motivoBloqueoTI = "La asignación TI no corresponde a esta sesión.";
  } else if (responsableAsignado || despliegue) {
    motivoBloqueoTI = "La reasignación de TI no está habilitada.";
  } else if (!avance) {
    motivoBloqueoTI = "No se dispone de la información de avance.";
  } else if (avance.responsable_ti_id !== null) {
    motivoBloqueoTI = "La sesión ya tiene un responsable TI.";
  } else if (avance.recursos_activos === 0) {
    motivoBloqueoTI = "La sesión no tiene recursos activos.";
  } else if (avance.recursos_aprobados === 0) {
    motivoBloqueoTI = "Debe existir al menos un recurso aprobado.";
  } else if (
    !catalogos.responsables_ti.some((responsable) => responsable.activo)
  ) {
    motivoBloqueoTI = "No existen responsables TI activos.";
  }

  // ===============================================
  // CREAR SELECTOR
  // ===============================================

  const selector = crearSelectorMatricial({
    entidad: "despliegue",

    campo: "responsable_ti_id",

    registro_id: despliegue?.id ?? null,

    curso_semestre_id: cursoSemestreId,

    sesion_id: bloque.sesion.id,

    updated_at: despliegue?.updated_at ?? null,

    valor: despliegue?.responsable_ti_id ?? null,

    opciones: convertirPersonalMatricial(catalogos.responsables_ti),

    permitir_vacio: false,

    etiqueta_vacio: "Sin asignar",

    bloqueado: Boolean(motivoBloqueoTI),

    motivo_bloqueo: motivoBloqueoTI,
  });

  return selector;
}

// =====================================================
// 6.1. SELECTORES PARA NUEVOS RECURSOS MATRICIALES
// =====================================================

function crearSelectorNuevoRecursoMatricial(
  campo: "tipo" | "estado",

  bloque: BloqueSesionMatricial,

  cursoSemestreId: string,

  opciones: readonly {
    id: string;
    nombre: string;
  }[],
): HTMLSelectElement {
  const selector = document.createElement("select");

  // ===================================================
  // IDENTIFICAR CONTROL
  // ===================================================

  selector.className = "matriz-select";

  selector.dataset.matrizNuevoRecurso = campo;

  selector.dataset.cursoSemestreId = cursoSemestreId;

  selector.dataset.sesionId = bloque.sesion.id;

  selector.dataset.sesionUpdatedAt = bloque.sesion.updated_at;

  // ===================================================
  // ACCESIBILIDAD
  // ===================================================

  const etiqueta =
    campo === "tipo"
      ? "Seleccionar tipo de recurso"
      : "Seleccionar estado del recurso";

  selector.title = etiqueta;

  selector.setAttribute(
    "aria-label",
    `${etiqueta} de la sesión ${bloque.sesion.numero}`,
  );

  // ===================================================
  // OPCION INICIAL
  // ===================================================

  const opcionInicial = document.createElement("option");

  opcionInicial.value = "";

  opcionInicial.textContent =
    campo === "tipo" ? "Seleccionar recurso" : "Seleccionar estado";

  selector.append(opcionInicial);

  // ===================================================
  // OPCIONES DEL CATALOGO OFICIAL
  // ===================================================

  for (const registro of opciones) {
    const opcion = document.createElement("option");

    opcion.value = registro.id;

    opcion.textContent = registro.nombre;

    selector.append(opcion);
  }

  // ===================================================
  // ESTADO INICIAL DEL CONTROL
  // ===================================================

  selector.value = "";

  selector.disabled = campo === "estado" || opciones.length === 0;

  return selector;
}

// =====================================================
// 7. RENDERIZAR BLOQUE DE SESION
// =====================================================

function renderizarBloqueSesion(
  filasHTML: HTMLTableRowElement[],
  bloque: BloqueSesionMatricial,
  inicio: number,
  catalogos: CatalogosRenderizadoMatricial,
  cursoSemestreId: string,
): number {
  const cantidad = cantidadFilasBloque(bloque);

  const primeraFila = filasHTML[inicio];

  // ===============================================
  // 7.1. SESION DE EVALUACION
  // ===============================================

  if (bloque.sesion.tipo_sesion === "evaluacion") {
    crearCelda(
      primeraFila,
      `Evaluación · U${bloque.unidad.numero}`,
      "matriz-evaluacion matriz-fin-grupo",
      1,
      COLUMNAS_SESION.length,
    );

    return cantidad;
  }

  // ===============================================
  // 7.2. SESION SIN RECURSOS
  // ===============================================

  if (bloque.recursos.length === 0) {
    // =================================================
    // CREAR CELDAS DE LA SESION
    // =================================================

    const celdaRecurso = crearCelda(
      primeraFila,
      "Sin recursos",
      "matriz-sin-recursos",
    );

    crearCelda(primeraFila, `U${bloque.unidad.numero}`, "matriz-celda-centro");

    // DISEÑADOR

    crearCelda(primeraFila, "—");

    // TIPO DE PERSONAL

    crearCelda(primeraFila, "—");

    // RESPONSABLE TI

    const celdaTI = crearCelda(primeraFila, null);

    celdaTI.replaceChildren(
      crearSelectorTIMatricial(bloque, catalogos, cursoSemestreId),
    );

    // ESTADO DEL RECURSO

    const celdaEstado = crearCelda(primeraFila, "—", "matriz-fin-grupo");

    // =================================================
    // VALIDAR DISPONIBILIDAD DE CREACION
    // =================================================

    const puedeCrearRecurso =
      bloque.unidad.activo &&
      bloque.sesion.activo &&
      bloque.sesion.tipo_sesion === "recursos" &&
      Boolean(bloque.sesion.updated_at);

    if (!puedeCrearRecurso) {
      return cantidad;
    }

    // =================================================
    // TIPOS DE RECURSO DISPONIBLES
    // =================================================

    const tiposDisponibles = catalogos.tipos_recurso.filter(
      (tipo) => tipo.activo,
    );

    // =================================================
    // ESTADOS DISPONIBLES PARA NUEVOS RECURSOS
    // =================================================

    const estadosDisponibles = catalogos.estados_recurso.filter((estado) => {
      if (!estado.activo) {
        return false;
      }

      const nombreNormalizado = estado.nombre
        .trim()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();

      if (
        estado.codigo === "evaluacion" ||
        nombreNormalizado === "evaluacion"
      ) {
        return false;
      }

      if (estado.codigo === "aprobado" || estado.codigo === "implementado") {
        return false;
      }

      return true;
    });

    // =================================================
    // VALIDAR CATALOGOS DISPONIBLES
    // =================================================

    if (tiposDisponibles.length === 0 || estadosDisponibles.length === 0) {
      celdaRecurso.title =
        "No se dispone de tipos de recurso o estados activos.";

      return cantidad;
    }

    // =================================================
    // SELECTOR DE TIPO DE RECURSO
    // =================================================

    const selectorRecurso = crearSelectorNuevoRecursoMatricial(
      "tipo",
      bloque,
      cursoSemestreId,
      tiposDisponibles,
    );

    celdaRecurso.replaceChildren(selectorRecurso);

    celdaRecurso.classList.remove("matriz-sin-recursos");

    // =================================================
    // SELECTOR DE ESTADO
    // =================================================

    const selectorEstado = crearSelectorNuevoRecursoMatricial(
      "estado",
      bloque,
      cursoSemestreId,
      estadosDisponibles,
    );

    celdaEstado.replaceChildren(selectorEstado);

    return cantidad;
  }

  // ===============================================
  // 7.3. RECURSOS EXISTENTES
  // ===============================================

  bloque.recursos.forEach((recurso, indice) => {
    const filaHTML = filasHTML[inicio + indice];

    // =============================================
    // VALIDAR CONDICIONES DE EDICION DEL RECURSO
    // =============================================

    const estadoActualRecurso = catalogos.estados_recurso.find(
      (estado) => estado.id === recurso.estado_recurso_id,
    );

    let motivoBloqueoRecurso: string | undefined;

    if (!bloque.unidad.activo) {
      motivoBloqueoRecurso = "La unidad académica está inactiva.";
    } else if (!bloque.sesion.activo) {
      motivoBloqueoRecurso = "La sesión académica está inactiva.";
    } else if (!recurso.activo) {
      motivoBloqueoRecurso = "El recurso está inactivo.";
    } else if (!recurso.updated_at) {
      motivoBloqueoRecurso = "No se dispone de la versión del recurso.";
    } else if (!estadoActualRecurso) {
      motivoBloqueoRecurso = "No se pudo identificar el estado del recurso.";
    } else if (estadoActualRecurso.codigo === "implementado") {
      motivoBloqueoRecurso = "El recurso ya fue implementado.";
    } else if (estadoActualRecurso.codigo === "aprobado") {
      motivoBloqueoRecurso = "El recurso ya fue aprobado.";
    }

    const bloquearEdicionRecurso = Boolean(motivoBloqueoRecurso);

    // Tipo de recurso.

    const celdaRecurso = crearCelda(
      filaHTML,

      null,

      recurso.activo ? "" : "matriz-inactivo",
    );

    const selectorRecurso = crearSelectorMatricial({
      entidad: "recurso",

      campo: "tipo_recurso_id",

      registro_id: recurso.id,

      curso_semestre_id: cursoSemestreId,

      sesion_id: bloque.sesion.id,

      updated_at: recurso.updated_at,

      valor: recurso.tipo_recurso_id,

      opciones: convertirCatalogoMatricial(catalogos.tipos_recurso),

      permitir_vacio: false,

      bloqueado: bloquearEdicionRecurso,

      motivo_bloqueo: motivoBloqueoRecurso,
    });

    celdaRecurso.replaceChildren(selectorRecurso);

    celdaRecurso.title =
      catalogos.tipos_recurso.find(
        (tipo) => tipo.id === recurso.tipo_recurso_id,
      )?.nombre ?? "Tipo de recurso no disponible";

    celdaRecurso.dataset.recursoId = recurso.id;
    // Unidad agrupada.

    if (indice === 0) {
      const celdaUnidad = crearCelda(
        filaHTML,
        `U${bloque.unidad.numero}`,
        "matriz-celda-centro matriz-celda-agrupada",
        cantidad,
      );

      celdaUnidad.title = bloque.unidad.nombre ?? "";
    }

    // Diseñador del recurso.

    const celdaDisenador = crearCelda(filaHTML, null);

    const selectorDisenador = crearSelectorMatricial({
      entidad: "recurso",

      campo: "disenador_id",

      registro_id: recurso.id,

      curso_semestre_id: cursoSemestreId,

      sesion_id: bloque.sesion.id,

      updated_at: recurso.updated_at,

      valor: recurso.disenador_id,

      opciones: convertirPersonalMatricial(catalogos.disenadores),

      permitir_vacio: true,

      etiqueta_vacio: "Sin asignar",

      bloqueado: bloquearEdicionRecurso,

      motivo_bloqueo: motivoBloqueoRecurso,
    });

    // Conservar la condicion laboral existente.

    selectorDisenador.dataset.tipoPersonal = recurso.tipo_personal ?? "";

    selectorDisenador.dataset.fueraHorario =
      recurso.fuera_horario === null ? "" : String(recurso.fuera_horario);

    celdaDisenador.replaceChildren(selectorDisenador);

    // =================================================
    // TIPO DE PERSONAL Y CONDICION LABORAL
    // =================================================

    const celdaTipoPersonal = crearCelda(filaHTML, null);

    if (recurso.disenador_id && recurso.tipo_personal) {
      const condicion = document.createElement("div");

      condicion.textContent =
        recurso.tipo_personal === "Interno"
          ? recurso.fuera_horario === true
            ? "Interno · Extras"
            : recurso.fuera_horario === false
              ? "Interno · Jornada laboral"
              : "Interno · Sin condición"
          : recurso.tipo_personal;

      celdaTipoPersonal.replaceChildren(condicion);
    }

    // Permitir modificar el horario del personal interno.

    if (recurso.tipo_personal === "Interno" && !bloquearEdicionRecurso) {
      const botonHorario = document.createElement("button");

      botonHorario.type = "button";

      botonHorario.className = "matriz-editar-horario";

      botonHorario.textContent = "Editar condición";

      botonHorario.title =
        "Modificar condición laboral sin cambiar de diseñador";

      botonHorario.dataset.editarHorario = "true";

      botonHorario.dataset.registroId = recurso.id;

      botonHorario.dataset.cursoSemestreId = cursoSemestreId;

      botonHorario.dataset.sesionId = bloque.sesion.id;

      botonHorario.dataset.updatedAt = recurso.updated_at;

      botonHorario.dataset.disenadorId = recurso.disenador_id;

      botonHorario.dataset.fueraHorario =
        recurso.fuera_horario === null ? "" : String(recurso.fuera_horario);

      celdaTipoPersonal.append(botonHorario);
    }

    // Responsable TI agrupado.

    if (indice === 0) {
      const celdaTI = crearCelda(
        filaHTML,

        null,

        "matriz-celda-agrupada",

        cantidad,
      );

      celdaTI.replaceChildren(
        crearSelectorTIMatricial(bloque, catalogos, cursoSemestreId),
      );
    }

    // Estado individual del recurso.

    const celdaEstado = crearCeldaEstado(
      filaHTML,
      catalogos.estados_recurso,
      recurso.estado_recurso_id,
    );

    celdaEstado.classList.add("matriz-fin-grupo");

    // =============================================
    // VALIDAR EDICION DEL ESTADO DEL RECURSO
    // =============================================

    let motivoBloqueoEstado: string | undefined;

    if (!bloque.unidad.activo) {
      motivoBloqueoEstado = "La unidad académica está inactiva.";
    } else if (!bloque.sesion.activo) {
      motivoBloqueoEstado = "La sesión académica está inactiva.";
    } else if (bloque.sesion.tipo_sesion !== "recursos") {
      motivoBloqueoEstado = "El estado no corresponde a esta sesión.";
    } else if (!recurso.activo) {
      motivoBloqueoEstado = "El recurso está inactivo.";
    } else if (!recurso.updated_at) {
      motivoBloqueoEstado = "No se dispone de la versión del recurso.";
    } else if (!estadoActualRecurso) {
      motivoBloqueoEstado = "No se pudo identificar el estado del recurso.";
    } else if (estadoActualRecurso.codigo === "implementado") {
      motivoBloqueoEstado = "El recurso ya fue implementado.";
    }

    const bloquearEdicionEstado = Boolean(motivoBloqueoEstado);

    // =============================================
    // DETERMINAR DISPONIBILIDAD DE IMPLEMENTACION
    // =============================================

    const avanceSesion = bloque.sesion.avance;

    const puedeImplementarRecurso =
      !bloquearEdicionEstado &&
      estadoActualRecurso?.codigo === "aprobado" &&
      Boolean(bloque.sesion.despliegue?.responsable_ti_id) &&
      Boolean(bloque.sesion.updated_at) &&
      avanceSesion?.activo === true &&
      avanceSesion.tipo_sesion === "recursos" &&
      avanceSesion.responsable_ti_id !== null &&
      avanceSesion.recursos_aprobados > 0;

    // =============================================
    // FILTRAR ESTADOS DISPONIBLES
    // =============================================

    const estadosDisponibles = catalogos.estados_recurso.filter((estado) => {
      // Conservar siempre el estado actual
      // para mostrar correctamente el registro.

      if (estado.id === recurso.estado_recurso_id) {
        return true;
      }

      if (!estado.activo) {
        return false;
      }

      const nombreNormalizado = estado.nombre
        .trim()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();

      // Evaluacion es un tipo de sesion.

      if (
        estado.codigo === "evaluacion" ||
        nombreNormalizado === "evaluacion"
      ) {
        return false;
      }

      // Implementado requiere condiciones especiales.

      if (estado.codigo === "implementado") {
        return puedeImplementarRecurso;
      }

      return esTransicionRecursoPermitidaConTI({
        tieneTI: Boolean(bloque.sesion.despliegue?.responsable_ti_id),

        recursoId: recurso.id,

        estadoActualId: recurso.estado_recurso_id,

        estadoDestinoId: estado.id,

        recursos: bloque.sesion.recursos,

        estados: catalogos.estados_recurso,
      });
    });

    const selectorEstado = crearSelectorMatricial({
      entidad: "recurso",

      campo: "estado_recurso_id",

      registro_id: recurso.id,

      curso_semestre_id: cursoSemestreId,

      sesion_id: bloque.sesion.id,

      updated_at: recurso.updated_at,

      valor: recurso.estado_recurso_id,

      opciones: convertirCatalogoMatricial(estadosDisponibles),

      permitir_vacio: false,

      bloqueado: bloquearEdicionEstado,

      motivo_bloqueo: motivoBloqueoEstado,
    });

    celdaEstado.replaceChildren(selectorEstado);
  });

  return cantidad;
}

// =====================================================
// 8. RENDERIZAR SESION COMPLETA
// =====================================================

function renderizarSesion(
  filasHTML: HTMLTableRowElement[],
  bloques: BloqueSesionMatricial[],
  catalogos: CatalogosRenderizadoMatricial,
  cursoSemestreId: string,
): void {
  if (bloques.length === 0) {
    crearCelda(
      filasHTML[0],
      "—",
      "matriz-no-aplica matriz-fin-grupo",
      filasHTML.length,
      COLUMNAS_SESION.length,
    );

    return;
  }

  let posicion = 0;

  for (const bloque of bloques) {
    posicion += renderizarBloqueSesion(
      filasHTML,
      bloque,
      posicion,
      catalogos,
      cursoSemestreId,
    );
  }

  // Completar el espacio cuando otra sesion
  // del mismo curso contiene mas recursos.

  const filasRestantes = filasHTML.length - posicion;

  if (filasRestantes > 0) {
    crearCelda(
      filasHTML[posicion],
      "",
      "matriz-no-aplica matriz-fin-grupo",
      filasRestantes,
      COLUMNAS_SESION.length,
    ).textContent = "";
  }
}

// =====================================================
// 9. RENDERIZAR INFORMACION LMS
// =====================================================

function renderizarLMS(
  filaHTML: HTMLTableRowElement,

  fila: FilaVisualMatricial,

  cantidadFilas: number,

  catalogos: CatalogosRenderizadoMatricial,
): void {
  const lms = fila.lms;

  // Contexto compartido por los cinco campos LMS.

  const contexto = {
    entidad: "lms" as const,

    registro_id: lms?.id ?? null,

    curso_semestre_id: fila.curso.id,

    updated_at: lms?.updated_at ?? null,

    bloqueado: Boolean(lms && (!lms.id || !lms.updated_at)),

    motivo_bloqueo:
      lms && (!lms.id || !lms.updated_at)
        ? "No se dispone de la identidad o versión del registro LMS."
        : undefined,
  };

  // ===================================================
  // 9.1. OBSERVACIONES DE DESPLIEGUE
  // ===================================================

  const celdaObservacionDespliegue = crearCelda(
    filaHTML,
    null,
    "",
    cantidadFilas,
  );

  const observacionDespliegue = crearObservacionMatricial({
    ...contexto,

    campo: "observacion_despliegue",

    valor: lms?.observacion_despliegue ?? null,

    placeholder: "Observaciones de despliegue",
  });

  celdaObservacionDespliegue.replaceChildren(observacionDespliegue);

  // ===================================================
  // 9.2. PROGRAMA CURRICULAR
  // ===================================================

  const celdaPrograma = crearCelda(filaHTML, null, "", cantidadFilas);

  const selectorPrograma = crearSelectorMatricial({
    ...contexto,

    campo: "programa_curricular",

    valor: lms?.programa_curricular ?? null,

    opciones: convertirCatalogoLMSMatricial(catalogos.programas_curriculares),

    permitir_vacio: true,

    etiqueta_vacio: "Sin registrar",
  });

  celdaPrograma.replaceChildren(selectorPrograma);

  // ===================================================
  // 9.3. PLANIFICACION BASE
  // ===================================================

  const celdaPlanificacion = crearCelda(filaHTML, null, "", cantidadFilas);

  const selectorPlanificacion = crearSelectorMatricial({
    ...contexto,

    campo: "planificacion_base",

    valor: lms?.planificacion_base ?? null,

    opciones: convertirCatalogoLMSMatricial(catalogos.planificaciones_base),

    permitir_vacio: true,

    etiqueta_vacio: "Sin registrar",
  });

  celdaPlanificacion.replaceChildren(selectorPlanificacion);

  // ===================================================
  // 9.4. CICLO LMS
  // ===================================================

  const celdaCiclo = crearCelda(
    filaHTML,
    null,
    "matriz-celda-centro",
    cantidadFilas,
  );

  const selectorCiclo = crearSelectorMatricial({
    ...contexto,

    campo: "ciclo_lms",

    valor: lms?.ciclo_lms ?? null,

    opciones: convertirCatalogoLMSMatricial(catalogos.ciclos_lms),

    permitir_vacio: true,

    etiqueta_vacio: "—",
  });

  celdaCiclo.replaceChildren(selectorCiclo);

  // ===================================================
  // 9.5. OBSERVACIONES LMS
  // ===================================================

  const celdaObservacionLMS = crearCelda(
    filaHTML,
    null,
    "matriz-fin-grupo",
    cantidadFilas,
  );

  const observacionLMS = crearObservacionMatricial({
    ...contexto,

    campo: "observacion_lms",

    valor: lms?.observacion_lms ?? null,

    placeholder: "Observaciones LMS",
  });

  celdaObservacionLMS.replaceChildren(observacionLMS);
}

// =====================================================
// 9.6. APLICAR CONFIGURACION INDIVIDUAL DE COLUMNAS
// =====================================================

function aplicarConfiguracionColumnasMatriciales(
  raiz: HTMLElement,

  tabla: HTMLTableElement,

  definiciones: DefinicionColumnaMatricial[],

  configuracion: ConfiguracionVisualMatricial,
): void {
  const visibles = definiciones.map((columna) =>
    esColumnaVisibleMatricial(columna, configuracion),
  );

  const anchos = definiciones.map((columna) =>
    obtenerAnchoColumnaMatricial(columna, configuracion),
  );

  // ===================================================
  // 1. IDENTIFICAR POSICIONES LOGICAS DE LAS CELDAS
  // ===================================================

  const posiciones: {
    celda: HTMLTableCellElement;
    inicio: number;
    cantidad: number;
  }[] = [];

  const secciones = [tabla.tHead, ...Array.from(tabla.tBodies)];

  for (const seccion of secciones) {
    if (!seccion) {
      continue;
    }

    const ocupadas: boolean[][] = [];

    Array.from(seccion.rows).forEach((fila, indiceFila) => {
      ocupadas[indiceFila] ??= [];

      let indiceColumna = 0;

      for (const celda of Array.from(fila.cells)) {
        while (ocupadas[indiceFila][indiceColumna]) {
          indiceColumna++;
        }

        const cantidad = celda.colSpan;

        posiciones.push({
          celda,

          inicio: indiceColumna,

          cantidad,
        });

        for (
          let filaOcupada = indiceFila;
          filaOcupada < indiceFila + celda.rowSpan;
          filaOcupada++
        ) {
          ocupadas[filaOcupada] ??= [];

          for (
            let columna = indiceColumna;
            columna < indiceColumna + cantidad;
            columna++
          ) {
            ocupadas[filaOcupada][columna] = true;
          }
        }

        indiceColumna += cantidad;
      }
    });
  }

  // ===================================================
  // 2. APLICAR VISIBILIDAD DE CELDAS
  // ===================================================

  for (const posicion of posiciones) {
    const cantidadVisible = visibles
      .slice(posicion.inicio, posicion.inicio + posicion.cantidad)
      .filter(Boolean).length;

    posicion.celda.hidden = cantidadVisible === 0;

    if (cantidadVisible > 0) {
      posicion.celda.colSpan = cantidadVisible;
    }
  }

  // ===================================================
  // 3. RECONSTRUIR COLUMNAS VISIBLES
  // ===================================================

  const colgroup = tabla.querySelector("#matriz-columnas");

  colgroup?.replaceChildren();

  let anchoTotal = 0;

  definiciones.forEach((definicion, indice) => {
    if (!visibles[indice]) {
      return;
    }

    const columna = document.createElement("col");

    columna.dataset.columnaId = definicion.id;

    columna.style.width = `${anchos[indice]}px`;

    colgroup?.append(columna);

    anchoTotal += anchos[indice];
  });

  tabla.style.width = `${anchoTotal}px`;

  tabla.style.minWidth = `${anchoTotal}px`;

  // ===================================================
  // 4. ACTUALIZAR COLUMNAS FIJAS
  // ===================================================

  const indiceEMP = definiciones.findIndex(
    (columna) => columna.id === "general:emp",
  );

  const indiceCurso = definiciones.findIndex(
    (columna) => columna.id === "general:curso",
  );

  const anchoEMP =
    indiceEMP >= 0 && visibles[indiceEMP] ? anchos[indiceEMP] : 0;

  const anchoCurso = indiceCurso >= 0 ? anchos[indiceCurso] : 240;

  raiz.style.setProperty("--matriz-ancho-emp", `${anchoEMP}px`);

  raiz.style.setProperty("--matriz-offset-curso", `${anchoEMP}px`);

  raiz.style.setProperty("--matriz-ancho-curso", `${anchoCurso}px`);

  // ===================================================
  // 5. IDENTIFICAR ENCABEZADOS INDIVIDUALES
  // ===================================================

  const encabezados = tabla.tHead?.rows[1];

  if (encabezados) {
    Array.from(encabezados.cells).forEach((encabezado, indice) => {
      const definicion = definiciones[indice];

      if (!definicion || !visibles[indice]) {
        return;
      }

      encabezado.dataset.columnaId = definicion.id;

      encabezado.dataset.ocultable = String(definicion.ocultable);

      encabezado.title =
        "Arrastre el borde para ajustar el ancho. " +
        "Clic derecho para opciones.";

      const redimensionador = document.createElement("span");

      redimensionador.className = "matriz-redimensionador";

      redimensionador.dataset.columnaId = definicion.id;

      redimensionador.title =
        "Arrastrar para cambiar el ancho. " + "Doble clic para restablecer.";

      encabezado.append(redimensionador);
    });
  }

  // ===================================================
  // 6. ACTUALIZAR CONTADOR
  // ===================================================

  const contador = raiz.querySelector<HTMLElement>("#matriz-total-columnas");

  if (contador) {
    contador.textContent = `${visibles.filter(Boolean).length} columnas`;
  }
}

// =====================================================
// 9.7. RENDERIZAR AVANCE COMPACTO
// =====================================================

function renderizarAvanceCompacto(
  filaHTML: HTMLTableRowElement,

  bloques: BloqueSesionMatricial[],
): void {
  const celda = crearCelda(
    filaHTML,

    null,

    "matriz-celda-centro matriz-fin-grupo",
  );

  // Sesion inexistente.

  if (bloques.length === 0) {
    celda.classList.add("matriz-no-aplica");

    return;
  }

  celda.replaceChildren();

  const contenedor = document.createElement("div");

  contenedor.className = "matriz-avances-compactos";

  // Conservar todos los bloques de sesion.

  for (const bloque of bloques) {
    const tarjeta = document.createElement("div");

    tarjeta.className = "matriz-avance-compacto";

    const titulo = document.createElement("span");

    titulo.className = "matriz-avance-titulo";

    const detalle = document.createElement("span");

    detalle.className = "matriz-avance-detalle";

    const avance = bloque.sesion.avance;

    // ===============================================
    // 1. SESION DE EVALUACION
    // ===============================================

    if (bloque.sesion.tipo_sesion === "evaluacion") {
      tarjeta.dataset.avance = "evaluacion";

      titulo.textContent = "Evaluación";

      detalle.textContent = `U${bloque.unidad.numero}`;

      // ===============================================
      // 2. SESION SIN RECURSOS ACTIVOS
      // ===============================================
    } else if (
      bloque.recursos.filter((recurso) => recurso.activo).length === 0
    ) {
      tarjeta.dataset.avance = "sin-recursos";

      titulo.textContent = "Sin recursos";

      detalle.textContent = `U${bloque.unidad.numero}`;

      // ===============================================
      // 3. AVANCE NO DISPONIBLE
      // ===============================================
    } else if (!avance || avance.recursos_activos <= 0) {
      tarjeta.dataset.avance = "sin-avance";

      titulo.textContent = "Sin avance";

      detalle.textContent = `U${bloque.unidad.numero}`;

      // ===============================================
      // 4. AVANCE REAL DE IMPLEMENTACION
      // ===============================================
    } else {
      const porcentaje = calcularAvanceSesionMatricial(bloque);

      const implementados = avance.recursos_implementados;

      const activos = avance.recursos_activos;

      tarjeta.dataset.avance =
        implementados === activos
          ? "completo"
          : implementados === 0
            ? "pendiente"
            : "parcial";

      titulo.textContent =
        porcentaje === null ? "Sin avance" : `${porcentaje} %`;

      detalle.textContent = `${implementados} de ${activos} recursos`;

      tarjeta.title =
        `Unidad ${bloque.unidad.numero}\n` +
        `Sesión ${bloque.sesion.numero}\n` +
        `Recursos activos: ${activos}\n` +
        `Recursos aprobados: ${avance.recursos_aprobados}\n` +
        `Recursos implementados: ${implementados}`;
    }

    // Identificar registros inactivos.

    if (!bloque.unidad.activo || !bloque.sesion.activo) {
      tarjeta.classList.add("matriz-avance-inactivo");

      detalle.textContent += " · Inactivo";
    }

    tarjeta.append(titulo, detalle);

    contenedor.append(tarjeta);
  }

  celda.append(contenedor);
}

// =====================================================
// 10. RENDERIZAR MATRIZ COMPLETA
// =====================================================

export function renderizarMatrizMonitoreo(
  raiz: HTMLElement,
  estructura: EstructuraVisualMatricial,
  configuracion: ConfiguracionVisualMatricial,
  catalogos: CatalogosRenderizadoMatricial,
): void {
  const tabla = raiz.querySelector<HTMLTableElement>(
    "#tabla-monitoreo-matricial",
  );

  const columnas = raiz.querySelector<HTMLElement>("#matriz-columnas");

  const encabezados = raiz.querySelector<HTMLTableSectionElement>(
    "#matriz-encabezados",
  );

  const cuerpo = raiz.querySelector<HTMLTableSectionElement>("#matriz-cuerpo");

  const estadoVacio = raiz.querySelector<HTMLElement>("#matriz-estado-vacio");

  const totalVisible = raiz.querySelector<HTMLElement>("#matriz-total-visible");

  const totalColumnas = raiz.querySelector<HTMLElement>(
    "#matriz-total-columnas",
  );

  if (!tabla || !columnas || !encabezados || !cuerpo || !estadoVacio) {
    return;
  }

  // ===============================================
  // 10.1. LIMPIAR RENDERIZADO ANTERIOR
  // ===============================================

  columnas.replaceChildren();

  encabezados.replaceChildren();

  cuerpo.replaceChildren();

  raiz.dataset.general = String(configuracion.mostrar_datos_generales);

  const sesionesVisibles = obtenerSesionesVisiblesMatricial(
    estructura,
    configuracion,
  );

  const esCompacto = configuracion.modo === "compacto";

  const ancho = normalizarAnchoColumnaMatricial(configuracion.ancho_columnas);

  const generales = configuracion.mostrar_datos_generales
    ? COLUMNAS_GENERALES
    : ["Curso"];

  const definicionesColumnas: DefinicionColumnaMatricial[] = [
    ...COLUMNAS_GENERALES_MATRICIALES.filter(
      (columna) =>
        configuracion.mostrar_datos_generales || columna.id === "general:curso",
    )

      .map((columna) => ({
        ...columna,

        ancho_predeterminado:
          columna.id === "general:curso" ||
          columna.id === "general:emp" ||
          columna.id === "general:recursos"
            ? columna.ancho_predeterminado
            : ancho,
      })),

    ...sesionesVisibles.flatMap((sesion) =>
      obtenerColumnasSesionMatricial(
        sesion.numero,

        esCompacto,

        ancho,
      ),
    ),

    ...(configuracion.mostrar_lms
      ? COLUMNAS_LMS_MATRICIALES.map((columna) => ({
          ...columna,

          ancho_predeterminado:
            columna.id === "lms:ciclo_lms" ? 90 : Math.max(ancho, 220),
        }))
      : []),
  ];

  const cantidadColumnas = definicionesColumnas.length;

  if (totalVisible) {
    totalVisible.textContent = `${estructura.filas.length} cursos visibles`;
  }

  if (totalColumnas) {
    totalColumnas.textContent = `${cantidadColumnas} columnas`;
  }

  tabla.hidden = estructura.filas.length === 0;

  estadoVacio.hidden = estructura.filas.length > 0;

  if (tabla.hidden) {
    return;
  }

  // ===============================================
  // 10.2. GENERAR ANCHOS DE COLUMNAS
  // ===============================================

  let anchoTotal = 0;

  function agregarColumna(anchoColumna: number): void {
    const columna = document.createElement("col");

    columna.style.width = `${anchoColumna}px`;

    columnas?.append(columna);

    anchoTotal += anchoColumna;
  }

  for (const nombre of generales) {
    agregarColumna(nombre === "Curso" ? 240 : nombre === "EMP" ? 100 : nombre === "Enlace de recursos" ? 220 : ancho);
  }

  const cantidadColumnasSesiones =
    sesionesVisibles.length * (esCompacto ? 1 : COLUMNAS_SESION.length);

  for (let indice = 0; indice < cantidadColumnasSesiones; indice++) {
    agregarColumna(ancho);
  }

  if (configuracion.mostrar_lms) {
    for (const nombre of COLUMNAS_LMS) {
      agregarColumna(nombre === "Ciclo LMS" ? 90 : Math.max(ancho, 220));
    }
  }

  tabla.style.width = `${anchoTotal}px`;

  tabla.style.minWidth = `${anchoTotal}px`;

  // ===============================================
  // 10.3. GENERAR ENCABEZADOS
  // ===============================================

  const grupos = encabezados.insertRow();

  const campos = encabezados.insertRow();

  crearEncabezado(
    grupos,
    "DATOS GENERALES",
    "matriz-grupo-general",
    generales.length,
  );

  for (const nombre of generales) {
    crearEncabezado(
      campos,
      nombre,
      nombre === "EMP"
        ? "matriz-columna-emp"
        : nombre === "Curso"
          ? "matriz-columna-curso"
          : "",
    );
  }

  for (const sesion of sesionesVisibles) {
    crearEncabezado(
      grupos,
      sesion.etiqueta.toUpperCase(),
      "matriz-grupo-sesion matriz-fin-grupo",
      esCompacto ? 1 : COLUMNAS_SESION.length,
    );

    const nombres = esCompacto ? ["Avance"] : COLUMNAS_SESION;

    for (const nombre of nombres) {
      crearEncabezado(
        campos,
        nombre,
        nombre === nombres[nombres.length - 1] ? "matriz-fin-grupo" : "",
      );
    }
  }

  if (configuracion.mostrar_lms) {
    crearEncabezado(
      grupos,
      "DESPLIEGUE Y LMS",
      "matriz-grupo-lms",
      COLUMNAS_LMS.length,
    );

    for (const nombre of COLUMNAS_LMS) {
      crearEncabezado(campos, nombre);
    }
  }

  // ===============================================
  // 10.4. GENERAR FILAS DE CURSOS
  // ===============================================

  for (const fila of estructura.filas) {
    const sesionesCurso = sesionesVisibles.map((sesion) =>
      obtenerBloquesSesionMatricial(
        fila,
        sesion.numero,
        configuracion.unidades_visibles,
      ),
    );

    const cantidadFilas = esCompacto
      ? 1
      : Math.max(1, ...sesionesCurso.map(cantidadFilasSesion));

    const filasHTML: HTMLTableRowElement[] = [];

    for (let indice = 0; indice < cantidadFilas; indice++) {
      const filaHTML = cuerpo.insertRow();

      filaHTML.dataset.cursoSemestreId = fila.curso.id;

      if (indice === 0) {
        filaHTML.classList.add("matriz-inicio-curso");
      }

      filasHTML.push(filaHTML);
    }

    renderizarDatosGenerales(
      filasHTML[0],
      fila,
      catalogos,
      configuracion,
      cantidadFilas,
    );

    // =============================================
    // 10.5. GENERAR SESIONES
    // =============================================

    for (const bloques of sesionesCurso) {
      if (esCompacto) {
        renderizarAvanceCompacto(
          filasHTML[0],

          bloques,
        );
      } else {
        renderizarSesion(
          filasHTML,

          bloques,

          catalogos,

          fila.curso.id,
        );
      }
    }

    // =============================================
    // 10.6. GENERAR INFORMACION LMS
    // =============================================

    if (configuracion.mostrar_lms) {
      renderizarLMS(filasHTML[0], fila, cantidadFilas, catalogos);
    }
  }

  // ===================================================
  // 10.7. APLICAR CONFIGURACION INDIVIDUAL
  // ===================================================

  aplicarConfiguracionColumnasMatriciales(
    raiz,

    tabla,

    definicionesColumnas,

    configuracion,
  );
}
