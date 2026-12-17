// =====================================================
// SIMRA - MONITOREO MATRICIAL
// PERSISTENCIA DE PREFERENCIAS VISUALES
// =====================================================

import type {
  ConfiguracionVisualMatricial,
  EstructuraVisualMatricial,
} from "../types/monitoreo-matricial.ts";

import {
  CANTIDAD_SESIONES_INICIALES,
  normalizarAnchoColumnaMatricial,
  obtenerSesionesDisponiblesMatricial,
} from "./monitoreo-matricial.ts";

import {
  COLUMNAS_GENERALES_MATRICIALES,
  COLUMNAS_LMS_MATRICIALES,
} from "./monitoreo-matricial-columnas.ts";

// =====================================================
// 1. CONFIGURACION DE ALMACENAMIENTO
// =====================================================

const CLAVE = "simra-test:monitoreo-matricial:visual:v1";

const VERSION = 1;

// =====================================================
// 2. COLUMNAS RECONOCIDAS
// =====================================================

const columnasFijas = new Map<string, boolean>(
  [...COLUMNAS_GENERALES_MATRICIALES, ...COLUMNAS_LMS_MATRICIALES].map(
    (columna) => [columna.id, columna.ocultable],
  ),
);

// =====================================================
// 3. VALIDAR OBJETO
// =====================================================

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

// =====================================================
// 4. VALIDAR IDENTIFICADOR DE COLUMNA
// =====================================================

function esColumnaValida(
  id: string,

  paraOcultar = false,
): boolean {
  if (columnasFijas.has(id)) {
    return !paraOcultar || columnasFijas.get(id) === true;
  }

  const sesion =
    /^sesion:([1-9]\d*):(avance|recurso|unidad|disenador|tipo_personal|ti|estado)$/.exec(
      id,
    );

  return Boolean(sesion && Number.isSafeInteger(Number(sesion[1])));
}

// =====================================================
// 5. VALIDAR NUMEROS DE UNIDADES Y SESIONES
// =====================================================

function obtenerNumeros(valores: unknown[]): number[] {
  return Array.from(
    new Set(
      valores.filter(
        (valor): valor is number =>
          typeof valor === "number" && Number.isSafeInteger(valor) && valor > 0,
      ),
    ),
  ).sort((a, b) => a - b);
}

// =====================================================
// 6. VALIDAR PREFERENCIAS RECUPERADAS
// =====================================================

function sanearPreferencias(
  valor: unknown,
): ConfiguracionVisualMatricial | null {
  if (!esObjeto(valor)) {
    return null;
  }

  if (
    !Array.isArray(valor.unidades_visibles) ||
    !Array.isArray(valor.sesiones_visibles) ||
    typeof valor.mostrar_datos_generales !== "boolean" ||
    typeof valor.mostrar_lms !== "boolean" ||
    typeof valor.mostrar_inactivos !== "boolean" ||
    (valor.modo !== "compacto" && valor.modo !== "detallado") ||
    typeof valor.ancho_columnas !== "number" ||
    !Number.isFinite(valor.ancho_columnas) ||
    !esObjeto(valor.anchos_individuales) ||
    !Array.isArray(valor.columnas_ocultas)
  ) {
    return null;
  }

  // VALIDAR ANCHOS INDIVIDUALES

  const anchos: Record<string, number> = {};

  for (const [id, ancho] of Object.entries(valor.anchos_individuales)) {
    if (
      esColumnaValida(id) &&
      typeof ancho === "number" &&
      Number.isFinite(ancho)
    ) {
      anchos[id] = normalizarAnchoColumnaMatricial(ancho);
    }
  }

  // DEVOLVER UNICAMENTE PREFERENCIAS RECONOCIDAS

  return {
    unidades_visibles: obtenerNumeros(valor.unidades_visibles).slice(0, 1),

    sesiones_visibles: obtenerNumeros(valor.sesiones_visibles),

    mostrar_datos_generales: valor.mostrar_datos_generales,

    mostrar_lms: valor.mostrar_lms,

    mostrar_inactivos: valor.mostrar_inactivos,

    modo: valor.modo,

    ancho_columnas: normalizarAnchoColumnaMatricial(valor.ancho_columnas),

    anchos_individuales: anchos,

    columnas_ocultas: Array.from(
      new Set(
        valor.columnas_ocultas.filter(
          (id): id is string =>
            typeof id === "string" && esColumnaValida(id, true),
        ),
      ),
    ),
  };
}

