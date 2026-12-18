import { defineConfig, envField } from "astro/config";
import node from "@astrojs/node";
import vercel from "@astrojs/vercel";
import tailwindcss from "@tailwindcss/vite";

const usarVercel =
  process.env.VERCEL === "1" || process.env.SIMRA_ADAPTER === "vercel";

export default defineConfig({
  output: "server",

  adapter: usarVercel
    ? vercel()
    : node({
        mode: "standalone",
      }),

  server: {
    host: "127.0.0.1",
    port: 4321,
  },

  vite: {
    plugins: [tailwindcss()],
  },

  env: {
    schema: {
      SUPABASE_URL: envField.string({
        context: "server",
        access: "secret",
      }),

      SUPABASE_SECRET_KEY: envField.string({
        context: "server",
        access: "secret",
      }),

      SUPABASE_PUBLISHABLE_KEY: envField.string({
        context: "server",
        access: "secret",
        optional: true,
      }),

      SIMRA_TEST_PROJECT_REF: envField.string({
        context: "server",
        access: "secret",
        optional: true,
      }),

      SIMRA_INSTITUCIONAL_PROJECT_REF: envField.string({
        context: "server",
        access: "secret",
        optional: true,
      }),
    },
  },
});
