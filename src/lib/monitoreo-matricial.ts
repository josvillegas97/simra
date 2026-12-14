// =====================================================
// SIMRA - MONITOREO MATRICIAL
// ETAPA 31.4.11
// DISTRIBUCION VISUAL DE SESIONES Y RECURSOS
// =====================================================

import type {
  ResultadoConsultaMatricial,
  ConfiguracionVisualMatricial,
  BloqueSesionMatricial,
  FilaVisualMatricial,
  EstructuraVisualMatricial,
  ColumnaSesionMatricial,
  ColumnaUnidadMatricial,
} from "../types/monitoreo-matricial.ts";

// =====================================================
// 1. CONFIGURACION PREDETERMINADA
// =====================================================

export const CANTIDAD_SESIONES_INICIALES = 4;

export const ANCHO_MINIMO_COLUMNA = 80;

export const ANCHO_MAXIMO_COLUMNA = 320;

export const ANCHO_PREDETERMINADO_COLUMNA = 120;

// =====================================================
// 2. ORDENAR NUMEROS
// =====================================================

function ordenarNumeros(numeros: Iterable<number>): number[] {
  return Array.from(new Set(numeros)).sort((a, b) => a - b);
}

// =====================================================
// 3. FORMATEAR ETIQUETAS
// =====================================================

export function formatearNumeroSesion(numero: number): string {
  return String(numero).padStart(2, "0");
}

// =====================================================
// 4. CONSTRUIR ESTRUCTURA VISUAL
// =====================================================

export function construirEstructuraVisualMatricial(
  resultado: ResultadoConsultaMatricial,

  mostrarInactivos = false,
): EstructuraVisualMatricial {
  const filasPorCurso = new Map(
    resultado.filas.map((fila) => [fila.curso_semestre_id, fila] as const),
  );

  const numerosUnidades = new Set<number>();

  const numerosSesiones = new Set<number>();

  // ===================================================
  // 4.1. CONSTRUIR FILAS
  // ===================================================

  const filas: FilaVisualMatricial[] = resultado.cursos.map((curso) => {
    const registro = filasPorCurso.get(curso.id);

    const monitoreo = registro?.monitoreo ?? null;

    const lms = registro?.lms ?? null;

    const sesiones = new Map<number, BloqueSesionMatricial[]>();

    // ===============================================
    // 4.2. RECORRER UNIDADES REALES
    // ===============================================

    for (const unidad of monitoreo?.unidades ?? []) {
      if (!mostrarInactivos && !unidad.activo) {
        continue;
      }

      numerosUnidades.add(unidad.numero);

      // =============================================
      // 4.3. RECORRER SESIONES REALES
      // =============================================

      for (const sesion of unidad.sesiones) {
        if (!mostrarInactivos && !sesion.activo) {
          continue;
        }

        numerosSesiones.add(sesion.numero);

        // ===========================================
        // 4.4. RECUPERAR RECURSOS
        // ===========================================

        const recursos = sesion.recursos
          .filter((recurso) => mostrarInactivos || recurso.activo)
          .sort(
            (a, b) =>
              a.created_at.localeCompare(b.created_at) ||
              a.id.localeCompare(b.id),
          );

        const bloque: BloqueSesionMatricial = {
          unidad,

          sesion,

          recursos,
        };

        const existentes = sesiones.get(sesion.numero);

        if (existentes) {
          existentes.push(bloque);
        } else {
          sesiones.set(sesion.numero, [bloque]);
        }
      }
    }

    return {
      curso,

      monitoreo,

      lms,

      sesiones,
    };
  });

  // ===================================================
  // 4.5. GENERAR COLUMNAS DE UNIDADES
  // ===================================================

  const unidades: ColumnaUnidadMatricial[] = ordenarNumeros(
    numerosUnidades,
  ).map((numero) => ({
    numero,

    etiqueta: `Unidad ${numero}`,
  }));

  // ===================================================
  // 4.6. GENERAR COLUMNAS DE SESIONES
  // ===================================================

  const sesiones: ColumnaSesionMatricial[] = ordenarNumeros(
    numerosSesiones,
  ).map((numero) => ({
    numero,

    etiqueta: `Sesión ${formatearNumeroSesion(numero)}`,
  }));

  return {
    filas,

    unidades,

    sesiones,
  };
}

