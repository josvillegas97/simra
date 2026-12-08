import { solesACentimos, centimosASolesTexto } from "./moneda.ts";

// =============================================
// SIMRA
// DISTRIBUCION ECONOMICA PROPORCIONAL
// =============================================

// =============================================
// TIPOS DE DISTRIBUCION
// =============================================

export interface GrupoDistribucionEconomica {
  id: string;

  peso: number;
}

export interface ImporteDistribuido {
  id: string;

  peso: number;

  monto: string;
}

export interface ResultadoDistribucionEconomica {
  monto_original: string;

  monto_distribuido: string;

  monto_no_distribuido: string;

  peso_total: string;

  distribucion_completa: boolean;

  grupos: ImporteDistribuido[];
}

// =============================================
// ESTRUCTURA INTERNA
// =============================================

interface GrupoDistribucionInterno {
  id: string;

  peso: number;

  centimos: bigint;

  residuo: bigint;
}

// =============================================
// VALIDAR IMPORTE
// =============================================

export function validarImporteDistribucion(valor: unknown): bigint {
  if (typeof valor !== "string" && typeof valor !== "number") {
    throw new Error("IMPORTE_DISTRIBUCION_INVALIDO");
  }

  let centimos: bigint;

  try {
    centimos = solesACentimos(valor);
  } catch {
    throw new Error("IMPORTE_DISTRIBUCION_INVALIDO");
  }

  if (centimos < 0n) {
    throw new Error("IMPORTE_DISTRIBUCION_INVALIDO");
  }

  return centimos;
}

// =============================================
// VALIDAR IDENTIFICADOR
// =============================================

function validarIdDistribucion(valor: unknown): string {
  if (
    typeof valor !== "string" ||
    valor.trim().length === 0 ||
    valor !== valor.trim()
  ) {
    throw new Error("IDENTIFICADOR_DISTRIBUCION_INVALIDO");
  }

  return valor;
}

// =============================================
// VALIDAR PESO
// =============================================

function validarPesoDistribucion(valor: unknown): number {
  if (typeof valor !== "number" || !Number.isSafeInteger(valor) || valor < 0) {
    throw new Error("PESO_DISTRIBUCION_INVALIDO");
  }

  return valor;
}

// =============================================
// VALIDAR GRUPOS
// =============================================

export function validarGruposDistribucion(
  grupos: readonly GrupoDistribucionEconomica[],
): GrupoDistribucionEconomica[] {
  if (!Array.isArray(grupos)) {
    throw new Error("GRUPOS_DISTRIBUCION_INVALIDOS");
  }

  const identificadores = new Set<string>();

  return grupos.map((grupo) => {
    if (typeof grupo !== "object" || grupo === null) {
      throw new Error("GRUPOS_DISTRIBUCION_INVALIDOS");
    }

    const id = validarIdDistribucion(grupo.id);

    const peso = validarPesoDistribucion(grupo.peso);

    if (identificadores.has(id)) {
      throw new Error("GRUPO_DISTRIBUCION_DUPLICADO");
    }

    identificadores.add(id);

    return {
      id,
      peso,
    };
  });
}

// =============================================
// ORDEN DETERMINISTA DE IDENTIFICADORES
// =============================================

function compararIdentificadores(a: string, b: string): number {
  if (a < b) {
    return -1;
  }

  if (a > b) {
    return 1;
  }

  return 0;
}

// =============================================
// DISTRIBUIR IMPORTE PROPORCIONALMENTE
// METODO DEL MAYOR RESIDUO
// =============================================

