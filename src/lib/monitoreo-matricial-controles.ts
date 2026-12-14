// =====================================================
// SIMRA - MONITOREO MATRICIAL
// CONTROLES EDITABLES TIPO EXCEL
// =====================================================

// =====================================================
// 1. TIPOS DE CONTROLES
// =====================================================

export type EntidadEditableMatricial =
  "curso" | "recurso" | "despliegue" | "lms";

export interface OpcionEditableMatricial {
  valor: string;
  etiqueta: string;
  activo: boolean;
  color?: string;
}

export interface ContextoEditableMatricial {
  entidad: EntidadEditableMatricial;
  campo: string;
  registro_id: string | null;
  curso_semestre_id: string;
  sesion_id?: string;
  updated_at: string | null;
  valor: string | null;
  bloqueado?: boolean;
  motivo_bloqueo?: string;
}

export interface ConfiguracionSelectorMatricial extends ContextoEditableMatricial {
  opciones: readonly OpcionEditableMatricial[];

  permitir_vacio?: boolean;

  etiqueta_vacio?: string;
}

export interface ConfiguracionObservacionMatricial extends ContextoEditableMatricial {
  placeholder?: string;

  maxlength?: number;
}

// =====================================================
// 2. ASIGNAR CONTEXTO DEL CONTROL
// =====================================================

function asignarContextoEditable(
  control: HTMLSelectElement | HTMLTextAreaElement,
  contexto: ContextoEditableMatricial,
): void {
  control.dataset.matrizEditable = "true";

  control.dataset.entidad = contexto.entidad;

  control.dataset.campo = contexto.campo;

  control.dataset.registroId = contexto.registro_id ?? "";

  control.dataset.cursoSemestreId = contexto.curso_semestre_id;

  control.dataset.sesionId = contexto.sesion_id ?? "";

  control.dataset.updatedAt = contexto.updated_at ?? "";

  control.dataset.valorOriginal = contexto.valor ?? "";

  control.dataset.bloqueado = String(Boolean(contexto.bloqueado));

  control.disabled = Boolean(contexto.bloqueado);

  control.setAttribute("aria-label", contexto.campo.replaceAll("_", " "));

  if (contexto.motivo_bloqueo) {
    control.title = contexto.motivo_bloqueo;
  }
}

// =====================================================
// 3. CREAR SELECTOR MATRICIAL
// =====================================================

export function crearSelectorMatricial(
  configuracion: ConfiguracionSelectorMatricial,
): HTMLSelectElement {
  const selector = document.createElement("select");

  selector.className = "matriz-select";

  asignarContextoEditable(selector, configuracion);

  const valorActual = configuracion.valor ?? "";

  // ===============================================
  // 3.1. OPCION VACIA
  // ===============================================

  const opcionVacia = new Option(
    configuracion.etiqueta_vacio ?? "Sin asignar",
    "",
  );

  opcionVacia.disabled = configuracion.permitir_vacio === false;

  selector.add(opcionVacia);

  // ===============================================
  // 3.2. OPCIONES OFICIALES
  // ===============================================

  for (const registro of configuracion.opciones) {
    // Mostrar opciones activas y conservar
    // la referencia inactiva actualmente asignada.

    if (!registro.activo && registro.valor !== valorActual) {
      continue;
    }

    const opcion = new Option(
      registro.activo ? registro.etiqueta : `${registro.etiqueta} (Inactivo)`,

      registro.valor,
    );

    opcion.disabled = !registro.activo;

    opcion.dataset.activo = String(registro.activo);

    if (registro.color) {
      opcion.dataset.color = registro.color;
    }

    selector.add(opcion);
  }

  // ===============================================
  // 3.3. CONSERVAR REFERENCIAS HISTORICAS
  // ===============================================

  const existeValorActual = Array.from(selector.options).some(
    (opcion) => opcion.value === valorActual,
  );

  if (valorActual !== "" && !existeValorActual) {
    const historico = new Option(
      `${valorActual} (Valor histórico)`,

      valorActual,
    );

    historico.disabled = true;

    historico.dataset.activo = "false";

    historico.dataset.historico = "true";

    selector.add(historico);
  }

  selector.value = valorActual;

  return selector;
}

// =====================================================
// 4. CREAR OBSERVACION MATRICIAL
// =====================================================

export function crearObservacionMatricial(
  configuracion: ConfiguracionObservacionMatricial,
): HTMLTextAreaElement {
  const observacion = document.createElement("textarea");

  observacion.className = "matriz-textarea";

  observacion.rows = 2;

  observacion.value = configuracion.valor ?? "";

  observacion.placeholder =
    configuracion.placeholder ?? "Ingrese una observación";

  if (configuracion.maxlength !== undefined) {
    observacion.maxLength = configuracion.maxlength;
  }

  asignarContextoEditable(observacion, configuracion);

  return observacion;
}

// =====================================================
// 5. CONVERTIR CATALOGOS GENERALES
// =====================================================

export function convertirCatalogoMatricial(
  registros: readonly {
    id: string;
    nombre: string;
    activo: boolean;
    color?: string;
  }[],
): OpcionEditableMatricial[] {
  return registros.map((registro) => ({
    valor: registro.id,

    etiqueta: registro.nombre,

    activo: registro.activo,

    color: registro.color,
  }));
}

