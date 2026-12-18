// =====================================================
// SIMRA - CONTROL CENTRAL DE ENTORNOS
// =====================================================

import {
  SUPABASE_URL,
  SUPABASE_SECRET_KEY,
  SUPABASE_PUBLISHABLE_KEY,
  SIMRA_TEST_PROJECT_REF,
  SIMRA_INSTITUCIONAL_PROJECT_REF,
} from "astro:env/server";

import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseEnv } from "node:util";

// =====================================================
// 1. TIPOS DE ENTORNO
// =====================================================

export type NombreEntornoSimra = "SIMRA" | "SIMRA-TEST";

// =====================================================
// 2. VALIDAR SIMRA-TEST LOCAL
// =====================================================

function verificarTestLocal(): void {
  const rutaEnvTest = resolve(process.cwd(), ".env.test");

  const rutaEnvInstitucional = resolve(process.cwd(), ".env");

  if (!existsSync(rutaEnvTest) || !existsSync(rutaEnvInstitucional)) {
    throw new Error("No se encontraron los archivos de entorno requeridos.");
  }

  const configuracionTest = parseEnv(readFileSync(rutaEnvTest, "utf8"));

  const configuracionInstitucional = parseEnv(
    readFileSync(rutaEnvInstitucional, "utf8"),
  );

  if (
    !configuracionTest.SUPABASE_URL ||
    !configuracionTest.SUPABASE_SECRET_KEY ||
    !configuracionTest.SUPABASE_PUBLISHABLE_KEY ||
    !configuracionTest.SIMRA_TEST_PROJECT_REF ||
    !SIMRA_TEST_PROJECT_REF ||
    !configuracionInstitucional.SUPABASE_URL
  ) {
    throw new Error("La configuracion de SIMRA-TEST esta incompleta.");
  }

  const urlEsperada = `https://${SIMRA_TEST_PROJECT_REF}.supabase.co`;

  if (
    SUPABASE_URL !== urlEsperada ||
    SUPABASE_URL !== configuracionTest.SUPABASE_URL ||
    SUPABASE_SECRET_KEY !== configuracionTest.SUPABASE_SECRET_KEY ||
    SUPABASE_PUBLISHABLE_KEY !== configuracionTest.SUPABASE_PUBLISHABLE_KEY ||
    SIMRA_TEST_PROJECT_REF !== configuracionTest.SIMRA_TEST_PROJECT_REF
  ) {
    throw new Error("Las credenciales activas no corresponden a SIMRA-TEST.");
  }

  if (
    new URL(SUPABASE_URL).origin ===
    new URL(configuracionInstitucional.SUPABASE_URL).origin
  ) {
    throw new Error("SIMRA-TEST no puede utilizar el proyecto institucional.");
  }
}

// =====================================================
// 3. VALIDAR ENTORNO DESPLEGADO
// =====================================================

function verificarEntornoDesplegado(
  destino: "preview" | "production",
): NombreEntornoSimra {
  const referenciaTest = SIMRA_TEST_PROJECT_REF;

  const referenciaInstitucional = SIMRA_INSTITUCIONAL_PROJECT_REF;

  if (
    !referenciaTest ||
    !referenciaInstitucional ||
    referenciaTest === referenciaInstitucional
  ) {
    throw new Error("Las referencias de TEST e institucional son invalidas.");
  }

  if (!SUPABASE_SECRET_KEY || !SUPABASE_PUBLISHABLE_KEY) {
    throw new Error("Las credenciales del entorno estan incompletas.");
  }

  const referenciaEsperada =
    destino === "preview" ? referenciaTest : referenciaInstitucional;

  const urlEsperada = `https://${referenciaEsperada}.supabase.co`;

  if (SUPABASE_URL !== urlEsperada) {
    throw new Error(
      "El proyecto Supabase no corresponde al entorno autorizado.",
    );
  }

  return destino === "preview" ? "SIMRA-TEST" : "SIMRA";
}

// =====================================================
// 4. DETERMINAR Y VALIDAR ENTORNO
// =====================================================

export function verificarEntornoSimra(): NombreEntornoSimra {
  const esVercel = process.env.VERCEL === "1";

  const modo = import.meta.env.MODE;

  // DESARROLLO LOCAL

  if (import.meta.env.DEV && !esVercel) {
    if (modo === "test") {
      verificarTestLocal();

      return "SIMRA-TEST";
    }

    if (modo === "development") {
      return "SIMRA";
    }

    throw new Error("Modo de desarrollo no autorizado.");
  }

  // DESPLIEGUES VERCEL

  if (esVercel) {
    const destino = process.env.VERCEL_ENV;

    if (destino === "preview") {
      return verificarEntornoDesplegado("preview");
    }

    if (destino === "production" && modo !== "test") {
      return verificarEntornoDesplegado("production");
    }

    throw new Error("Entorno Vercel no autorizado.");
  }

  // COMPILACION LOCAL PARA VALIDAR VERCEL CON TEST

  if (
    !import.meta.env.DEV &&
    modo === "test" &&
    process.env.SIMRA_ADAPTER === "vercel"
  ) {
    return verificarEntornoDesplegado("preview");
  }

  throw new Error("El entorno de ejecucion de SIMRA no esta autorizado.");
}

// =====================================================
// 5. INFORMACION DEL ENTORNO VALIDADO
// =====================================================

export const nombreEntornoSimra = verificarEntornoSimra();

export const entornoSimraDisponible = Boolean(nombreEntornoSimra);
