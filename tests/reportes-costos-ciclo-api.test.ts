import test from "node:test";
import assert from "node:assert/strict";

import {
  construirParametrosReporteCostos,
  construirUrlReporteCostos,
  ErrorApiReporteCostosCiclo,
  obtenerMensajeErrorReporteCostos,
  esConsultaReporteCancelada,
  consultarReporteCostosCiclo,
} from "../src/lib/reportes-costos-ciclo-api.ts";

// =============================================
// SIMRA
// PRUEBAS DEL CLIENTE API DE REPORTES
// =============================================

const SEMESTRE_ID = "661ab5a5-4ad6-4b04-a691-cdf962fe48d0";

const FACULTAD_ID = "cf4d23db-d960-4c9b-a404-00a9daf1e6d3";

const ESCUELA_ID = "b6499cbd-6413-4657-a137-8f35ac97f441";

// =============================================
// CONSTRUCCION DE PARAMETROS
// =============================================

test("RCA-01. Permite filtros vacios", () => {
  const parametros = construirParametrosReporteCostos();

  assert.equal(parametros.toString(), "");
});

test("RCA-02. Construye filtro de anio", () => {
  const parametros = construirParametrosReporteCostos({
    anio: 2090,
  });

  assert.equal(parametros.get("anio"), "2090");
});

test("RCA-03. Construye filtro de semestre", () => {
  const parametros = construirParametrosReporteCostos({
    semestre_id: SEMESTRE_ID,
  });

  assert.equal(parametros.get("semestre_id"), SEMESTRE_ID);
});

test("RCA-04. Construye filtro de facultad", () => {
  const parametros = construirParametrosReporteCostos({
    facultad_id: FACULTAD_ID,
  });

  assert.equal(parametros.get("facultad_id"), FACULTAD_ID);
});

test("RCA-05. Construye filtro de escuela", () => {
  const parametros = construirParametrosReporteCostos({
    escuela_id: ESCUELA_ID,
  });

  assert.equal(parametros.get("escuela_id"), ESCUELA_ID);
});

test("RCA-06. Construye filtro de ciclo", () => {
  const parametros = construirParametrosReporteCostos({
    ciclo: 4,
  });

  assert.equal(parametros.get("ciclo"), "4");
});

test("RCA-07. Conserva ciclo cero", () => {
  const parametros = construirParametrosReporteCostos({
    ciclo: 0,
  });

  assert.equal(parametros.get("ciclo"), "0");
});

test("RCA-08. Omite filtros nulos", () => {
  const parametros = construirParametrosReporteCostos({
    anio: null,

    semestre_id: null,

    facultad_id: null,

    escuela_id: null,

    ciclo: null,
  });

  assert.equal(parametros.toString(), "");
});

test("RCA-09. Combina filtros academicos", () => {
  const parametros = construirParametrosReporteCostos({
    anio: 2090,

    semestre_id: SEMESTRE_ID,

    facultad_id: FACULTAD_ID,

    escuela_id: ESCUELA_ID,

    ciclo: 4,
  });

  assert.equal(Array.from(parametros.keys()).length, 5);

  assert.equal(parametros.get("anio"), "2090");

  assert.equal(parametros.get("ciclo"), "4");
});

// =============================================
// CONSTRUCCION DE URL
// =============================================

test("RCA-10. Construye URL sin filtros", () => {
  assert.equal(
    construirUrlReporteCostos(),

    "/api/reportes/costos-ciclo",
  );
});

test("RCA-11. Construye URL anual", () => {
  assert.equal(
    construirUrlReporteCostos({
      anio: 2090,
    }),

    "/api/reportes/costos-ciclo?anio=2090",
  );
});

test("RCA-12. Construye URL con filtros combinados", () => {
  assert.equal(
    construirUrlReporteCostos({
      anio: 2090,

      ciclo: 4,
    }),

    "/api/reportes/costos-ciclo?anio=2090&ciclo=4",
  );
});

test("RCA-13. Construye URL para ciclo cero", () => {
  assert.equal(
    construirUrlReporteCostos({
      ciclo: 0,
    }),

    "/api/reportes/costos-ciclo?ciclo=0",
  );
});

test("RCA-14. Codifica parametros especiales", () => {
  const parametros = construirParametrosReporteCostos({
    escuela_id: "A&B",
  });

  assert.equal(
    parametros.toString(),

    "escuela_id=A%26B",
  );
});

// =============================================
// GESTION DE ERRORES
// =============================================

test("RCA-15. Conserva informacion del error API", () => {
  const error = new ErrorApiReporteCostosCiclo(
    "Filtro inválido.",

    400,

    "FILTRO_REPORTE_INVALIDO",
  );

  assert.equal(error.estado, 400);

  assert.equal(error.codigo, "FILTRO_REPORTE_INVALIDO");

  assert.equal(error.message, "Filtro inválido.");
});

