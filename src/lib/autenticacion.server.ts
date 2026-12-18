// =====================================================
// SIMRA - CLIENTE DE AUTENTICACION
// =====================================================

import "./entorno.server.ts";

import { createServerClient, parseCookieHeader } from "@supabase/ssr";

import type { APIContext } from "astro";

import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "astro:env/server";

// =====================================================
// 1. CREAR CLIENTE POR SOLICITUD
// =====================================================

export function crearClienteAutenticacion(
  contexto: Pick<APIContext, "request" | "cookies" | "url">,
) {
  if (!SUPABASE_PUBLISHABLE_KEY) {
    throw new Error("AUTENTICACION_NO_CONFIGURADA");
  }

  return createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll() {
        return parseCookieHeader(contexto.request.headers.get("Cookie") ?? "");
      },

      setAll(cookies) {
        cookies.forEach(({ name, value, options }) => {
          contexto.cookies.set(name, value, {
            ...options,

            path: "/",

            httpOnly: true,

            sameSite: "lax",

            secure: contexto.url.protocol === "https:",
          });
        });
      },
    },
  });
}
