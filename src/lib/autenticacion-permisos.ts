// =====================================================
// SIMRA - AUTENTICACION
// ROLES Y PERMISOS DE ACCESO
// =====================================================

export type RolSimra = "admin" | "ti" | "di";

// =====================================================
// 1. VALIDAR ROL
// =====================================================

export function esRolSimra(valor: unknown): valor is RolSimra {
  return valor === "admin" || valor === "ti" || valor === "di";
}

// =====================================================
// 2. RUTAS DE MONITOREO OPERATIVO
// =====================================================

const RUTAS_MONITOREO = new Set(["/monitoreo/cursos", "/monitoreo/matricial"]);

const API_MONITOREO = new Set([
  "/api/monitoreo/cursos",
  "/api/monitoreo/despliegues",
  "/api/monitoreo/estructura-masiva",
  "/api/monitoreo/implementar",
  "/api/monitoreo/lms",
  "/api/monitoreo/matricial",
  "/api/monitoreo/recursos",
  "/api/monitoreo/sesiones",
  "/api/monitoreo/unidades",
]);

// =====================================================
// 3. RUTAS DE CONFIGURACION DE MONITOREO
// =====================================================

const RUTAS_CONFIGURACION_MONITOREO = new Set([
  "/monitoreo/configuracion",
  "/monitoreo/personal",
]);

// =====================================================
// 4. RUTAS DE REPORTES
// =====================================================

const RUTAS_REPORTES = new Set([
  "/reportes/asesores",
  "/reportes/consolidado",
  "/reportes/costos-ciclo",
  "/reportes/disenadores",
]);

const API_REPORTES = new Set([
  "/api/reportes/asesores",
  "/api/reportes/consolidado",
  "/api/reportes/costos-ciclo",
  "/api/reportes/disenadores",
]);

// =====================================================
// 5. NORMALIZAR RUTA
// =====================================================

export function normalizarRutaSimra(ruta: string): string {
  return ruta.replace(/\/+$/, "") || "/";
}

// =====================================================
// 6. VALIDAR ACCESO
// =====================================================

export function puedeAccederRutaSimra(
  rol: RolSimra,
  rutaOriginal: string,
  metodo = "GET",
): boolean {
  const ruta = normalizarRutaSimra(rutaOriginal);

  if (!esRolSimra(rol)) {
    return false;
  }

  // ADMIN: acceso completo.

  if (rol === "admin") {
    return true;
  }

  // TI Y DI: monitoreo operativo.

  if (RUTAS_MONITOREO.has(ruta) || API_MONITOREO.has(ruta)) {
    return true;
  }

  // DI: configuracion y reportes.

  if (rol === "di") {
    if (RUTAS_CONFIGURACION_MONITOREO.has(ruta)) {
      return true;
    }

    if (RUTAS_REPORTES.has(ruta) || API_REPORTES.has(ruta)) {
      return metodo.toUpperCase() === "GET" || metodo.toUpperCase() === "HEAD";
    }
  }

  // Denegar toda ruta no autorizada.

  return false;
}

// =====================================================
// 7. PAGINA INICIAL SEGUN ROL
// =====================================================

export function obtenerRutaInicialSimra(rol: RolSimra): string {
  return rol === "admin" ? "/" : "/monitoreo/cursos";
}
