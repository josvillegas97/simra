// =====================================================
// SIMRA - MONITOREO ACADEMICO
// ETAPA 31.4.3.3 - PRUEBAS DEL CLIENTE API
// MIGRACION 051
// SIN CONEXIONES REALES A SUPABASE
// =====================================================

import test from "node:test";
import assert from "node:assert/strict";

import * as cliente from "../src/lib/monitoreo-api.ts";

// =====================================================
// 1. DATOS FICTICIOS
// =====================================================

const ID = "00000000-0000-4000-8000-000000000001";

const ID2 = "00000000-0000-4000-8000-000000000002";

const ID3 = "00000000-0000-4000-8000-000000000003";

const VERSION = "2026-12-09T15:08:04.123456+00:00";

const REGISTRO = {
  id: ID,
  updated_at: VERSION,
};

const BASE = "/api/monitoreo";

// =====================================================
// 2. SIMULACION DE RESPUESTAS HTTP
// =====================================================

interface SolicitudCapturada {
  url: string;
  opciones: RequestInit;
}

function respuestaExitosa(datos: unknown = REGISTRO, estado = 200): Response {
  return new Response(
    JSON.stringify({
      ok: true,
      mensaje: "Operacion correcta.",
      datos,
    }),
    {
      status: estado,
      headers: {
        "Content-Type": "application/json",
      },
    },
  );
}

function respuestaError(
  estado: number,
  codigo: string,
  errores: Record<string, string> = {},
): Response {
  return new Response(
    JSON.stringify({
      ok: false,
      codigo,
      mensaje: "Error de prueba.",
      errores,
    }),
    {
      status: estado,
      headers: {
        "Content-Type": "application/json",
      },
    },
  );
}

async function simularFetch<T>(
  ejecutar: () => Promise<T>,
  responder: () => Response | Promise<Response> = () => respuestaExitosa(),
) {
  const fetchOriginal = globalThis.fetch;

  const solicitudes: SolicitudCapturada[] = [];

  globalThis.fetch = async (entrada, opciones) => {
    solicitudes.push({
      url: String(entrada),
      opciones: opciones ?? {},
    });

    return responder();
  };

  try {
    const resultado = await ejecutar();

    return {
      resultado,
      solicitudes,
    };
  } finally {
    globalThis.fetch = fetchOriginal;
  }
}

// =====================================================
// 3. FUNCIONES DE COMPROBACION
// =====================================================

async function comprobarGET(
  ejecutar: () => Promise<unknown>,
  ruta: string,
  parametros: Record<string, string> = {},
) {
  const { solicitudes } = await simularFetch(ejecutar, () =>
    respuestaExitosa([]),
  );

  assert.equal(solicitudes.length, 1);

  const solicitud = solicitudes[0]!;

  const url = new URL(solicitud.url, "http://localhost:4322");

  assert.equal(url.pathname, `${BASE}/${ruta}`);

  assert.deepEqual(Object.fromEntries(url.searchParams), parametros);

  assert.equal(solicitud.opciones.method, "GET");

  assert.equal(solicitud.opciones.body, undefined);
}

async function comprobarPOST(
  ejecutar: () => Promise<unknown>,
  ruta: string,
  cuerpo: object,
) {
  const { solicitudes, resultado } = await simularFetch(ejecutar);

  assert.equal(solicitudes.length, 1);

  const solicitud = solicitudes[0]!;

  assert.equal(solicitud.url, `${BASE}/${ruta}`);

  assert.equal(solicitud.opciones.method, "POST");

  assert.deepEqual(JSON.parse(String(solicitud.opciones.body)), cuerpo);

  assert.deepEqual(resultado, {
    ok: true,
    mensaje: "Operacion correcta.",
    datos: REGISTRO,
  });
}

// =====================================================
// 4. CONSULTAS DE CURSOS
// =====================================================

test("01 - Listar monitoreo de cursos", async () => {
  await comprobarGET(() => cliente.consultarMonitoreoCursos(), "cursos");
});

test("02 - Filtrar cursos por empresa", async () => {
  await comprobarGET(
    () =>
      cliente.consultarMonitoreoCursos({
        empresa_id: ID,
      }),
    "cursos",
    {
      empresa_id: ID,
    },
  );
});

