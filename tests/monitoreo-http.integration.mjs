// =====================================================
// SIMRA - MONITOREO ACADEMICO
// ETAPA 31.3.10.2 - SEGURIDAD HTTP
// EXCLUSIVAMENTE SIMRA-TEST
// =====================================================

import test from "node:test";
import assert from "node:assert/strict";

// =====================================================
// 1. CONFIGURACION
// =====================================================

const BASE_URL = "http://localhost:4322";

const ORIGEN = new URL(BASE_URL).origin;

const API = `${BASE_URL}/api/monitoreo`;

const ID = "00000000-0000-4000-8000-000000000001";

const VERSION = "2026-12-09T15:08:04.123456+00:00";

const RUTAS = [
  "cursos",
  "unidades",
  "sesiones",
  "recursos",
  "despliegues",
  "implementar",
  "lms",
];

// =====================================================
// 2. FUNCIONES AUXILIARES
// =====================================================

async function solicitar(ruta, opciones = {}) {
  return fetch(`${API}/${ruta}`, {
    ...opciones,
    redirect: "manual",
    signal: AbortSignal.timeout(15000),
  });
}

async function enviarPOST(ruta, cuerpo, headers = {}) {
  return solicitar(ruta, {
    method: "POST",

    headers: {
      Origin: ORIGEN,
      "Content-Type": "application/json",
      ...headers,
    },

    body: cuerpo,
  });
}

async function comprobarRespuesta(respuesta, estadoEsperado, codigoEsperado) {
  const contenido = await respuesta.text();

  assert.equal(
    respuesta.status,
    estadoEsperado,
    `HTTP inesperado: ${contenido}`,
  );

  const datos = JSON.parse(contenido);

  assert.equal(datos.ok, false);

  assert.equal(datos.codigo, codigoEsperado);

  assert.equal(respuesta.headers.get("Cache-Control"), "no-store, max-age=0");

  assert.equal(respuesta.headers.get("X-Content-Type-Options"), "nosniff");

  assert.match(
    respuesta.headers.get("Content-Type") ?? "",
    /^application\/json/i,
  );

  return datos;
}

// =====================================================
// 3. COMPROBAR SERVIDOR DISPONIBLE
// =====================================================

test("01 - Servidor SIMRA-TEST disponible", async () => {
  const respuesta = await solicitar("cursos");

  assert.equal(respuesta.status, 200);

  const datos = await respuesta.json();

  assert.equal(datos.ok, true);

  assert.ok(Array.isArray(datos.datos));

  assert.equal(respuesta.headers.get("Cache-Control"), "no-store, max-age=0");
});

// =====================================================
// 4. PROTECCION DE LAS SIETE RUTAS
// =====================================================

for (const ruta of RUTAS) {
  test(`${ruta} - Rechazar origen externo`, async () => {
    const respuesta = await enviarPOST(
      ruta,
      JSON.stringify({
        accion: "prueba_invalida",
      }),
      {
        Origin: "https://origen-no-autorizado.invalid",
      },
    );

    await comprobarRespuesta(respuesta, 403, "ORIGEN_NO_PERMITIDO");
  });

  test(`${ruta} - Rechazar solicitud sin origen`, async () => {
    const respuesta = await solicitar(ruta, {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
      },

      body: JSON.stringify({
        accion: "prueba_invalida",
      }),
    });

    await comprobarRespuesta(respuesta, 403, "ORIGEN_NO_PERMITIDO");
  });

  test(`${ruta} - Rechazar formato incorrecto`, async () => {
    const respuesta = await enviarPOST(ruta, "contenido de prueba", {
      "Content-Type": "text/plain",
    });

    await comprobarRespuesta(respuesta, 415, "FORMATO_NO_PERMITIDO");
  });

  test(`${ruta} - Rechazar JSON incorrecto`, async () => {
    const respuesta = await enviarPOST(ruta, '{"accion":');

    await comprobarRespuesta(respuesta, 400, "JSON_INVALIDO");
  });

  test(`${ruta} - Rechazar arreglo JSON`, async () => {
    const respuesta = await enviarPOST(ruta, JSON.stringify([]));

    await comprobarRespuesta(respuesta, 400, "SOLICITUD_INVALIDA");
  });

  test(`${ruta} - Rechazar accion desconocida`, async () => {
    const respuesta = await enviarPOST(
      ruta,
      JSON.stringify({
        accion: "eliminar",
      }),
    );

    await comprobarRespuesta(respuesta, 400, "ACCION_NO_PERMITIDA");
  });

  test(`${ruta} - Bloquear metodo DELETE`, async () => {
    const respuesta = await solicitar(ruta, {
      method: "DELETE",
      headers: {
        Origin: ORIGEN,
      },
    });

    await comprobarRespuesta(respuesta, 405, "METODO_NO_PERMITIDO");

    const permitido = respuesta.headers.get("Allow");

    assert.equal(permitido, ruta === "implementar" ? "POST" : "GET, POST");
  });
}

