import { createClient } from "@supabase/supabase-js";

import { SUPABASE_URL, SUPABASE_SECRET_KEY } from "astro:env/server";

import "./entorno.server.ts";

// =====================================================
// CLIENTE SUPABASE EXCLUSIVO DEL SERVIDOR
// =====================================================

export const supabase = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
    detectSessionInUrl: false,
  },
});
