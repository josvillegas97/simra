import type { TramoCredito } from "../types/tarifario.ts";

import {
  CANTIDAD_COMPONENTE_MAXIMA,
  LIMITE_CURSOS_CONFIGURACION_MASIVA,
  type ImporteEconomico,
  type GuardarComponenteCostoInput,
  type GuardarCostoCursoInput,
  type ConfigurarMaterialMasivoInput,
  type ConfigurarCostosCursosMasivoInput,
} from "../types/costo-curso.ts";

import {
  solesACentimos,
  centimosASolesTexto,
  calcularSubtotalCentimos,
  sumarImportesCentimos,
} from "./moneda.ts";

// ======================================================
// CONSTANTES INTERNAS
// ======================================================

const CREDITOS_MAXIMOS = 9999.99;

const MONTO_UNITARIO_MAXIMO_CENTIMOS = 999_999_999_999n;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ======================================================
// VALIDAR UUID
// ======================================================

export function validarUUIDCostoCurso(valor: unknown, campo: string): string {
  if (typeof valor !== "string") {
    throw new Error(`${campo}: identificador inválido.`);
  }

  const identificador = valor.trim().toLowerCase();

  if (!UUID_REGEX.test(identificador)) {
    throw new Error(`${campo}: identificador inválido.`);
  }

  return identificador;
}

// ======================================================
// DETERMINAR TRAMO SEGUN CREDITOS
// ======================================================

export function obtenerTramoCreditoCostoCurso(creditos: number): TramoCredito {
  if (
    typeof creditos !== "number" ||
    !Number.isFinite(creditos) ||
    creditos <= 0 ||
    creditos > CREDITOS_MAXIMOS
  ) {
    throw new Error("Los créditos del curso no son válidos.");
  }

  if (creditos <= 2) {
    return "hasta_2";
  }

  if (creditos >= 3 && creditos <= 5) {
    return "3_a_5";
  }

  if (creditos >= 6) {
    return "6_o_mas";
  }

  throw new Error(
    `No existe un tramo tarifario definido ` +
      `para un curso de ${creditos} créditos.`,
  );
}

// ======================================================
// VALIDAR CANTIDAD DE COMPONENTES
// ======================================================

export function validarCantidadComponente(cantidad: unknown): number {
  if (
    typeof cantidad !== "number" ||
    !Number.isSafeInteger(cantidad) ||
    cantidad <= 0 ||
    cantidad > CANTIDAD_COMPONENTE_MAXIMA
  ) {
    throw new Error(
      "La cantidad debe ser un número entero " +
        `entre 1 y ${CANTIDAD_COMPONENTE_MAXIMA}.`,
    );
  }

  return cantidad;
}

// ======================================================
// NORMALIZAR IMPORTE ECONOMICO
// ======================================================

export function normalizarImporteEconomico(
  importe: number | string,
): ImporteEconomico {
  if (typeof importe !== "number" && typeof importe !== "string") {
    throw new Error("El importe económico no es válido.");
  }

  const centimos = solesACentimos(importe);

  if (centimos < 0n) {
    throw new Error("El importe económico no puede ser negativo.");
  }

  return centimosASolesTexto(centimos);
}

// ======================================================
// NORMALIZAR MONTO UNITARIO
// ======================================================

export function normalizarMontoUnitarioCosto(
  montoUnitario: number | string,
): ImporteEconomico {
  const importe = normalizarImporteEconomico(montoUnitario);

  const centimos = solesACentimos(importe);

  if (centimos > MONTO_UNITARIO_MAXIMO_CENTIMOS) {
    throw new Error(
      "El monto unitario supera el máximo " + "permitido por la base de datos.",
    );
  }

  return importe;
}

// ======================================================
// CALCULAR SUBTOTAL
// ======================================================

export function calcularSubtotalComponenteCosto(
  montoUnitario: number | string,
  cantidad: number,
): ImporteEconomico {
  const cantidadValidada = validarCantidadComponente(cantidad);

  const montoNormalizado = normalizarMontoUnitarioCosto(montoUnitario);

  const subtotalCentimos = calcularSubtotalCentimos(
    montoNormalizado,
    cantidadValidada,
  );

  return centimosASolesTexto(subtotalCentimos);
}

// ======================================================
// SUMAR IMPORTES ECONOMICOS
// ======================================================

export function sumarCostosEconomicos(
  importes: readonly (number | string)[],
): ImporteEconomico {
  const importesNormalizados = importes.map((importe) =>
    normalizarImporteEconomico(importe),
  );

  const totalCentimos = sumarImportesCentimos(importesNormalizados);

  return centimosASolesTexto(totalCentimos);
}

// ======================================================
// CALCULAR COSTO REAL DEL CURSO
// ======================================================

export function calcularCostoRealCurso(
  componentes: readonly {
    monto_unitario: number | string;
    cantidad: number;
  }[],
): ImporteEconomico {
  const subtotales = componentes.map((componente) =>
    calcularSubtotalComponenteCosto(
      componente.monto_unitario,
      componente.cantidad,
    ),
  );

  return sumarCostosEconomicos(subtotales);
}