test("03 - Filtrar cursos sin DI asignado", async () => {
  await comprobarGET(
    () =>
      cliente.consultarMonitoreoCursos({
        di_id: null,
      }),
    "cursos",
    {
      di_id: "null",
    },
  );
});

test("04 - Consultar curso por ID", async () => {
  await comprobarGET(() => cliente.consultarMonitoreoCurso(ID), "cursos", {
    id: ID,
  });
});

test("05 - Consultar detalle de curso", async () => {
  await comprobarGET(
    () => cliente.consultarMonitoreoCursoDetalle(ID),
    "cursos",
    {
      id: ID,
      detalle: "true",
    },
  );
});

test("06 - Consultar detalle por curso semestre", async () => {
  await comprobarGET(
    () => cliente.consultarDetallePorCursoSemestre(ID),
    "cursos",
    {
      curso_semestre_id: ID,
      detalle: "true",
    },
  );
});

// =====================================================
// 5. UNIDADES ACADEMICAS
// =====================================================

test("07 - Consultar unidades activas", async () => {
  await comprobarGET(
    () => cliente.consultarUnidadesMonitoreo(ID, true),
    "unidades",
    {
      monitoreo_curso_id: ID,
      activo: "true",
    },
  );
});

test("08 - Consultar unidades inactivas", async () => {
  await comprobarGET(
    () => cliente.consultarUnidadesMonitoreo(ID, false),
    "unidades",
    {
      monitoreo_curso_id: ID,
      activo: "false",
    },
  );
});

test("09 - Registrar unidad", async () => {
  const datos = {
    monitoreo_curso_id: ID,
    numero: 1,
    nombre: "Unidad TEST",
  };

  await comprobarPOST(
    () => cliente.registrarUnidadMonitoreo(datos),
    "unidades",
    {
      accion: "crear",
      datos,
    },
  );
});

test("10 - Actualizar unidad", async () => {
  const datos = {
    nombre: "Unidad actualizada",
  };

  await comprobarPOST(
    () => cliente.guardarUnidadMonitoreo(REGISTRO, datos),
    "unidades",
    {
      accion: "actualizar",
      ...REGISTRO,
      datos,
    },
  );
});

test("11 - Desactivar unidad", async () => {
  await comprobarPOST(
    () => cliente.cambiarVigenciaUnidadMonitoreo(REGISTRO, false),
    "unidades",
    {
      accion: "cambiar_estado",
      ...REGISTRO,
      activo: false,
    },
  );
});

// =====================================================
// 6. SESIONES ACADEMICAS
// =====================================================

test("12 - Consultar sesiones por curso", async () => {
  await comprobarGET(() => cliente.consultarSesionesMonitoreo(ID), "sesiones", {
    monitoreo_curso_id: ID,
  });
});

test("13 - Consultar sesiones por unidad", async () => {
  await comprobarGET(() => cliente.consultarSesionesPorUnidad(ID), "sesiones", {
    unidad_id: ID,
  });
});

test("14 - Filtrar sesiones de evaluacion", async () => {
  await comprobarGET(
    () =>
      cliente.consultarSesionesMonitoreo(ID, {
        tipo_sesion: "evaluacion",
        activo: true,
      }),
    "sesiones",
    {
      monitoreo_curso_id: ID,
      tipo_sesion: "evaluacion",
      activo: "true",
    },
  );
});

test("15 - Registrar sesion", async () => {
  const datos = {
    monitoreo_curso_id: ID,
    unidad_id: ID2,
    numero: 17,
    tipo_sesion: "recursos" as const,
  };

  await comprobarPOST(
    () => cliente.registrarSesionMonitoreo(datos),
    "sesiones",
    {
      accion: "crear",
      datos,
    },
  );
});

test("16 - Actualizar sesion", async () => {
  const datos = {
    nombre: "Sesion actualizada",
  };

  await comprobarPOST(
    () => cliente.guardarSesionMonitoreo(REGISTRO, datos),
    "sesiones",
    {
      accion: "actualizar",
      ...REGISTRO,
      datos,
    },
  );
});

