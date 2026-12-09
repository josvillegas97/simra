// =====================================================
// SIMRA - MONITOREO ACADEMICO
// ETAPA 31.3.10.1 - PRUEBAS UNITARIAS API
// =====================================================

import test from "node:test";
import assert from "node:assert/strict";

import { ErrorMonitoreo } from "../src/services/monitoreo-base.server.ts";

import {
  responderMonitoreo,
  responderExitoMonitoreo,
  responderErrorMonitoreo,
  validarCamposSolicitudMonitoreo,
  obtenerIdSolicitudMonitoreo,
  obtenerVersionSolicitudMonitoreo,
  obtenerBooleanoConsultaMonitoreo,
  validarParametrosConsultaMonitoreo,
  obtenerEstadoHTTPMonitoreo,
  procesarErrorAPIMonitoreo,
} from "../src/utils/monitoreo-api.server.ts";

// =====================================================
// 1. DATOS BASE
// =====================================================

const ID = "00000000-0000-4000-8000-000000000001";

const VERSION = "2026-12-09T15:08:04.123456+00:00";

// =====================================================
// 2. FUNCIONES AUXILIARES
// =====================================================

function comprobarError(ejecutar: () => unknown, codigoEsperado: string): void {
  assert.throws(ejecutar, (error: unknown) => {
    assert.ok(error instanceof ErrorMonitoreo);

    assert.equal(error.codigo, codigoEsperado);

    return true;
  });
}

// =====================================================
// 3. RESPUESTAS HTTP
// =====================================================

test("01 - Respuesta JSON valida", async () => {
  const respuesta = responderMonitoreo({
    prueba: true,
  });

  assert.equal(respuesta.status, 200);

  assert.deepEqual(await respuesta.json(), {
    prueba: true,
  });
});

test("02 - Content-Type JSON UTF-8", () => {
  const respuesta = responderMonitoreo({});

  assert.equal(
    respuesta.headers.get("Content-Type"),
    "application/json; charset=utf-8",
  );
});

test("03 - Impedir almacenamiento en cache", () => {
  const respuesta = responderMonitoreo({});

  assert.equal(respuesta.headers.get("Cache-Control"), "no-store, max-age=0");
});

test("04 - Proteccion nosniff", () => {
  const respuesta = responderMonitoreo({});

  assert.equal(respuesta.headers.get("X-Content-Type-Options"), "nosniff");
});

test("05 - Respuesta de exito", async () => {
  const respuesta = responderExitoMonitoreo({ id: ID }, "Registro consultado.");

  assert.equal(respuesta.status, 200);

  assert.deepEqual(await respuesta.json(), {
    ok: true,
    mensaje: "Registro consultado.",
    datos: {
      id: ID,
    },
  });
});

test("06 - Respuesta de creacion HTTP 201", async () => {
  const respuesta = responderExitoMonitoreo(
    { id: ID },
    "Registro creado.",
    201,
  );

  assert.equal(respuesta.status, 201);

  const datos = await respuesta.json();

  assert.equal(datos.ok, true);
  assert.equal(datos.datos.id, ID);
});

test("07 - Respuesta con datos nulos", async () => {
  const respuesta = responderExitoMonitoreo(null);

  const datos = await respuesta.json();

  assert.equal(datos.ok, true);
  assert.equal(datos.datos, null);
});

test("08 - Respuesta con lista vacia", async () => {
  const respuesta = responderExitoMonitoreo([]);

  const datos = await respuesta.json();

  assert.deepEqual(datos.datos, []);
});

test("09 - Respuesta de error controlado", async () => {
  const respuesta = responderErrorMonitoreo(
    "DATOS_INVALIDOS",
    "Revise los datos.",
    400,
    {
      nombre: "Campo obligatorio.",
    },
  );

  assert.equal(respuesta.status, 400);

  assert.deepEqual(await respuesta.json(), {
    ok: false,
    codigo: "DATOS_INVALIDOS",
    mensaje: "Revise los datos.",
    errores: {
      nombre: "Campo obligatorio.",
    },
  });
});

test("10 - Respuesta HTTP 409", async () => {
  const respuesta = responderErrorMonitoreo(
    "CONFLICTO_CONCURRENCIA",
    "Version desactualizada.",
    409,
  );

  assert.equal(respuesta.status, 409);

  const datos = await respuesta.json();

  assert.equal(datos.ok, false);

  assert.equal(datos.codigo, "CONFLICTO_CONCURRENCIA");
});