export function distribuirImporteProporcional(
  monto: string | number,

  grupos: readonly GrupoDistribucionEconomica[],
): ResultadoDistribucionEconomica {
  const montoCentimos = validarImporteDistribucion(monto);

  const gruposValidados = validarGruposDistribucion(grupos);

  const pesoTotal = gruposValidados.reduce(
    (total, grupo) => total + BigInt(grupo.peso),

    0n,
  );

  // ===========================================
  // SIN GRUPOS O SIN PESOS VALIDOS
  // ===========================================

  if (pesoTotal === 0n) {
    return {
      monto_original: centimosASolesTexto(montoCentimos),

      monto_distribuido: "0.00",

      monto_no_distribuido: centimosASolesTexto(montoCentimos),

      peso_total: "0",

      distribucion_completa: montoCentimos === 0n,

      grupos: gruposValidados.map((grupo) => ({
        id: grupo.id,

        peso: grupo.peso,

        monto: "0.00",
      })),
    };
  }

  // ===========================================
  // DISTRIBUCION INICIAL EN CENTIMOS
  // ===========================================

  const internos: GrupoDistribucionInterno[] = gruposValidados.map((grupo) => {
    const numerador = montoCentimos * BigInt(grupo.peso);

    return {
      id: grupo.id,

      peso: grupo.peso,

      centimos: numerador / pesoTotal,

      residuo: numerador % pesoTotal,
    };
  });

  const totalInicial = internos.reduce(
    (total, grupo) => total + grupo.centimos,

    0n,
  );

  let centimosRestantes = montoCentimos - totalInicial;

  // ===========================================
  // ORDENAR POR MAYOR RESIDUO
  // ===========================================

  const ordenados = internos
    .filter((grupo) => grupo.peso > 0)
    .sort((a, b) => {
      if (a.residuo > b.residuo) {
        return -1;
      }

      if (a.residuo < b.residuo) {
        return 1;
      }

      return compararIdentificadores(a.id, b.id);
    });

  // ===========================================
  // DISTRIBUIR CENTIMOS RESTANTES
  // ===========================================

  for (const grupo of ordenados) {
    if (centimosRestantes === 0n) {
      break;
    }

    grupo.centimos += 1n;

    centimosRestantes -= 1n;
  }

  if (centimosRestantes !== 0n) {
    throw new Error("DISTRIBUCION_ECONOMICA_INCONSISTENTE");
  }

  // ===========================================
  // VERIFICAR CONSISTENCIA ECONOMICA
  // ===========================================

  const totalDistribuido = internos.reduce(
    (total, grupo) => total + grupo.centimos,

    0n,
  );

  if (totalDistribuido !== montoCentimos) {
    throw new Error("DISTRIBUCION_ECONOMICA_INCONSISTENTE");
  }

  // ===========================================
  // RESULTADO FINAL
  // ===========================================

  return {
    monto_original: centimosASolesTexto(montoCentimos),

    monto_distribuido: centimosASolesTexto(totalDistribuido),

    monto_no_distribuido: "0.00",

    peso_total: pesoTotal.toString(),

    distribucion_completa: true,

    grupos: internos.map((grupo) => ({
      id: grupo.id,

      peso: grupo.peso,

      monto: centimosASolesTexto(grupo.centimos),
    })),
  };
}

// =============================================
// DISTRIBUIR IMPORTE ENTRE CURSOS
// =============================================

export function distribuirImporteEntreCursos(
  monto: string | number,

  cursosIds: readonly string[],
): ResultadoDistribucionEconomica {
  if (!Array.isArray(cursosIds)) {
    throw new Error("GRUPOS_DISTRIBUCION_INVALIDOS");
  }

  return distribuirImporteProporcional(
    monto,

    cursosIds.map((id) => ({
      id,

      peso: 1,
    })),
  );
}

// =============================================
// OBTENER MAPA DE IMPORTES DISTRIBUIDOS
// =============================================

export function obtenerMapaDistribucion(
  resultado: ResultadoDistribucionEconomica,
): Map<string, string> {
  const mapa = new Map<string, string>();

  for (const grupo of resultado.grupos) {
    if (mapa.has(grupo.id)) {
      throw new Error("GRUPO_DISTRIBUCION_DUPLICADO");
    }

    mapa.set(
      grupo.id,

      grupo.monto,
    );
  }

  return mapa;
}

// =============================================
// SUMAR IMPORTES DISTRIBUIDOS
// =============================================

export function sumarImportesDistribuidos(importes: readonly string[]): string {
  const total = importes.reduce(
    (acumulado, importe) => acumulado + validarImporteDistribucion(importe),

    0n,
  );

  return centimosASolesTexto(total);
}
