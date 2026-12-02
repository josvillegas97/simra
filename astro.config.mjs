import { defineConfig, envField } from "astro/config";
import node from "@astrojs/node";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  output: "server",

  adapter: node({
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

      SIMRA_TEST_PROJECT_REF: envField.string({
        context: "server",
        access: "secret",
        optional: true,
      }),
    },
  },
});