test("17 - Desactivar sesion", async () => {
  await comprobarPOST(
    () => cliente.cambiarVigenciaSesionMonitoreo(REGISTRO, false),
    "sesiones",
    {
      accion: "cambiar_estado",
      ...REGISTRO,
      activo: false,
    },
  );
});

// =====================================================
// 7. RECURSOS Y DISENADORES
// =====================================================

test("18 - Consultar catalogos activos", async () => {
  await comprobarGET(() => cliente.consultarCatalogosRecursos(), "recursos", {
    catalogos: "true",
    activo: "true",
  });
});

test("19 - Consultar catalogos inactivos", async () => {
  await comprobarGET(
    () => cliente.consultarCatalogosRecursos(false),
    "recursos",
    {
      catalogos: "true",
      activo: "false",
    },
  );
});

test("20 - Consultar recursos por sesion", async () => {
  await comprobarGET(
    () =>
      cliente.consultarRecursosMonitoreo({
        sesion_id: ID,
      }),
    "recursos",
    {
      sesion_id: ID,
    },
  );
});

test("21 - Consultar detalle de recursos sin disenador", async () => {
  await comprobarGET(
    () =>
      cliente.consultarRecursosMonitoreoDetalle({
        sesion_id: ID,
        disenador_id: null,
        activo: true,
      }),
    "recursos",
    {
      sesion_id: ID,
      disenador_id: "null",
      activo: "true",
      detalle: "true",
    },
  );
});

test("22 - Registrar recurso", async () => {
  const datos = {
    curso_semestre_id: ID,
    sesion_id: ID2,
    tipo_recurso_id: ID3,
    nombre: "Ebook TEST",
    estado_recurso_id: ID,
  };

  await comprobarPOST(
    () => cliente.registrarRecursoMonitoreo(datos),
    "recursos",
    {
      accion: "crear",
      datos,
    },
  );
});

test("23 - Actualizar recurso", async () => {
  const datos = {
    nombre: "Ebook actualizado",
    enlace: null,
  };

  await comprobarPOST(
    () => cliente.guardarRecursoMonitoreo(REGISTRO, datos),
    "recursos",
    {
      accion: "actualizar",
      ...REGISTRO,
      datos,
    },
  );
});

test("24 - Asignar disenador sin enviar tipo personal", async () => {
  await comprobarPOST(
    () => cliente.asignarDisenadorMonitoreo(REGISTRO, ID2, true),
    "recursos",
    {
      accion: "asignar_disenador",
      ...REGISTRO,
      disenador_id: ID2,
      fuera_horario: true,
    },
  );
});

test("25 - Retirar disenador", async () => {
  await comprobarPOST(
    () => cliente.retirarDisenadorMonitoreo(REGISTRO),
    "recursos",
    {
      accion: "retirar_disenador",
      ...REGISTRO,
    },
  );
});

test("26 - Actualizar condicion laboral", async () => {
  await comprobarPOST(
    () => cliente.guardarCondicionLaboralMonitoreo(REGISTRO, false),
    "recursos",
    {
      accion: "actualizar_condicion_laboral",
      ...REGISTRO,
      fuera_horario: false,
    },
  );
});

test("27 - Cambiar estado de produccion", async () => {
  await comprobarPOST(
    () => cliente.cambiarEstadoProduccionMonitoreo(REGISTRO, ID2),
    "recursos",
    {
      accion: "cambiar_estado",
      ...REGISTRO,
      estado_recurso_id: ID2,
    },
  );
});

test("28 - Cambiar vigencia del recurso", async () => {
  await comprobarPOST(
    () => cliente.cambiarVigenciaRecursoMonitoreo(REGISTRO, false),
    "recursos",
    {
      accion: "cambiar_vigencia",
      ...REGISTRO,
      activo: false,
    },
  );
});

// =====================================================
// 8. DESPLIEGUE TI
// =====================================================

test("29 - Consultar responsables TI activos", async () => {
  await comprobarGET(
    () => cliente.consultarCatalogoResponsablesTI(),
    "despliegues",
    {
      catalogos: "true",
      activo: "true",
    },
  );
});

