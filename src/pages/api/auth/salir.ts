// =====================================================
// SIMRA - CERRAR SESION
// =====================================================

import type { APIRoute } from "astro";

import { crearClienteAutenticacion } from "../../../lib/autenticacion.server";

export const POST: APIRoute = async (contexto) => {
  try {
    const cliente = crearClienteAutenticacion(contexto);

    const { error } = await cliente.auth.signOut({
      scope: "local",
    });

    if (error) {
      return new Response("No fue posible cerrar sesión.", {
        status: 503,
      });
    }

    return contexto.redirect("/login", 303);
  } catch {
    return new Response("El servicio de autenticación no está disponible.", {
      status: 503,
    });
  }
};