// =====================================================
// 5. LIMITE DE TAMANO
// =====================================================

test("Rechazar solicitud superior a 64 KB", async () => {
  const cuerpo = JSON.stringify({
    accion: "prueba_invalida",
    contenido: "A".repeat(70000),
  });

  const respuesta = await enviarPOST("cursos", cuerpo);

  await comprobarRespuesta(respuesta, 413, "SOLICITUD_DEMASIADO_GRANDE");
});

test("Rechazar solicitud grande sin longitud declarada", async () => {
  const encoder = new TextEncoder();

  const cuerpo = new ReadableStream({
    start(controller) {
      controller.enqueue(
        encoder.encode(
          JSON.stringify({
            accion: "prueba_invalida",
            contenido: "A".repeat(70000),
          }),
        ),
      );

      controller.close();
    },
  });

  const respuesta = await solicitar("cursos", {
    method: "POST",

    headers: {
      Origin: ORIGEN,
      "Content-Type": "application/json",
    },

    body: cuerpo,

    duplex: "half",
  });

  await comprobarRespuesta(respuesta, 413, "SOLICITUD_DEMASIADO_GRANDE");
});

// =====================================================
// 6. PARAMETROS DE CONSULTA
// =====================================================

for (const ruta of RUTAS.filter((r) => r !== "implementar")) {
  test(`${ruta} - Rechazar parametro desconocido`, async () => {
    const respuesta = await solicitar(`${ruta}?campo_no_permitido=prueba`);

    await comprobarRespuesta(respuesta, 400, "FILTRO_INVALIDO");
  });

  test(`${ruta} - Rechazar parametro duplicado`, async () => {
    const respuesta = await solicitar(`${ruta}?id=${ID}&id=${ID}`);

    await comprobarRespuesta(respuesta, 400, "FILTRO_INVALIDO");
  });

  test(`${ruta} - Rechazar UUID invalido`, async () => {
    const respuesta = await solicitar(`${ruta}?id=123`);

    await comprobarRespuesta(respuesta, 400, "ID_INVALIDO");
  });
}

// =====================================================
// 7. CAMPOS NO AUTORIZADOS
// =====================================================

for (const ruta of ["cursos", "unidades", "sesiones", "recursos", "lms"]) {
  test(`${ruta} - Rechazar campo economico adicional`, async () => {
    const respuesta = await enviarPOST(
      ruta,
      JSON.stringify({
        accion: "crear",
        datos: {},
        costo: 100,
      }),
    );

    await comprobarRespuesta(respuesta, 400, "DATOS_INVALIDOS");
  });

  test(`${ruta} - Rechazar creacion sin datos`, async () => {
    const respuesta = await enviarPOST(
      ruta,
      JSON.stringify({
        accion: "crear",
      }),
    );

    await comprobarRespuesta(respuesta, 400, "DATOS_INVALIDOS");
  });

  test(`${ruta} - Rechazar actualizacion sin version`, async () => {
    const respuesta = await enviarPOST(
      ruta,
      JSON.stringify({
        accion: "actualizar",
        id: ID,
        datos: {},
      }),
    );

    await comprobarRespuesta(respuesta, 400, "DATOS_INVALIDOS");
  });

  test(`${ruta} - Rechazar version incorrecta`, async () => {
    const respuesta = await enviarPOST(
      ruta,
      JSON.stringify({
        accion: "actualizar",
        id: ID,
        updated_at: "version_invalida",
        datos: {},
      }),
    );

    await comprobarRespuesta(respuesta, 400, "VERSION_INVALIDA");
  });
}

