// =====================================================
// SIMRA - MONITOREO ACADEMICO
// ETAPA 31.4.3.4 - INTEGRACION DEL CLIENTE API
// EXCLUSIVAMENTE SIMRA-TEST
// PUERTO 4322
// OPERACIONES DE SOLO LECTURA
// =====================================================

import test from "node:test";
import assert from "node:assert/strict";

import * as cliente from "../src/lib/monitoreo-api.ts";

// =====================================================
// 1. CONFIGURACION
// =====================================================

const BASE_URL = "http://localhost:4322";

const ID_CURSO = "039f772a-2322-4fd2-a8e4-65650c2682d7";

const ID_CURSO_AUTO_MONITOREO = "13ff6548-5f22-4070-a66e-767a31d07761";

const ID_TI = "f53f0e0b-6b03-423f-be0a-be1d65e22224";

const MARCA = "INTEGRACION SIMRA-TEST 051";

// =====================================================
// 2. ADAPTADOR HTTP PARA NODE.JS
// =====================================================

// El cliente utiliza rutas relativas porque fue
// desarrollado para ejecutarse en el navegador.
//
// En Node.js necesitamos convertirlas en URLs absolutas.
//
// Este adaptador impide realizar escrituras y restringe
// todas las solicitudes al servidor local SIMRA-TEST.

const fetchOriginal = globalThis.fetch;

function habilitarTransporteTEST() {
  globalThis.fetch = async (entrada, opciones = {}) => {
    const ruta = String(entrada);

    assert.ok(ruta.startsWith("/api/monitoreo/"), "Ruta API no autorizada.");

    const url = new URL(ruta, BASE_URL);

    assert.equal(url.origin, BASE_URL, "Entorno no autorizado.");

    assert.equal(
      (opciones.method ?? "GET").toUpperCase(),
      "GET",
      "Las pruebas solo permiten consultas de lectura.",
    );

    assert.equal(
      opciones.body,
      undefined,
      "No se permite enviar datos de escritura.",
    );

    const signal = opciones.signal
      ? AbortSignal.any([opciones.signal, AbortSignal.timeout(30000)])
      : AbortSignal.timeout(30000);

    return fetchOriginal(url, {
      ...opciones,
      signal,
      redirect: "error",
    });
  };
}

// =====================================================
// 3. FUNCIONES AUXILIARES
// =====================================================

function comprobarVersion(registro) {
  assert.equal(typeof registro.updated_at, "string");

  assert.match(
    registro.updated_at,
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/,
  );
}

function comprobarErrorHTTP(estado, codigo) {
  return (error) => {
    assert.ok(error instanceof cliente.ErrorClienteMonitoreo);

    assert.equal(error.estadoHTTP, estado);
    assert.equal(error.codigo, codigo);

    return true;
  };
}

// =====================================================
// 4. EJECUCION SECUENCIAL
// =====================================================