test("RCA-16. Obtiene mensaje del error API", () => {
  const error = new ErrorApiReporteCostosCiclo(
    "El año no está disponible.",

    400,

    "ANIO_REPORTE_NO_DISPONIBLE",
  );

  assert.equal(
    obtenerMensajeErrorReporteCostos(error),

    "El año no está disponible.",
  );
});

test("RCA-17. Oculta errores internos inesperados", () => {
  const error = new Error("Detalle interno del servidor");

  assert.equal(
    obtenerMensajeErrorReporteCostos(error),

    "Ocurrió un error inesperado al consultar el reporte de costos.",
  );
});

test("RCA-18. Identifica consulta cancelada", () => {
  const error = new Error("Consulta cancelada");

  error.name = "AbortError";

  assert.equal(
    esConsultaReporteCancelada(error),

    true,
  );
});

test("RCA-19. Distingue error de cancelacion", () => {
  assert.equal(
    esConsultaReporteCancelada(new Error("Error de conexión")),

    false,
  );
});

test("RCA-20. No modifica filtros originales", () => {
  const filtros = {
    anio: 2090,

    ciclo: 4,
  };

  const original = JSON.stringify(filtros);

  construirParametrosReporteCostos(filtros);

  construirUrlReporteCostos(filtros);

  assert.equal(
    JSON.stringify(filtros),

    original,
  );
});

// =============================================
// SIMRA
// PRUEBAS DE RESPUESTAS HTTP SIMULADAS
// ETAPA 24.9.3
// =============================================

// =============================================
// CREAR RESPUESTA JSON SIMULADA
// =============================================

function crearRespuestaJSONPrueba(contenido: unknown, estado = 200): Response {
  return new Response(JSON.stringify(contenido), {
    status: estado,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
    },
  });
}

// =============================================
// CREAR ESTRUCTURA SIMULADA DEL REPORTE
// =============================================

function crearReporteApiPrueba() {
  return {
    filtros: {
      anio: null,
      semestre_id: null,
      facultad_id: null,
      escuela_id: null,
      ciclo: null,
    },

    catalogos: {
      anios: [],
      semestres: [],
      facultades: [],
      escuelas: [],
      ciclos: [],
    },

    filas: [],

    totales: {
      cantidad_cursos: 0,
    },

    semestres: [],

    importes_no_distribuidos: [],

    advertencias: [],

    generado_en: "2090-01-01T00:00:00.000Z",
  };
}

// =============================================
// RESPUESTAS CORRECTAS
// =============================================

test("RCA-21. Procesa respuesta HTTP correcta", async (t) => {
  const reporte = crearReporteApiPrueba();

  t.mock.method(globalThis, "fetch", async () =>
    crearRespuestaJSONPrueba({
      ok: true,
      mensaje: "Reporte generado.",
      reporte,
    }),
  );

  const resultado = await consultarReporteCostosCiclo();

  assert.deepEqual(resultado, reporte);
});

test("RCA-22. Utiliza metodo GET y filtros correctos", async (t) => {
  const fetchSimulado = t.mock.method(globalThis, "fetch", async () =>
    crearRespuestaJSONPrueba({
      ok: true,
      mensaje: "Reporte generado.",
      reporte: crearReporteApiPrueba(),
    }),
  );

  await consultarReporteCostosCiclo({
    anio: 2090,
    ciclo: 4,
  });

  assert.equal(fetchSimulado.mock.callCount(), 1);

  const argumentos = fetchSimulado.mock.calls[0].arguments;

  assert.equal(argumentos[0], "/api/reportes/costos-ciclo?anio=2090&ciclo=4");

  assert.equal(argumentos[1]?.method, "GET");

  assert.equal(argumentos[1]?.cache, "no-store");

  assert.equal(argumentos[1]?.credentials, "same-origin");
});

// =============================================
// ERRORES HTTP
// =============================================

test("RCA-23. Procesa error HTTP 400", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    crearRespuestaJSONPrueba(
      {
        ok: false,
        codigo: "FILTRO_REPORTE_INVALIDO",
        mensaje: "Filtro inválido.",
      },
      400,
    ),
  );

  await assert.rejects(() => consultarReporteCostosCiclo(), {
    name: "ErrorApiReporteCostosCiclo",
    estado: 400,
    codigo: "FILTRO_REPORTE_INVALIDO",
    message: "Filtro inválido.",
  });
});

test("RCA-24. Procesa acceso no disponible", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    crearRespuestaJSONPrueba(
      {
        ok: false,
        codigo: "ACCESO_NO_DISPONIBLE",
        mensaje: "Acceso no disponible.",
      },
      403,
    ),
  );

  await assert.rejects(() => consultarReporteCostosCiclo(), {
    estado: 403,
    codigo: "ACCESO_NO_DISPONIBLE",
  });
});