// =====================================================
// 4. CAMPOS AUTORIZADOS
// =====================================================

test("11 - Aceptar campos autorizados", () => {
  assert.doesNotThrow(() =>
    validarCamposSolicitudMonitoreo(
      {
        accion: "crear",
        datos: {},
      },
      ["accion", "datos"],
      ["accion", "datos"],
    ),
  );
});

test("12 - Rechazar campos desconocidos", () => {
  comprobarError(
    () =>
      validarCamposSolicitudMonitoreo(
        {
          accion: "crear",
          costo: 100,
        },
        ["accion"],
      ),
    "DATOS_INVALIDOS",
  );
});

test("13 - Exigir campos obligatorios", () => {
  comprobarError(
    () =>
      validarCamposSolicitudMonitoreo(
        {
          accion: "crear",
        },
        ["accion", "datos"],
        ["accion", "datos"],
      ),
    "DATOS_INVALIDOS",
  );
});

test("14 - Permitir omitir campos opcionales", () => {
  assert.doesNotThrow(() =>
    validarCamposSolicitudMonitoreo(
      {
        accion: "crear",
      },
      ["accion", "datos"],
      ["accion"],
    ),
  );
});

test("15 - Rechazar propiedad __proto__", () => {
  const datos = JSON.parse('{"accion":"crear","__proto__":{}}');

  comprobarError(
    () => validarCamposSolicitudMonitoreo(datos, ["accion"]),
    "DATOS_INVALIDOS",
  );
});

test("16 - Rechazar propiedad constructor", () => {
  comprobarError(
    () =>
      validarCamposSolicitudMonitoreo(
        {
          accion: "crear",
          constructor: "prueba",
        },
        ["accion"],
      ),
    "DATOS_INVALIDOS",
  );
});

test("17 - No aceptar campos heredados como obligatorios", () => {
  const datos = Object.create({
    accion: "crear",
  });

  comprobarError(
    () => validarCamposSolicitudMonitoreo(datos, ["accion"], ["accion"]),
    "DATOS_INVALIDOS",
  );
});

test("18 - Informar todos los campos incorrectos", () => {
  assert.throws(
    () =>
      validarCamposSolicitudMonitoreo(
        {
          costo: 100,
          pago: 200,
        },
        ["accion", "datos"],
        ["accion", "datos"],
      ),
    (error: unknown) => {
      assert.ok(error instanceof ErrorMonitoreo);

      assert.ok(error.errores.costo);
      assert.ok(error.errores.pago);
      assert.ok(error.errores.accion);
      assert.ok(error.errores.datos);

      return true;
    },
  );
});

// =====================================================
// 5. IDENTIFICADORES
// =====================================================

test("19 - Identificador UUID valido", () => {
  assert.equal(obtenerIdSolicitudMonitoreo(ID), ID);
});

test("20 - Rechazar identificadores invalidos", () => {
  for (const valor of [null, undefined, "", "123", 123, {}, []]) {
    comprobarError(() => obtenerIdSolicitudMonitoreo(valor), "ID_INVALIDO");
  }
});

test("21 - Informar campo UUID incorrecto", () => {
  assert.throws(
    () => obtenerIdSolicitudMonitoreo("123", "sesion_id"),
    (error: unknown) => {
      assert.ok(error instanceof ErrorMonitoreo);

      assert.equal(error.codigo, "ID_INVALIDO");

      assert.ok(error.errores.sesion_id);

      return true;
    },
  );
});

// =====================================================
// 6. CONTROL DE VERSIONES
// =====================================================

test("22 - Conservar version con microsegundos", () => {
  assert.equal(obtenerVersionSolicitudMonitoreo(VERSION), VERSION);
});

test("23 - Rechazar version nula", () => {
  comprobarError(
    () => obtenerVersionSolicitudMonitoreo(null),
    "VERSION_INVALIDA",
  );
});

test("24 - Rechazar version sin zona horaria", () => {
  comprobarError(
    () => obtenerVersionSolicitudMonitoreo("2026-12-09T15:08:04"),
    "VERSION_INVALIDA",
  );
});

test("25 - Rechazar fecha inexistente", () => {
  comprobarError(
    () => obtenerVersionSolicitudMonitoreo("2026-02-30T15:08:04Z"),
    "VERSION_INVALIDA",
  );
});