test("Cliente API real SIMRA-TEST", async (t) => {
  habilitarTransporteTEST();

  t.after(() => {
    globalThis.fetch = fetchOriginal;
  });

  async function paso(nombre, ejecutar) {
    let completado = false;

    await t.test(nombre, async () => {
      await ejecutar();
      completado = true;
    });

    if (!completado) {
      throw new Error(`Integracion detenida: ${nombre}`);
    }
  }

  let curso;
  let estructura;
  let unidad;
  let sesion;
  let evaluacion;
  let recurso;
  let despliegue;
  let lms;

  // ===================================================
  // 5. MONITOREO DE CURSOS
  // ===================================================

  await paso("01 - Consultar listado real de monitoreo", async () => {
    const registros = await cliente.consultarMonitoreoCursos();

    assert.ok(Array.isArray(registros));

    curso = registros.find((r) => r.curso_semestre_id === ID_CURSO);

    assert.ok(curso);

    assert.ok(curso.observacion_monitoreo?.startsWith(MARCA));

    comprobarVersion(curso);
  });

  await paso("02 - Consultar monitoreo individual", async () => {
    const r = await cliente.consultarMonitoreoCurso(curso.id);

    assert.equal(r.id, curso.id);

    assert.equal(r.curso_semestre_id, ID_CURSO);

    assert.equal(r.updated_at, curso.updated_at);
  });

  await paso("03 - Consultar detalle por curso semestre", async () => {
    estructura = await cliente.consultarDetallePorCursoSemestre(ID_CURSO);

    assert.ok(estructura);

    assert.equal(estructura.id, curso.id);

    assert.equal(estructura.unidades.length, 2);

    assert.ok(estructura.lms);

    comprobarVersion(estructura);
  });

  await paso("04 - Consultar curso con monitoreo automático", async () => {
    const r = await cliente.consultarMonitoreoPorCursoSemestre(
      ID_CURSO_AUTO_MONITOREO,
    );

    assert.ok(r);
    assert.equal(r.curso_semestre_id, ID_CURSO_AUTO_MONITOREO);
    comprobarVersion(r);
  });

  await paso("05 - Filtrar cursos por empresa", async () => {
    assert.ok(curso.empresa_id);

    const registros = await cliente.consultarMonitoreoCursos({
      empresa_id: curso.empresa_id,
    });

    assert.ok(registros.some((r) => r.id === curso.id));

    assert.ok(registros.every((r) => r.empresa_id === curso.empresa_id));
  });

  // ===================================================
  // 6. UNIDADES ACADEMICAS
  // ===================================================

  await paso("06 - Consultar unidades del curso", async () => {
    const registros = await cliente.consultarUnidadesMonitoreo(curso.id);

    assert.deepEqual(
      registros.map((r) => r.numero),
      [1, 2],
    );

    unidad = registros[0];

    comprobarVersion(unidad);
  });

  await paso("07 - Consultar unidades activas", async () => {
    const registros = await cliente.consultarUnidadesMonitoreo(curso.id, true);

    assert.equal(registros.length, 2);

    assert.ok(registros.every((r) => r.activo));
  });

  await paso("08 - Consultar unidad individual", async () => {
    const r = await cliente.consultarUnidadMonitoreo(unidad.id);

    assert.equal(r.id, unidad.id);

    assert.equal(r.monitoreo_curso_id, curso.id);
  });

  // ===================================================
  // 7. SESIONES ACADEMICAS
  // ===================================================

  await paso("09 - Consultar sesiones del curso", async () => {
    const registros = await cliente.consultarSesionesMonitoreo(curso.id);

    assert.equal(registros.length, 3);

    sesion = registros.find((r) => r.numero === 1);

    evaluacion = registros.find((r) => r.tipo_sesion === "evaluacion");

    assert.ok(sesion);
    assert.ok(evaluacion);

    comprobarVersion(sesion);
  });

  await paso("10 - Consultar sesiones por unidad", async () => {
    const registros = await cliente.consultarSesionesPorUnidad(unidad.id);

    assert.equal(registros.length, 2);

    assert.ok(registros.every((r) => r.unidad_id === unidad.id));
  });

  await paso("11 - Filtrar sesiones de evaluacion", async () => {
    const registros = await cliente.consultarSesionesMonitoreo(curso.id, {
      tipo_sesion: "evaluacion",
      activo: true,
    });

    assert.equal(registros.length, 1);

    assert.equal(registros[0].id, evaluacion.id);
  });

  await paso("12 - Consultar sesion individual", async () => {
    const r = await cliente.consultarSesionMonitoreo(sesion.id);

    assert.equal(r.id, sesion.id);

    assert.equal(r.tipo_sesion, "recursos");

    comprobarVersion(r);
  });

  // ===================================================
  // 8. RECURSOS Y CATALOGOS
  // ===================================================

  await paso("13 - Consultar catalogos activos", async () => {
    const r = await cliente.consultarCatalogosRecursos();

    assert.equal(r.disenadores.length, 2);
    assert.equal(r.tipos_recurso.length, 4);
    assert.equal(r.estados_recurso.length, 8);

    assert.ok(r.disenadores.every((d) => d.activo));

    assert.ok(r.tipos_recurso.every((d) => d.activo));

    assert.ok(r.estados_recurso.every((d) => d.activo));
  });

  await paso("14 - Consultar catalogos inactivos", async () => {
    const r = await cliente.consultarCatalogosRecursos(false);

    assert.equal(r.disenadores.length, 0);
    assert.equal(r.tipos_recurso.length, 1);
    assert.equal(r.estados_recurso.length, 1);

    assert.ok(r.tipos_recurso.every((d) => !d.activo));

    assert.ok(r.estados_recurso.every((d) => !d.activo));
  });

  await paso("15 - Consultar recursos de sesion", async () => {
    const registros = await cliente.consultarRecursosMonitoreo({
      sesion_id: sesion.id,
      activo: true,
    });

    assert.equal(registros.length, 2);

    recurso = registros.find((r) => r.nombre === "Ebook - TEST");

    assert.ok(recurso);

    comprobarVersion(recurso);
  });

  await paso("16 - Consultar detalle de recursos", async () => {
    const registros = await cliente.consultarRecursosMonitoreoDetalle({
      sesion_id: sesion.id,
    });

    assert.equal(registros.length, 2);

    for (const r of registros) {
      assert.ok(r.disenador);
      assert.ok(r.tipo_recurso);
      assert.ok(r.estado_recurso);

      assert.equal(r.estado_recurso.codigo, "implementado");

      assert.ok(r.fecha_implementacion);

      assert.equal(typeof r.fuera_horario, "boolean");

      comprobarVersion(r);
    }

    assert.deepEqual(registros.map((r) => r.tipo_personal).sort(), [
      "Externo",
      "Interno",
    ]);
  });

  await paso("17 - Consultar recurso individual", async () => {
    const r = await cliente.consultarRecursoMonitoreo(recurso.id);

    assert.equal(r.id, recurso.id);

    assert.equal(r.tipo_personal, "Interno");

    assert.equal(r.fuera_horario, true);

    assert.ok(r.fecha_implementacion);
  });

  // ===================================================
  // 9. DESPLIEGUE TI
  // ===================================================

  await paso("18 - Consultar responsables TI activos", async () => {
    const registros = await cliente.consultarCatalogoResponsablesTI();

    assert.equal(registros.length, 1);

    assert.equal(registros[0].id, ID_TI);

    assert.equal(registros[0].activo, true);
  });

  await paso("19 - Consultar despliegue de sesion", async () => {
    despliegue = await cliente.consultarDesplieguePorSesion(sesion.id);

    assert.ok(despliegue);

    assert.equal(despliegue.responsable_ti_id, ID_TI);

    assert.ok(despliegue.fecha_asignacion);
  });

  await paso("20 - Consultar despliegue individual", async () => {
    const r = await cliente.consultarDespliegueMonitoreo(despliegue.id);

    assert.equal(r.id, despliegue.id);

    assert.equal(r.sesion_id, sesion.id);
  });

  await paso("21 - Consultar avance de sesion", async () => {
    const r = await cliente.consultarAvanceSesionMonitoreo(sesion.id);

    assert.equal(r.recursos_activos, 2);
    assert.equal(r.recursos_aprobados, 0);
    assert.equal(r.recursos_implementados, 2);

    assert.equal(r.estado_despliegue, "finalizado");

    comprobarVersion(r);
  });

  await paso("22 - Consultar disponibilidad de despliegue", async () => {
    const r = await cliente.consultarDisponibilidadDespliegue(sesion.id);

    assert.equal(r.recursos_pendientes, 0);

    assert.equal(r.puede_asignar_ti, false);

    assert.equal(r.puede_implementar_individual, false);

    assert.equal(r.puede_implementar_sesion, false);
  });

  // ===================================================
  // 10. INFORMACION LMS
  // ===================================================

  await paso("23 - Consultar LMS por curso semestre", async () => {
    lms = await cliente.consultarLMSPorCursoSemestre(ID_CURSO);

    assert.ok(lms);

    assert.equal(lms.curso_semestre_id, ID_CURSO);

    assert.equal(lms.ciclo_lms, "2027-I");

    comprobarVersion(lms);
  });

  await paso("24 - Consultar registro LMS individual", async () => {
    const r = await cliente.consultarMonitoreoLMS(lms.id);

    assert.deepEqual(r, lms);
  });

  await paso("25 - Consultar resumen LMS", async () => {
    const r = await cliente.consultarResumenLMS(ID_CURSO);

    assert.equal(r.tiene_registro, true);
    assert.equal(r.tiene_programa_curricular, true);
    assert.equal(r.tiene_planificacion_base, true);
    assert.equal(r.tiene_ciclo_lms, true);
    assert.equal(r.tiene_observacion_despliegue, true);
    assert.equal(r.tiene_observacion_lms, true);
  });

  // ===================================================
  // 11. ERRORES REALES
  // ===================================================

  await paso("26 - Identificar UUID invalido", async () => {
    await assert.rejects(
      () => cliente.consultarMonitoreoCurso("123"),
      comprobarErrorHTTP(400, "ID_INVALIDO"),
    );
  });

  await paso("27 - Identificar filtro no permitido", async () => {
    await assert.rejects(
      () => cliente.consultarRecursosMonitoreo({}),
      comprobarErrorHTTP(400, "FILTRO_INVALIDO"),
    );
  });

  await paso("28 - Cancelar consulta real", async () => {
    const controlador = new AbortController();

    controlador.abort();

    await assert.rejects(
      () => cliente.consultarMonitoreoCursos({}, controlador.signal),
      {
        name: "AbortError",
      },
    );
  });

  console.log("INTEGRACION CLIENTE SIMRA-TEST CONFORME");

  console.log("No se realizaron operaciones de escritura.");
});