test("30 - Consultar responsables TI inactivos", async () => {
  await comprobarGET(
    () => cliente.consultarCatalogoResponsablesTI(false),
    "despliegues",
    {
      catalogos: "true",
      activo: "false",
    },
  );
});

test("31 - Consultar despliegue por sesion", async () => {
  await comprobarGET(
    () => cliente.consultarDesplieguePorSesion(ID),
    "despliegues",
    {
      sesion_id: ID,
    },
  );
});

test("32 - Consultar avance de sesion", async () => {
  await comprobarGET(
    () => cliente.consultarAvanceSesionMonitoreo(ID),
    "despliegues",
    {
      sesion_id: ID,
      avance: "true",
    },
  );
});

test("33 - Consultar disponibilidad de despliegue", async () => {
  await comprobarGET(
    () => cliente.consultarDisponibilidadDespliegue(ID),
    "despliegues",
    {
      sesion_id: ID,
      disponibilidad: "true",
    },
  );
});

test("34 - Consultar detalle de despliegue", async () => {
  await comprobarGET(
    () => cliente.consultarDetalleDespliegue(ID),
    "despliegues",
    {
      sesion_id: ID,
      detalle: "true",
    },
  );
});

test("35 - Asignar responsable TI", async () => {
  await comprobarPOST(
    () => cliente.asignarResponsableTIMonitoreo(ID, ID2),
    "despliegues",
    {
      accion: "asignar_ti",
      sesion_id: ID,
      responsable_ti_id: ID2,
    },
  );
});

// =====================================================
// 9. IMPLEMENTACION
// =====================================================

test("36 - Implementar recurso individual", async () => {
  await comprobarPOST(
    () => cliente.implementarRecursoMonitoreo(REGISTRO, ID2),
    "implementar",
    {
      accion: "implementar_recurso",
      sesion_id: ID,
      recurso_id: ID2,
      updated_at: VERSION,
    },
  );
});

test("37 - Implementar sesion completa", async () => {
  await comprobarPOST(
    () => cliente.implementarSesionMonitoreo(REGISTRO),
    "implementar",
    {
      accion: "implementar_sesion",
      sesion_id: ID,
      updated_at: VERSION,
    },
  );
});

// =====================================================
// 10. INFORMACION LMS
// =====================================================

test("38 - Consultar LMS por ID", async () => {
  await comprobarGET(() => cliente.consultarMonitoreoLMS(ID), "lms", {
    id: ID,
  });
});

test("39 - Consultar LMS por curso semestre", async () => {
  await comprobarGET(() => cliente.consultarLMSPorCursoSemestre(ID), "lms", {
    curso_semestre_id: ID,
  });
});

test("40 - Consultar resumen LMS", async () => {
  await comprobarGET(() => cliente.consultarResumenLMS(ID), "lms", {
    curso_semestre_id: ID,
    resumen: "true",
  });
});

test("41 - Registrar informacion LMS", async () => {
  const datos = {
    curso_semestre_id: ID,
    ciclo_lms: "2027-I",
  };

  await comprobarPOST(() => cliente.registrarMonitoreoLMS(datos), "lms", {
    accion: "crear",
    datos,
  });
});

test("42 - Actualizar informacion LMS", async () => {
  const datos = {
    observacion_lms: null,
  };

  await comprobarPOST(
    () => cliente.guardarMonitoreoLMS(REGISTRO, datos),
    "lms",
    {
      accion: "actualizar",
      ...REGISTRO,
      datos,
    },
  );
});

// =====================================================
// 11. TRANSPORTE Y RESPUESTAS
// =====================================================

test("43 - Conservar credenciales same-origin", async () => {
  const { solicitudes } = await simularFetch(() =>
    cliente.consultarMonitoreoCursos(),
  );

  assert.equal(solicitudes[0]!.opciones.credentials, "same-origin");
});

test("44 - Deshabilitar cache HTTP", async () => {
  const { solicitudes } = await simularFetch(() =>
    cliente.consultarMonitoreoCursos(),
  );

  assert.equal(solicitudes[0]!.opciones.cache, "no-store");
});

test("45 - Bloquear redirecciones", async () => {
  const { solicitudes } = await simularFetch(() =>
    cliente.consultarMonitoreoCursos(),
  );

  assert.equal(solicitudes[0]!.opciones.redirect, "error");
});