// ======================================================
// VALIDAR OBJETO RECIBIDO
// ======================================================

export function validarObjetoCosto(
  valor: unknown,
  campo: string,
): Record<string, unknown> {
  if (valor === null || typeof valor !== "object" || Array.isArray(valor)) {
    throw new Error(`${campo}: estructura inválida.`);
  }

  return valor as Record<string, unknown>;
}

// ======================================================
// VALIDAR COMPONENTES INDIVIDUALES
// ======================================================

export function validarComponentesCostoCurso(
  componentes: unknown,
): GuardarComponenteCostoInput[] {
  if (!Array.isArray(componentes) || componentes.length === 0) {
    throw new Error("Debes seleccionar al menos un " + "material académico.");
  }

  const responsabilidades = new Set<string>();

  const componentesValidados: GuardarComponenteCostoInput[] = [];

  for (const elemento of componentes) {
    const componente = validarObjetoCosto(elemento, "Componente económico");

    const responsabilidadId = validarUUIDCostoCurso(
      componente.responsabilidad_id,
      "Responsabilidad",
    );

    if (responsabilidades.has(responsabilidadId)) {
      throw new Error(
        "No puedes registrar el mismo " + "material académico más de una vez.",
      );
    }

    const cantidad = validarCantidadComponente(componente.cantidad);

    responsabilidades.add(responsabilidadId);

    componentesValidados.push({
      responsabilidad_id: responsabilidadId,
      cantidad,
    });
  }

  return componentesValidados;
}

// ======================================================
// VALIDAR CONFIGURACION INDIVIDUAL
// ======================================================

export function validarGuardarCostoCursoInput(
  datos: unknown,
): GuardarCostoCursoInput {
  const configuracion = validarObjetoCosto(datos, "Configuración económica");

  return {
    curso_semestre_id: validarUUIDCostoCurso(
      configuracion.curso_semestre_id,
      "Curso por semestre",
    ),

    tarifario_esperado_id: validarUUIDCostoCurso(
      configuracion.tarifario_esperado_id,
      "Tarifario",
    ),

    componentes: validarComponentesCostoCurso(configuracion.componentes),
  };
}

// ======================================================
// VALIDAR SELECCION MASIVA DE CURSOS
// ======================================================

export function validarCursosConfiguracionMasiva(cursos: unknown): string[] {
  if (!Array.isArray(cursos) || cursos.length === 0) {
    throw new Error("Debes seleccionar al menos un curso.");
  }

  if (cursos.length > LIMITE_CURSOS_CONFIGURACION_MASIVA) {
    throw new Error(
      "El máximo de cursos por operación es " +
        `${LIMITE_CURSOS_CONFIGURACION_MASIVA}.`,
    );
  }

  const identificadores = new Set<string>();

  for (const elemento of cursos) {
    const cursoId = validarUUIDCostoCurso(elemento, "Curso seleccionado");

    if (identificadores.has(cursoId)) {
      throw new Error("La selección contiene cursos duplicados.");
    }

    identificadores.add(cursoId);
  }

  return Array.from(identificadores).sort();
}

// ======================================================
// VALIDAR MATERIALES PARA CONFIGURACION MASIVA
// ======================================================

export function validarMaterialesConfiguracionMasiva(
  materiales: unknown,
): ConfigurarMaterialMasivoInput[] {
  if (!Array.isArray(materiales) || materiales.length === 0) {
    throw new Error("Debes seleccionar al menos un " + "material académico.");
  }

  const responsabilidades = new Set<string>();

  const materialesValidados: ConfigurarMaterialMasivoInput[] = [];

  for (const elemento of materiales) {
    const material = validarObjetoCosto(elemento, "Material académico");

    const responsabilidadId = validarUUIDCostoCurso(
      material.responsabilidad_id,
      "Responsabilidad",
    );

    if (responsabilidades.has(responsabilidadId)) {
      throw new Error(
        "La configuración contiene " + "materiales académicos duplicados.",
      );
    }

    const cantidad =
      material.cantidad === null
        ? null
        : validarCantidadComponente(material.cantidad);

    responsabilidades.add(responsabilidadId);

    materialesValidados.push({
      responsabilidad_id: responsabilidadId,
      cantidad,
    });
  }

  return materialesValidados;
}

// ======================================================
// VALIDAR CONFIGURACION MASIVA COMPLETA
// ======================================================

export function validarConfigurarCostosCursosMasivoInput(
  datos: unknown,
): ConfigurarCostosCursosMasivoInput {
  const configuracion = validarObjetoCosto(datos, "Configuración masiva");

  return {
    semestre_id: validarUUIDCostoCurso(configuracion.semestre_id, "Semestre"),

    tarifario_esperado_id: validarUUIDCostoCurso(
      configuracion.tarifario_esperado_id,
      "Tarifario",
    ),

    cursos_semestre_ids: validarCursosConfiguracionMasiva(
      configuracion.cursos_semestre_ids,
    ),

    materiales: validarMaterialesConfiguracionMasiva(configuracion.materiales),
  };
}
