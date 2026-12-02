import { createClient } from "@supabase/supabase-js";

import {
  SUPABASE_URL,
  SUPABASE_SECRET_KEY,
  SIMRA_TEST_PROJECT_REF,
} from "astro:env/server";

import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseEnv } from "node:util";

const esEntornoPruebas = import.meta.env.MODE === "test";

if (esEntornoPruebas) {
  if (!import.meta.env.DEV) {
    throw new Error("SIMRA-TEST solo puede utilizarse en desarrollo.");
  }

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

  console.info("[SIMRA] Conexion al entorno TEST habilitada.");
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
    detectSessionInUrl: false,
  },
});