// =====================================================
// 6. CONVERTIR CATALOGO DE EMPRESAS
// =====================================================

export function convertirEmpresasMatriciales(
  registros: readonly {
    id: string;
    codigo: string;
    nombre: string;
    activo: boolean;
  }[],
): OpcionEditableMatricial[] {
  return registros.map((registro) => ({
    valor: registro.id,

    etiqueta: registro.codigo,

    activo: registro.activo,
  }));
}

// =====================================================
// 7. CONVERTIR CATALOGOS DE PERSONAL
// =====================================================

export function convertirPersonalMatricial(
  registros: readonly {
    id: string;
    nombres: string;
    apellidos: string;
    activo: boolean;
  }[],
): OpcionEditableMatricial[] {
  return registros.map((registro) => ({
    valor: registro.id,

    etiqueta: `${registro.apellidos} ${registro.nombres}`.trim(),

    activo: registro.activo,
  }));
}

// =====================================================
// 8. CONVERTIR CATALOGOS LMS
// =====================================================

export function convertirCatalogoLMSMatricial(
  registros: readonly {
    nombre: string;
    activo: boolean;
  }[],
): OpcionEditableMatricial[] {
  return registros.map((registro) => ({
    valor: registro.nombre,

    etiqueta: registro.nombre,

    activo: registro.activo,
  }));
}

// =====================================================
// 9. RECUPERAR VALOR DEL CONTROL
// =====================================================

export function obtenerValorEditableMatricial(
  control: HTMLSelectElement | HTMLTextAreaElement,
): string | null {
  const valor =
    control instanceof HTMLSelectElement ? control.value : control.value.trim();

  return valor === "" ? null : valor;
}

// =====================================================
// 10. DETECTAR MODIFICACIONES
// =====================================================

export function tieneCambiosMatriciales(
  control: HTMLSelectElement | HTMLTextAreaElement,
): boolean {
  const original = control.dataset.valorOriginal ?? "";

  return control.value !== original;
}

// =====================================================
// 11. RESTAURAR VALOR ORIGINAL
// =====================================================

export function restaurarControlMatricial(
  control: HTMLSelectElement | HTMLTextAreaElement,
): void {
  control.value = control.dataset.valorOriginal ?? "";
}

// =====================================================
// 12. CONTRATO DE CAMBIOS MATRICIALES
// =====================================================

export type ControlEditableMatricial = HTMLSelectElement | HTMLTextAreaElement;

export interface CambioCeldaMatricial {
  entidad: EntidadEditableMatricial;

  campo: string;

  registro_id: string | null;

  curso_semestre_id: string;

  sesion_id: string | null;

  updated_at: string | null;

  valor_anterior: string | null;

  valor_nuevo: string | null;
}

// =====================================================
// 13. RECUPERAR CONTROL EDITABLE
// =====================================================

export function obtenerControlEditableMatricial(
  elemento: EventTarget | null,
): ControlEditableMatricial | null {
  if (
    !(elemento instanceof HTMLSelectElement) &&
    !(elemento instanceof HTMLTextAreaElement)
  ) {
    return null;
  }

  if (elemento.dataset.matrizEditable !== "true") {
    return null;
  }

  return elemento;
}

// =====================================================
// 14. CONSTRUIR CAMBIO MATRICIAL
// =====================================================

export function obtenerCambioCeldaMatricial(
  control: ControlEditableMatricial,
): CambioCeldaMatricial | null {
  if (control.disabled || control.dataset.bloqueado === "true") {
    return null;
  }

  const entidad = control.dataset.entidad;

  if (
    entidad !== "curso" &&
    entidad !== "recurso" &&
    entidad !== "despliegue" &&
    entidad !== "lms"
  ) {
    return null;
  }

  const campo = control.dataset.campo;

  const cursoSemestreId = control.dataset.cursoSemestreId;

  if (!campo || !cursoSemestreId) {
    return null;
  }

  const valorAnterior = control.dataset.valorOriginal || null;

  const valorNuevo = obtenerValorEditableMatricial(control);

  // Evitar operaciones sin cambios.

  if (!tieneCambiosMatriciales(control) || valorAnterior === valorNuevo) {
    return null;
  }

  return {
    entidad,

    campo,

    registro_id: control.dataset.registroId || null,

    curso_semestre_id: cursoSemestreId,

    sesion_id: control.dataset.sesionId || null,

    updated_at: control.dataset.updatedAt || null,

    valor_anterior: valorAnterior,

    valor_nuevo: valorNuevo,
  };
}

// =====================================================
// 15. VALIDAR OPCION SELECCIONADA
// =====================================================

export function validarSeleccionMatricial(
  control: ControlEditableMatricial,
): boolean {
  if (!(control instanceof HTMLSelectElement)) {
    return true;
  }

  const opcion = control.selectedOptions[0];

  if (!opcion || opcion.disabled) {
    return false;
  }

  if (control.value === "") {
    return true;
  }

  return opcion.dataset.activo === "true";
}
