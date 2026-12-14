// =====================================================
// SIMRA - MONITOREO MATRICIAL
// PROTECCION DE BORRADORES DE OBSERVACIONES
// =====================================================

// =====================================================
// 1. CONTRATOS DE BORRADORES
// =====================================================

export type CampoObservacionMatricial =
  "observacion_despliegue" | "observacion_lms";

export interface IdentidadBorradorMatricial {
  curso_semestre_id: string;

  campo: CampoObservacionMatricial;
}

export interface BorradorObservacionMatricial extends IdentidadBorradorMatricial {
  registro_id: string | null;

  updated_at: string | null;

  valor_original: string | null;

  valor_borrador: string;

  fecha_edicion: number;
}

export interface DatosBorradorMatricial extends IdentidadBorradorMatricial {
  registro_id: string | null;

  updated_at: string | null;

  valor_original: string | null;

  valor_borrador: string;
}

export type EstadoBorradorMatricial = "pendiente" | "conflicto" | "coincidente";

export interface RegistroOficialObservacionMatricial {
  registro_id: string | null;

  updated_at: string | null;

  valor: string | null;
}

// =====================================================
// 2. VALIDAR CAMPO DE OBSERVACION
// =====================================================

export function esCampoObservacionMatricial(
  campo: string,
): campo is CampoObservacionMatricial {
  return campo === "observacion_despliegue" || campo === "observacion_lms";
}

// =====================================================
// 3. NORMALIZAR VALOR PARA COMPARACIONES
// =====================================================

function normalizarObservacionMatricial(valor: string | null): string | null {
  return valor?.trim() || null;
}

// =====================================================
// 4. GENERAR IDENTIFICADOR DEL BORRADOR
// =====================================================

function obtenerClaveBorradorMatricial(
  identidad: IdentidadBorradorMatricial,
): string {
  return identidad.curso_semestre_id + ":" + identidad.campo;
}

// =====================================================
// 5. CREAR ADMINISTRADOR DE BORRADORES
// =====================================================

export function crearAdministradorBorradoresMatriciales() {
  const borradores = new Map<string, BorradorObservacionMatricial>();

  // =================================================
  // 5.1. REGISTRAR O ACTUALIZAR BORRADOR
  // =================================================

  function registrar(
    datos: DatosBorradorMatricial,
  ): BorradorObservacionMatricial | null {
    const clave = obtenerClaveBorradorMatricial(datos);

    const anterior = borradores.get(clave);

    // Conservar la version y el valor originales
    // de la primera edicion pendiente.

    const valorOriginal = anterior
      ? anterior.valor_original
      : datos.valor_original;

    const valorNormalizado = normalizarObservacionMatricial(
      datos.valor_borrador,
    );

    // Si el usuario recupera el valor original,
    // ya no existe una modificacion pendiente.

    if (normalizarObservacionMatricial(valorOriginal) === valorNormalizado) {
      borradores.delete(clave);

      return null;
    }

    const borrador: BorradorObservacionMatricial = {
      curso_semestre_id: datos.curso_semestre_id,

      campo: datos.campo,

      registro_id: anterior ? anterior.registro_id : datos.registro_id,

      updated_at: anterior ? anterior.updated_at : datos.updated_at,

      valor_original: valorOriginal,

      valor_borrador: datos.valor_borrador,

      fecha_edicion: Date.now(),
    };

    borradores.set(clave, borrador);

    return {
      ...borrador,
    };
  }

  // =================================================
  // 5.2. RECUPERAR BORRADOR
  // =================================================

  function obtener(
    identidad: IdentidadBorradorMatricial,
  ): BorradorObservacionMatricial | null {
    const borrador = borradores.get(obtenerClaveBorradorMatricial(identidad));

    return borrador ? { ...borrador } : null;
  }

  // =================================================
  // 5.3. ELIMINAR BORRADOR
  // =================================================

  function eliminar(identidad: IdentidadBorradorMatricial): boolean {
    return borradores.delete(obtenerClaveBorradorMatricial(identidad));
  }

  // =================================================
  // 5.4. LISTAR BORRADORES
  // =================================================

  function listar(): BorradorObservacionMatricial[] {
    return Array.from(borradores.values(), (borrador) => ({
      ...borrador,
    }));
  }

  // =================================================
  // 5.5. CONTAR BORRADORES
  // =================================================

  function cantidad(): number {
    return borradores.size;
  }

  // =================================================
  // 5.6. VERIFICAR EDICIONES PENDIENTES
  // =================================================

  function tienePendientes(): boolean {
    return borradores.size > 0;
  }

  // =================================================
  // 5.7. LIMPIAR BORRADORES
  // =================================================

  function limpiar(): void {
    borradores.clear();
  }

  // =================================================
  // 5.8. EXPONER OPERACIONES
  // =================================================

  return {
    registrar,

    obtener,

    eliminar,

    listar,

    cantidad,

    tienePendientes,

    limpiar,
  };
}

// =====================================================
// 6. TIPO DEL ADMINISTRADOR
// =====================================================

export type AdministradorBorradoresMatriciales = ReturnType<
  typeof crearAdministradorBorradoresMatriciales
>;

// =====================================================
// 7. COMPARAR BORRADOR CON INFORMACION OFICIAL
// =====================================================

export function evaluarEstadoBorradorMatricial(
  borrador: BorradorObservacionMatricial,

  oficial: RegistroOficialObservacionMatricial,
): EstadoBorradorMatricial {
  const valorOficial = normalizarObservacionMatricial(oficial.valor);

  const valorBorrador = normalizarObservacionMatricial(borrador.valor_borrador);

  const valorOriginal = normalizarObservacionMatricial(borrador.valor_original);

  // ===============================================
  // 7.1. EL SERVIDOR YA CONTIENE EL VALOR ESCRITO
  // ===============================================

  if (valorOficial === valorBorrador) {
    return "coincidente";
  }

  // ===============================================
  // 7.2. CAMBIO DE IDENTIDAD O VERSION
  // ===============================================

  if (
    borrador.registro_id !== oficial.registro_id ||
    borrador.updated_at !== oficial.updated_at ||
    valorOriginal !== valorOficial
  ) {
    return "conflicto";
  }

  // ===============================================
  // 7.3. BORRADOR PENDIENTE SIN CONFLICTO
  // ===============================================

  return "pendiente";
}