// =====================================================
// 7. FILTROS BOOLEANOS
// =====================================================

test("26 - Interpretar filtro true", () => {
  assert.equal(obtenerBooleanoConsultaMonitoreo("true", "activo"), true);
});

test("27 - Interpretar filtro false", () => {
  assert.equal(obtenerBooleanoConsultaMonitoreo("false", "activo"), false);
});

test("28 - Permitir filtro booleano ausente", () => {
  assert.equal(obtenerBooleanoConsultaMonitoreo(null, "activo"), undefined);
});

test("29 - Rechazar filtros booleanos incorrectos", () => {
  for (const valor of ["", "1", "0", "TRUE", "False", "abc", "null"]) {
    comprobarError(
      () => obtenerBooleanoConsultaMonitoreo(valor, "activo"),
      "FILTRO_INVALIDO",
    );
  }
});

// =====================================================
// 8. PARAMETROS DE CONSULTA
// =====================================================

test("30 - Aceptar parametros autorizados", () => {
  assert.doesNotThrow(() =>
    validarParametrosConsultaMonitoreo(
      new URLSearchParams("activo=true&detalle=false"),
      ["activo", "detalle"],
    ),
  );
});

test("31 - Rechazar parametro desconocido", () => {
  comprobarError(
    () =>
      validarParametrosConsultaMonitoreo(new URLSearchParams("costo=100"), [
        "activo",
      ]),
    "FILTRO_INVALIDO",
  );
});

test("32 - Rechazar parametros duplicados", () => {
  comprobarError(
    () =>
      validarParametrosConsultaMonitoreo(
        new URLSearchParams("activo=true&activo=false"),
        ["activo"],
      ),
    "FILTRO_INVALIDO",
  );
});

test("33 - Rechazar duplicados con igual valor", () => {
  comprobarError(
    () =>
      validarParametrosConsultaMonitoreo(
        new URLSearchParams("activo=true&activo=true"),
        ["activo"],
      ),
    "FILTRO_INVALIDO",
  );
});

test("34 - Rechazar parametros especiales", () => {
  for (const campo of ["__proto__", "constructor", "toString"]) {
    comprobarError(
      () =>
        validarParametrosConsultaMonitoreo(
          new URLSearchParams(`${campo}=prueba`),
          ["activo"],
        ),
      "FILTRO_INVALIDO",
    );
  }
});

test("35 - Permitir consulta sin parametros", () => {
  assert.doesNotThrow(() =>
    validarParametrosConsultaMonitoreo(new URLSearchParams(), ["activo"]),
  );
});

// =====================================================
// 9. CODIGOS HTTP
// =====================================================

test("36 - Errores de validacion HTTP 400", () => {
  for (const codigo of [
    "DATOS_INVALIDOS",
    "ID_INVALIDO",
    "VERSION_INVALIDA",
    "FILTRO_INVALIDO",
    "JSON_INVALIDO",
    "SOLICITUD_INVALIDA",
    "ACCION_NO_PERMITIDA",
    "CONDICION_LABORAL_INVALIDA",
  ]) {
    assert.equal(obtenerEstadoHTTPMonitoreo(codigo), 400, codigo);
  }
});

test("37 - Errores de seguridad HTTP 403", () => {
  for (const codigo of [
    "ACCESO_NO_DISPONIBLE",
    "ORIGEN_NO_PERMITIDO",
    "OPERACION_NO_AUTORIZADA",
    "TABLA_NO_AUTORIZADA",
  ]) {
    assert.equal(obtenerEstadoHTTPMonitoreo(codigo), 403, codigo);
  }
});

test("38 - Registro inexistente HTTP 404", () => {
  assert.equal(obtenerEstadoHTTPMonitoreo("REGISTRO_NO_ENCONTRADO"), 404);
});

test("39 - Conflictos HTTP 409", () => {
  for (const codigo of [
    "CONFLICTO_CONCURRENCIA",
    "REGISTRO_DUPLICADO",
    "REFERENCIA_INVALIDA",
    "OPERACION_EN_CURSO",
    "TI_NO_ACTIVO",
    "DISENADOR_NO_ACTIVO",
    "RECURSO_IMPLEMENTADO_PROTEGIDO",
    "IMPLEMENTACION_REQUIERE_RPC",
    "RECURSOS_PENDIENTES_DE_APROBACION",
    "SESION_SIN_RECURSOS_APROBADOS",
    "REGISTRO_MONITOREO_NO_ELIMINABLE",
  ]) {
    assert.equal(obtenerEstadoHTTPMonitoreo(codigo), 409, codigo);
  }
});

