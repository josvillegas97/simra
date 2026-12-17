// =====================================================
// SIMRA - MONITOREO ACADEMICO
// TRANSICIONES DE ESTADOS DE RECURSOS CON TI ASIGNADO
// =====================================================

interface EstadoRecursoTransicion {
  id: string;
  codigo?: string | null;
}

interface RecursoSesionTransicion {
  id: string;
  activo: boolean;
  estado_recurso_id: string;
}

export interface ContextoTransicionRecursoTI {
  tieneTI: boolean;
  recursoId: string;
  estadoActualId: string;
  estadoDestinoId: string;
  recursos: readonly RecursoSesionTransicion[];
  estados: readonly EstadoRecursoTransicion[];
}

// =====================================================
// 1. ESTADOS COMPATIBLES CON TI ASIGNADO
// =====================================================

const ESTADOS_COMPATIBLES_TI = new Set<string>([
  "aprobado",
  "implementado",
  "observado",
  "sin_materiales",
]);

const DESTINOS_DESDE_APROBADO = new Set<string>([
  "observado",
  "sin_materiales",
  "implementado",
]);

// =====================================================
// 2. VALIDAR TRANSICION
// =====================================================

export function esTransicionRecursoPermitidaConTI(
  contexto: ContextoTransicionRecursoTI,
): boolean {
  if (contexto.estadoActualId === contexto.estadoDestinoId) {
    return true;
  }

  // Sin TI se mantienen las reglas anteriores.

  if (!contexto.tieneTI) {
    return true;
  }

  const estadosPorId = new Map(
    contexto.estados.map((estado) => [estado.id, estado.codigo]),
  );

  const estadoActual = estadosPorId.get(contexto.estadoActualId);

  const estadoDestino = estadosPorId.get(contexto.estadoDestinoId);

  if (!estadoActual || !estadoDestino) {
    return false;
  }

  // Los recursos implementados permanecen protegidos.

  if (estadoActual === "implementado") {
    return false;
  }

  // Restringir los cambios de recursos aprobados.

  if (
    estadoActual === "aprobado" &&
    !DESTINOS_DESDE_APROBADO.has(estadoDestino)
  ) {
    return false;
  }

  // Implementar requiere aprobacion previa.

  if (estadoDestino === "implementado" && estadoActual !== "aprobado") {
    return false;
  }

  // Estados que permiten conservar el TI asignado.

  if (ESTADOS_COMPATIBLES_TI.has(estadoDestino)) {
    return true;
  }

  // Conservar las operaciones validas de otros recursos
  // pertenecientes a la misma sesion.

  return contexto.recursos.some((recurso) => {
    if (recurso.id === contexto.recursoId || !recurso.activo) {
      return false;
    }

    const codigo = estadosPorId.get(recurso.estado_recurso_id);

    return Boolean(codigo && ESTADOS_COMPATIBLES_TI.has(codigo));
  });
}