// =====================================================
// 8. SEGURIDAD DE ASIGNACION TI
// =====================================================

test("TI - Rechazar asignacion sin responsable", async () => {
  const respuesta = await enviarPOST(
    "despliegues",
    JSON.stringify({
      accion: "asignar_ti",
      sesion_id: ID,
    }),
  );

  await comprobarRespuesta(respuesta, 400, "DATOS_INVALIDOS");
});

test("TI - Rechazar responsable invalido", async () => {
  const respuesta = await enviarPOST(
    "despliegues",
    JSON.stringify({
      accion: "asignar_ti",
      sesion_id: ID,
      responsable_ti_id: "123",
    }),
  );

  await comprobarRespuesta(respuesta, 400, "ID_INVALIDO");
});

test("TI - Rechazar reasignacion", async () => {
  const respuesta = await enviarPOST(
    "despliegues",
    JSON.stringify({
      accion: "reasignar_ti",
    }),
  );

  await comprobarRespuesta(respuesta, 400, "ACCION_NO_PERMITIDA");
});

// =====================================================
// 9. SEGURIDAD DE IMPLEMENTACION
// =====================================================

test("Implementacion - Bloquear metodo GET", async () => {
  const respuesta = await solicitar("implementar");

  await comprobarRespuesta(respuesta, 405, "METODO_NO_PERMITIDO");
});

test("Implementacion - Rechazar recurso individual nulo", async () => {
  const respuesta = await enviarPOST(
    "implementar",
    JSON.stringify({
      accion: "implementar_recurso",
      sesion_id: ID,
      recurso_id: null,
      updated_at: VERSION,
    }),
  );

  await comprobarRespuesta(respuesta, 400, "ID_INVALIDO");
});

test("Implementacion - Rechazar recurso individual ausente", async () => {
  const respuesta = await enviarPOST(
    "implementar",
    JSON.stringify({
      accion: "implementar_recurso",
      sesion_id: ID,
      updated_at: VERSION,
    }),
  );

  await comprobarRespuesta(respuesta, 400, "DATOS_INVALIDOS");
});

test("Implementacion - Rechazar sesion sin version", async () => {
  const respuesta = await enviarPOST(
    "implementar",
    JSON.stringify({
      accion: "implementar_sesion",
      sesion_id: ID,
    }),
  );

  await comprobarRespuesta(respuesta, 400, "DATOS_INVALIDOS");
});

test("Implementacion - Rechazar campos adicionales", async () => {
  const respuesta = await enviarPOST(
    "implementar",
    JSON.stringify({
      accion: "implementar_sesion",
      sesion_id: ID,
      updated_at: VERSION,
      recurso_id: ID,
    }),
  );

  await comprobarRespuesta(respuesta, 400, "DATOS_INVALIDOS");
});

test("Implementacion - Rechazar version invalida", async () => {
  const respuesta = await enviarPOST(
    "implementar",
    JSON.stringify({
      accion: "implementar_sesion",
      sesion_id: ID,
      updated_at: "incorrecto",
    }),
  );

  await comprobarRespuesta(respuesta, 400, "VERSION_INVALIDA");
});

// =====================================================
// 10. PROTECCION DE DATOS INTERNOS
// =====================================================

test("No exponer informacion interna del servidor", async () => {
  const respuesta = await solicitar("cursos?id=123");

  const datos = await comprobarRespuesta(respuesta, 400, "ID_INVALIDO");

  assert.equal("stack" in datos, false);
  assert.equal("details" in datos, false);
  assert.equal("hint" in datos, false);

  const contenido = JSON.stringify(datos);

  assert.equal(contenido.includes("SUPABASE_SERVICE_ROLE_KEY"), false);
});