test("RCA-25. Detecta respuesta HTML con error 404", async (t) => {
  t.mock.method(
    globalThis,
    "fetch",
    async () =>
      new Response("<html>Not Found</html>", {
        status: 404,
        headers: {
          "Content-Type": "text/html",
        },
      }),
  );

  await assert.rejects(() => consultarReporteCostosCiclo(), {
    estado: 404,
    codigo: "RESPUESTA_REPORTE_NO_JSON",
  });
});

test("RCA-26. Procesa error interno HTTP 500", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    crearRespuestaJSONPrueba(
      {
        ok: false,
        codigo: "ERROR_REPORTE_COSTOS_CICLO",
        mensaje: "No fue posible generar el reporte.",
      },
      500,
    ),
  );

  await assert.rejects(() => consultarReporteCostosCiclo(), {
    estado: 500,
    codigo: "ERROR_REPORTE_COSTOS_CICLO",
  });
});

// =============================================
// RESPUESTAS INVALIDAS
// =============================================

test("RCA-27. Rechaza JSON incorrecto", async (t) => {
  t.mock.method(
    globalThis,
    "fetch",
    async () =>
      new Response("{ JSON INCORRECTO", {
        status: 200,
        headers: {
          "Content-Type": "application/json",
        },
      }),
  );

  await assert.rejects(() => consultarReporteCostosCiclo(), {
    codigo: "RESPUESTA_REPORTE_JSON_INVALIDO",
  });
});

test("RCA-28. Rechaza estructura de respuesta incorrecta", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    crearRespuestaJSONPrueba({
      resultado: "incorrecto",
    }),
  );

  await assert.rejects(() => consultarReporteCostosCiclo(), {
    codigo: "RESPUESTA_REPORTE_INVALIDA",
  });
});

test("RCA-29. Rechaza reporte incompleto", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    crearRespuestaJSONPrueba({
      ok: true,
      mensaje: "Reporte generado.",
      reporte: {},
    }),
  );

  await assert.rejects(() => consultarReporteCostosCiclo(), {
    codigo: "REPORTE_COSTOS_CICLO_INCOMPLETO",
  });
});

test("RCA-30. Rechaza catalogos incorrectos", async (t) => {
  const reporte = {
    ...crearReporteApiPrueba(),

    catalogos: {
      anios: null,
      semestres: [],
      facultades: [],
      escuelas: [],
      ciclos: [],
    },
  };

  t.mock.method(globalThis, "fetch", async () =>
    crearRespuestaJSONPrueba({
      ok: true,
      mensaje: "Reporte generado.",
      reporte,
    }),
  );

  await assert.rejects(() => consultarReporteCostosCiclo(), {
    codigo: "REPORTE_COSTOS_CICLO_INCOMPLETO",
  });
});

test("RCA-31. Procesa error logico con HTTP 200", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    crearRespuestaJSONPrueba({
      ok: false,
      codigo: "ERROR_REPORTE_COSTOS_CICLO",
      mensaje: "Reporte no disponible.",
    }),
  );

  await assert.rejects(() => consultarReporteCostosCiclo(), {
    estado: 200,
    codigo: "ERROR_REPORTE_COSTOS_CICLO",
  });
});

// =============================================
// CONEXION Y CANCELACION
// =============================================

test("RCA-32. Controla error de conexion", async (t) => {
  t.mock.method(globalThis, "fetch", async () => {
    throw new TypeError("Failed to fetch");
  });

  await assert.rejects(() => consultarReporteCostosCiclo(), {
    estado: 0,
    codigo: "ERROR_CONEXION_REPORTE_COSTOS",
  });
});

test("RCA-33. Conserva error de cancelacion", async (t) => {
  const error = new Error("Consulta cancelada");

  error.name = "AbortError";

  t.mock.method(globalThis, "fetch", async () => {
    throw error;
  });

  await assert.rejects(() => consultarReporteCostosCiclo(), {
    name: "AbortError",
  });
});

test("RCA-34. Transmite AbortSignal a fetch", async (t) => {
  const controlador = new AbortController();

  const fetchSimulado = t.mock.method(globalThis, "fetch", async () =>
    crearRespuestaJSONPrueba({
      ok: true,
      mensaje: "Reporte generado.",
      reporte: crearReporteApiPrueba(),
    }),
  );

  await consultarReporteCostosCiclo({}, controlador.signal);

  const argumentos = fetchSimulado.mock.calls[0].arguments;

  assert.equal(argumentos[1]?.signal, controlador.signal);
});

test("RCA-35. Conserva cancelacion de solicitud abortada", async (t) => {
  const controlador = new AbortController();

  controlador.abort();

  t.mock.method(globalThis, "fetch", async () => {
    throw controlador.signal.reason;
  });

  await assert.rejects(
    () => consultarReporteCostosCiclo({}, controlador.signal),
    {
      name: "AbortError",
    },
  );
});
