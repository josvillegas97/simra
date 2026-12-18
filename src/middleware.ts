// =====================================================
// SIMRA - MIDDLEWARE DE AUTENTICACION Y AUTORIZACION
// =====================================================

import { defineMiddleware } from "astro:middleware";

import { crearClienteAutenticacion } from "./lib/autenticacion.server";

import {
  esRolSimra,
  normalizarRutaSimra,
  obtenerRutaInicialSimra,
  puedeAccederRutaSimra,
} from "./lib/autenticacion-permisos";

// =====================================================
// 1. RESPUESTAS SIN CACHE
// =====================================================

function respuestaPrivada(respuesta: Response): Response {
  const headers = new Headers(respuesta.headers);

  headers.set("Cache-Control", "private, no-store, max-age=0");

  headers.set("Pragma", "no-cache");
  headers.set("Expires", "0");

  return new Response(respuesta.body, {
    status: respuesta.status,

    statusText: respuesta.statusText,

    headers,
  });
}

// =====================================================
// 2. RESPUESTAS DE ERROR
// =====================================================

function respuestaError(
  estado: number,
  codigo: string,
  mensaje: string,
  esApi: boolean,
): Response {
  if (esApi) {
    return respuestaPrivada(
      Response.json(
        {
          ok: false,
          codigo,
          mensaje,
          errores: {},
        },
        {
          status: estado,
        },
      ),
    );
  }

  return respuestaPrivada(
    new Response(mensaje, {
      status: estado,

      headers: {
        "Content-Type": "text/plain; charset=utf-8",
      },
    }),
  );
}

// =====================================================
// 3. PROTEGER SOLICITUDES
// =====================================================

export const onRequest = defineMiddleware(async (contexto, siguiente) => {
  const ruta = normalizarRutaSimra(contexto.url.pathname);

  const metodo = contexto.request.method.toUpperCase();

  const esApi = ruta === "/api" || ruta.startsWith("/api/");

  // ===============================================
  // 3.1. VALIDAR ORIGEN DE OPERACIONES DE ESCRITURA
  // ===============================================

  if (metodo !== "GET" && metodo !== "HEAD") {
    const origen = contexto.request.headers.get("Origin");

    if (origen !== contexto.url.origin) {
      return respuestaError(
        403,
        "ORIGEN_NO_PERMITIDO",
        "Origen de solicitud no permitido.",
        esApi,
      );
    }
  }

  // ===============================================
  // 3.2. RUTAS PUBLICAS DE AUTENTICACION
  // ===============================================

  if (ruta === "/login" || ruta === "/api/auth/salir") {
    return respuestaPrivada(await siguiente());
  }

  // ===============================================
  // 3.3. VERIFICAR SESION CON SUPABASE
  // ===============================================

  const resultado = await (async () => {
    try {
      const cliente = crearClienteAutenticacion(contexto);

      return await cliente.auth.getUser();
    } catch {
      return null;
    }
  })();

  if (!resultado) {
    return respuestaError(
      503,
      "AUTENTICACION_NO_DISPONIBLE",
      "El servicio de autenticación no está disponible.",
      esApi,
    );
  }

  const usuario = resultado.data.user;

  if (resultado.error || !usuario) {
    if (esApi) {
      return respuestaError(
        401,
        "SESION_REQUERIDA",
        "Debe iniciar sesión.",
        true,
      );
    }

    return respuestaPrivada(contexto.redirect("/login", 303));
  }

  // ===============================================
  // 3.4. VALIDAR ROL AUTORIZADO
  // ===============================================

  const rol = usuario.app_metadata.simra_rol;

  if (!esRolSimra(rol)) {
    return respuestaError(
      403,
      "ROL_NO_AUTORIZADO",
      "Su cuenta no tiene permisos de acceso a SIMRA.",
      esApi,
    );
  }

  contexto.locals.usuarioSimra = {
    id: usuario.id,

    correo: usuario.email ?? "",

    rol,
  };

  // ===============================================
  // 3.5. PAGINA INICIAL DE TI Y DI
  // ===============================================

  if (
    ruta === "/" &&
    rol !== "admin" &&
    (metodo === "GET" || metodo === "HEAD")
  ) {
    return respuestaPrivada(
      contexto.redirect(obtenerRutaInicialSimra(rol), 303),
    );
  }

  // ===============================================
  // 3.6. VALIDAR PERMISOS POR RUTA
  // ===============================================

  if (!puedeAccederRutaSimra(rol, ruta, metodo)) {
    return respuestaError(
      403,
      "OPERACION_NO_AUTORIZADA",
      "No tiene permisos para acceder a este recurso.",
      esApi,
    );
  }

  // ===============================================
  // 3.7. PERMITIR SOLICITUD AUTORIZADA
  // ===============================================

  return respuestaPrivada(await siguiente());
});