test("46 - Enviar cabeceras JSON correctas", async () => {
  const { solicitudes } = await simularFetch(() =>
    cliente.registrarMonitoreoCurso({
      curso_semestre_id: ID,
    }),
  );

  const headers = new Headers(solicitudes[0]!.opciones.headers);

  assert.equal(headers.get("Content-Type"), "application/json");

  assert.equal(headers.get("Accept"), "application/json");

  assert.equal(headers.has("Authorization"), false);
});

test("47 - Conservar AbortSignal", async () => {
  const controlador = new AbortController();

  const { solicitudes } = await simularFetch(() =>
    cliente.consultarMonitoreoCursos({}, controlador.signal),
  );

  assert.equal(solicitudes[0]!.opciones.signal, controlador.signal);
});

test("48 - Conservar version con microsegundos", async () => {
  const { solicitudes } = await simularFetch(() =>
    cliente.guardarMonitoreoCurso(REGISTRO, {
      observacion_monitoreo: "TEST",
    }),
  );

  const cuerpo = JSON.parse(String(solicitudes[0]!.opciones.body));

  assert.equal(cuerpo.updated_at, VERSION);
});

test("49 - Conservar respuesta nula", async () => {
  const { resultado } = await simularFetch(
    () => cliente.consultarMonitoreoPorCursoSemestre(ID),
    () => respuestaExitosa(null),
  );

  assert.equal(resultado, null);
});

test("50 - Conservar lista vacia", async () => {
  const { resultado } = await simularFetch(
    () => cliente.consultarMonitoreoCursos(),
    () => respuestaExitosa([]),
  );

  assert.deepEqual(resultado, []);
});

test("51 - Aceptar creacion HTTP 201", async () => {
  const { resultado } = await simularFetch(
    () =>
      cliente.registrarMonitoreoCurso({
        curso_semestre_id: ID,
      }),
    () => respuestaExitosa(REGISTRO, 201),
  );

  assert.equal(resultado.ok, true);
  assert.equal(resultado.datos.id, ID);
});

test("52 - Identificar conflicto de concurrencia", async () => {
  await assert.rejects(
    () =>
      simularFetch(
        () => cliente.consultarMonitoreoCurso(ID),
        () => respuestaError(409, "CONFLICTO_CONCURRENCIA"),
      ),
    (error: unknown) => {
      assert.ok(error instanceof cliente.ErrorClienteMonitoreo);

      assert.equal(error.estadoHTTP, 409);

      assert.equal(error.esConflictoConcurrencia, true);

      assert.equal(error.esConflictoIntegridad, false);

      return true;
    },
  );
});

test("53 - Diferenciar conflicto de integridad", async () => {
  await assert.rejects(
    () =>
      simularFetch(
        () => cliente.consultarMonitoreoCurso(ID),
        () => respuestaError(409, "RECURSO_IMPLEMENTADO_PROTEGIDO"),
      ),
    (error: unknown) => {
      assert.ok(error instanceof cliente.ErrorClienteMonitoreo);

      assert.equal(error.esConflictoIntegridad, true);

      assert.equal(error.esConflictoConcurrencia, false);

      return true;
    },
  );
});

test("54 - Identificar acceso denegado", async () => {
  await assert.rejects(
    () =>
      simularFetch(
        () => cliente.consultarMonitoreoCursos(),
        () => respuestaError(403, "ACCESO_NO_DISPONIBLE"),
      ),
    (error: unknown) => {
      assert.ok(error instanceof cliente.ErrorClienteMonitoreo);

      assert.equal(error.esAccesoDenegado, true);

      return true;
    },
  );
});

test("55 - Conservar errores de campos", async () => {
  await assert.rejects(
    () =>
      simularFetch(
        () => cliente.consultarMonitoreoCursos(),
        () =>
          respuestaError(400, "DATOS_INVALIDOS", {
            nombre: "Campo obligatorio.",
          }),
      ),
    (error: unknown) => {
      assert.ok(error instanceof cliente.ErrorClienteMonitoreo);

      assert.equal(error.esErrorValidacion, true);

      assert.equal(error.errores.nombre, "Campo obligatorio.");

      return true;
    },
  );
});