// =====================================================
// 5. CREAR CONFIGURACION VISUAL INICIAL
// =====================================================

export function crearConfiguracionVisualMatricial(
  estructura: EstructuraVisualMatricial,
): ConfiguracionVisualMatricial {
  return {
    unidades_visibles: [],

    sesiones_visibles: estructura.sesiones
      .slice(0, CANTIDAD_SESIONES_INICIALES)
      .map((sesion) => sesion.numero),

    mostrar_datos_generales: true,

    mostrar_lms: false,

    mostrar_inactivos: false,

    modo: "detallado",

    ancho_columnas: ANCHO_PREDETERMINADO_COLUMNA,
    anchos_individuales: {},

    columnas_ocultas: [],
  };
}

// =====================================================
// 6. OBTENER BLOQUES DE UNA SESION
// =====================================================

export function obtenerBloquesSesionMatricial(
  fila: FilaVisualMatricial,

  numeroSesion: number,

  unidadesVisibles: readonly number[] = [],
): BloqueSesionMatricial[] {
  const bloques = fila.sesiones.get(numeroSesion) ?? [];

  if (unidadesVisibles.length === 0) {
    return bloques;
  }

  const unidades = new Set(unidadesVisibles);

  return bloques.filter((bloque) => unidades.has(bloque.unidad.numero));
}

// =====================================================
// 7. OBTENER SESIONES DISPONIBLES
// SEGUN LAS UNIDADES SELECCIONADAS
// =====================================================

export function obtenerSesionesDisponiblesMatricial(
  estructura: EstructuraVisualMatricial,

  unidadesVisibles: readonly number[] = [],
): ColumnaSesionMatricial[] {
  if (unidadesVisibles.length === 0) {
    return estructura.sesiones;
  }

  return estructura.sesiones.filter((columna) =>
    estructura.filas.some(
      (fila) =>
        obtenerBloquesSesionMatricial(fila, columna.numero, unidadesVisibles)
          .length > 0,
    ),
  );
}

// =====================================================
// 8. OBTENER COLUMNAS VISIBLES
// =====================================================

export function obtenerSesionesVisiblesMatricial(
  estructura: EstructuraVisualMatricial,

  configuracion: ConfiguracionVisualMatricial,
): ColumnaSesionMatricial[] {
  const disponibles = obtenerSesionesDisponiblesMatricial(
    estructura,

    configuracion.unidades_visibles,
  );

  const seleccionadas = new Set(configuracion.sesiones_visibles);

  return disponibles.filter((sesion) => seleccionadas.has(sesion.numero));
}

// =====================================================
// 9. NORMALIZAR ANCHO DE COLUMNAS
// =====================================================

export function normalizarAnchoColumnaMatricial(ancho: number): number {
  if (!Number.isFinite(ancho)) {
    return ANCHO_PREDETERMINADO_COLUMNA;
  }

  return Math.min(
    ANCHO_MAXIMO_COLUMNA,

    Math.max(
      ANCHO_MINIMO_COLUMNA,

      Math.round(ancho),
    ),
  );
}

// =====================================================
// 10. CALCULAR AVANCE REAL DE UNA SESION
// =====================================================

export function calcularAvanceSesionMatricial(
  bloque: BloqueSesionMatricial,
): number | null {
  if (bloque.sesion.tipo_sesion === "evaluacion") {
    return null;
  }

  const avance = bloque.sesion.avance;

  if (!avance) {
    return null;
  }

  if (avance.recursos_activos === 0) {
    return 0;
  }

  return Math.min(
    100,

    Math.max(
      0,

      Math.round(
        (avance.recursos_implementados / avance.recursos_activos) * 100,
      ),
    ),
  );
}