// =====================================================
// 7. RECUPERAR PREFERENCIAS
// =====================================================

export function leerPreferenciasVisualesMatriciales(): ConfiguracionVisualMatricial | null {
  try {
    const texto = window.localStorage.getItem(CLAVE);

    if (!texto) {
      return null;
    }

    const datos: unknown = JSON.parse(texto);

    if (!esObjeto(datos) || datos.version !== VERSION) {
      return null;
    }

    return sanearPreferencias(datos.configuracion);
  } catch {
    return null;
  }
}

// =====================================================
// 8. GUARDAR PREFERENCIAS
// =====================================================

export function guardarPreferenciasVisualesMatriciales(
  configuracion: ConfiguracionVisualMatricial,
): void {
  try {
    const saneada = sanearPreferencias(configuracion);

    if (!saneada) {
      return;
    }

    window.localStorage.setItem(
      CLAVE,

      JSON.stringify({
        version: VERSION,

        configuracion: saneada,
      }),
    );
  } catch {
    // El almacenamiento local no debe impedir
    // el funcionamiento de la matriz.
  }
}

// =====================================================
// 9. ELIMINAR PREFERENCIAS
// =====================================================

export function eliminarPreferenciasVisualesMatriciales(): void {
  try {
    window.localStorage.removeItem(CLAVE);
  } catch {
    // No impedir el restablecimiento visual.
  }
}

// =====================================================
// 10. ADAPTAR PREFERENCIAS A LA ESTRUCTURA REAL
// =====================================================

export function adaptarPreferenciasVisualesMatriciales(
  estructura: EstructuraVisualMatricial,

  preferencias: ConfiguracionVisualMatricial,
): ConfiguracionVisualMatricial {
  const unidadesDisponibles = new Set(
    estructura.unidades.map((unidad) => unidad.numero),
  );

  const unidades = preferencias.unidades_visibles
    .filter((numero) => unidadesDisponibles.has(numero))
    .slice(0, 1);

  const unidadNoDisponible =
    preferencias.unidades_visibles.length > 0 && unidades.length === 0;

  const disponibles = obtenerSesionesDisponiblesMatricial(
    estructura,

    unidades,
  ).map((sesion) => sesion.numero);

  const seleccionadas = new Set(preferencias.sesiones_visibles);

  let sesiones = disponibles.filter((numero) => seleccionadas.has(numero));

  // RECUPERAR SESIONES INICIALES SI LA SELECCION
  // GUARDADA NO EXISTE EN LA CONSULTA ACTUAL.

  if (
    preferencias.sesiones_visibles.length > 0 &&
    (unidadNoDisponible || sesiones.length === 0)
  ) {
    sesiones = disponibles.slice(0, CANTIDAD_SESIONES_INICIALES);
  }

  return {
    ...preferencias,

    unidades_visibles: unidades,

    sesiones_visibles: sesiones,

    anchos_individuales: {
      ...preferencias.anchos_individuales,
    },

    columnas_ocultas: [...preferencias.columnas_ocultas],
  };
}

// =====================================================
// 11. COMBINAR PREFERENCIAS VISUALES
// =====================================================

export function combinarPreferenciasVisualesMatriciales(
  guardadas: ConfiguracionVisualMatricial | null,

  nueva: ConfiguracionVisualMatricial,

  conservarSeleccion: boolean,
): ConfiguracionVisualMatricial {
  const seleccion = conservarSeleccion && guardadas ? guardadas : nueva;

  return {
    ...nueva,

    unidades_visibles: [...seleccion.unidades_visibles],

    sesiones_visibles: [...seleccion.sesiones_visibles],

    anchos_individuales: {
      ...nueva.anchos_individuales,
    },

    columnas_ocultas: [...nueva.columnas_ocultas],
  };
}