test("40 - Solicitud demasiado grande HTTP 413", () => {
  assert.equal(obtenerEstadoHTTPMonitoreo("SOLICITUD_DEMASIADO_GRANDE"), 413);
});

test("41 - Formato no permitido HTTP 415", () => {
  assert.equal(obtenerEstadoHTTPMonitoreo("FORMATO_NO_PERMITIDO"), 415);
});

test("42 - Error de base de datos HTTP 500", () => {
  assert.equal(obtenerEstadoHTTPMonitoreo("ERROR_BASE_DATOS"), 500);
});

test("43 - Codigo desconocido HTTP 500", () => {
  assert.equal(obtenerEstadoHTTPMonitoreo("CODIGO_DESCONOCIDO"), 500);
});

test("44 - Rechazar codigos especiales", () => {
  for (const codigo of ["__proto__", "constructor", "toString"]) {
    assert.equal(obtenerEstadoHTTPMonitoreo(codigo), 500);
  }
});

// =====================================================
// 10. TRATAMIENTO DE ERRORES API
// =====================================================

test("45 - Procesar error de validacion", async () => {
  const respuesta = procesarErrorAPIMonitoreo(
    new ErrorMonitoreo("DATOS_INVALIDOS", "Revise los datos.", {
      nombre: "Campo obligatorio.",
    }),
  );

  assert.equal(respuesta.status, 400);

  const datos = await respuesta.json();

  assert.equal(datos.ok, false);
  assert.equal(datos.codigo, "DATOS_INVALIDOS");

  assert.equal(datos.errores.nombre, "Campo obligatorio.");
});

test("46 - Procesar error de concurrencia", async () => {
  const respuesta = procesarErrorAPIMonitoreo(
    new ErrorMonitoreo("CONFLICTO_CONCURRENCIA", "Actualice la informacion."),
  );

  assert.equal(respuesta.status, 409);

  const datos = await respuesta.json();

  assert.equal(datos.codigo, "CONFLICTO_CONCURRENCIA");
});

test("47 - Procesar acceso no autorizado", async () => {
  const respuesta = procesarErrorAPIMonitoreo(
    new ErrorMonitoreo("ACCESO_NO_DISPONIBLE", "Acceso bloqueado."),
  );

  assert.equal(respuesta.status, 403);

  const datos = await respuesta.json();

  assert.equal(datos.codigo, "ACCESO_NO_DISPONIBLE");
});

test("48 - Ocultar errores internos controlados", async () => {
  const respuesta = procesarErrorAPIMonitoreo(
    new ErrorMonitoreo("ERROR_BASE_DATOS", "DETALLE_INTERNO_CONFIDENCIAL"),
  );

  assert.equal(respuesta.status, 500);

  const datos = await respuesta.json();

  assert.equal(datos.codigo, "ERROR_INTERNO");

  assert.equal(
    JSON.stringify(datos).includes("DETALLE_INTERNO_CONFIDENCIAL"),
    false,
  );
});

test("49 - Ocultar errores inesperados", async () => {
  const respuesta = procesarErrorAPIMonitoreo(
    new Error("INFORMACION_INTERNA_PRIVADA"),
  );

  assert.equal(respuesta.status, 500);

  const datos = await respuesta.json();

  assert.equal(datos.codigo, "ERROR_INTERNO");

  assert.equal(
    JSON.stringify(datos).includes("INFORMACION_INTERNA_PRIVADA"),
    false,
  );
});

test("50 - Mantener protecciones HTTP en errores", () => {
  const respuesta = procesarErrorAPIMonitoreo(
    new ErrorMonitoreo("ID_INVALIDO", "Identificador incorrecto."),
  );

  assert.equal(respuesta.status, 400);

  assert.equal(respuesta.headers.get("Cache-Control"), "no-store, max-age=0");

  assert.equal(respuesta.headers.get("X-Content-Type-Options"), "nosniff");

  assert.equal(
    respuesta.headers.get("Content-Type"),
    "application/json; charset=utf-8",
  );
});