test("56 - Rechazar respuesta no JSON", async () => {
  await assert.rejects(
    () =>
      simularFetch(
        () => cliente.consultarMonitoreoCursos(),
        () => new Response("Error HTML"),
      ),
    {
      codigo: "RESPUESTA_NO_JSON",
    },
  );
});

test("57 - Rechazar respuesta JSON incompleta", async () => {
  await assert.rejects(
    () =>
      simularFetch(
        () => cliente.consultarMonitoreoCursos(),
        () =>
          new Response(
            JSON.stringify({
              ok: true,
              mensaje: "Sin datos",
            }),
          ),
      ),
    {
      codigo: "RESPUESTA_INVALIDA",
    },
  );
});

test("58 - Identificar error de conexion", async () => {
  await assert.rejects(
    () =>
      simularFetch(
        () => cliente.consultarMonitoreoCursos(),
        () => {
          throw new TypeError("Failed to fetch");
        },
      ),
    (error: unknown) => {
      assert.ok(error instanceof cliente.ErrorClienteMonitoreo);

      assert.equal(error.esErrorConexion, true);

      assert.equal(error.estadoHTTP, 0);

      return true;
    },
  );
});

test("59 - Conservar cancelacion de consulta", async () => {
  const controlador = new AbortController();

  controlador.abort();

  await assert.rejects(
    () =>
      simularFetch(
        () => cliente.consultarMonitoreoCursos({}, controlador.signal),
        () => {
          throw new DOMException("Consulta cancelada", "AbortError");
        },
      ),
    {
      name: "AbortError",
    },
  );
});

test("60 - No reintentar automaticamente una escritura", async () => {
  let intentos = 0;

  await assert.rejects(
    () =>
      simularFetch(
        () =>
          cliente.guardarMonitoreoCurso(REGISTRO, {
            observacion_monitoreo: "TEST",
          }),
        () => {
          intentos++;

          throw new TypeError("Conexion interrumpida");
        },
      ),
    {
      codigo: "ERROR_CONEXION",
    },
  );

  assert.equal(intentos, 1);
});

// =====================================================
// CONSULTAS MATRICIALES POR CICLO CURRICULAR
// ETAPA 34
// =====================================================

test("61 - Consultar matriz con filtro de ciclo", async () => {
  await comprobarGET(
    () =>
      cliente.consultarMonitoreoMatricial({
        semestre_id: ID,
        facultad_id: ID2,
        escuela_id: ID3,
        ciclo: "2",
        curso_semestre_id: "",
        pagina: 1,
      }),
    "matricial",
    {
      semestre_id: ID,
      facultad_id: ID2,
      escuela_id: ID3,
      ciclo: "2",
      pagina: "1",
    },
  );
});

test("62 - Consultar matriz sin filtro de ciclo", async () => {
  await comprobarGET(
    () =>
      cliente.consultarMonitoreoMatricial({
        semestre_id: ID,
        facultad_id: "",
        escuela_id: "",
        ciclo: "",
        curso_semestre_id: "",
      }),
    "matricial",
    {
      semestre_id: ID,
      pagina: "1",
    },
  );
});

test("ETAPA 38 - Enviar búsqueda de curso y conservar filtros matriciales", async () => {
  await comprobarGET(
    () => cliente.consultarMonitoreoMatricial({
      semestre_id: ID,
      facultad_id: ID2,
      escuela_id: ID3,
      ciclo: "2",
      curso_semestre_id: "",
      busqueda: "Gestión académica",
      pagina: 2,
    }),
    "matricial",
    {
      semestre_id: ID,
      facultad_id: ID2,
      escuela_id: ID3,
      ciclo: "2",
      busqueda: "Gestión académica",
      pagina: "2",
    },
  );
});

test("ETAPA 38 - Guardar enlace de recursos con la versión del curso", async () => {
  const datos = { recursos_url: "https://example.org/recursos" };
  await comprobarPOST(
    () => cliente.guardarMonitoreoCurso(REGISTRO, datos),
    "cursos",
    { accion: "actualizar", id: ID, updated_at: VERSION, datos },
  );
});
