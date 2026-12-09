// =====================================================
// SIMRA - MONITOREO ACADEMICO
// ETAPA 31.3.10.5 - CONCURRENCIA Y VERSIONES
// EXCLUSIVAMENTE SIMRA-TEST
// PUERTO 4322
// =====================================================

import test from "node:test";
import assert from "node:assert/strict";

// =====================================================
// 1. CONFIGURACION
// =====================================================

const BASE_URL = "http://localhost:4322";

const ORIGEN = new URL(BASE_URL).origin;

const API = `${BASE_URL}/api/monitoreo`;

const ID_CURSO = "039f772a-2322-4fd2-a8e4-65650c2682d7";

const VERSION_ANTERIOR = "2000-01-01T00:00:00.000001+00:00";

const MARCA = "INTEGRACION SIMRA-TEST 051";

// =====================================================
// 2. FUNCIONES AUXILIARES
// =====================================================

async function solicitar(ruta, cuerpo) {
  const opciones = {
    redirect: "manual",
    signal: AbortSignal.timeout(30000),
  };

  if (cuerpo !== undefined) {
    opciones.method = "POST";

    opciones.headers = {
      Origin: ORIGEN,
      "Content-Type": "application/json",
    };

    opciones.body = JSON.stringify(cuerpo);
  }

  const respuesta = await fetch(`${API}/${ruta}`, opciones);

  const texto = await respuesta.text();

  let datos;

  try {
    datos = JSON.parse(texto);
  } catch {
    throw new Error(`Respuesta no JSON: ${ruta} HTTP ${respuesta.status}`);
  }

  return {
    estado: respuesta.status,
    cuerpo: datos,
  };
}

async function exito(ruta, cuerpo) {
  const r = await solicitar(ruta, cuerpo);

  assert.equal(r.estado, 200, JSON.stringify(r.cuerpo));

  assert.equal(r.cuerpo.ok, true, JSON.stringify(r.cuerpo));

  return r.cuerpo.datos;
}

function comprobarConflicto(r) {
  assert.equal(r.estado, 409, JSON.stringify(r.cuerpo));

  assert.equal(r.cuerpo.ok, false);

  assert.equal(r.cuerpo.codigo, "CONFLICTO_CONCURRENCIA");
}

async function obtener(ruta, id) {
  return exito(`${ruta}?id=${id}`);
}

async function actualizar(ruta, registro, datos) {
  return exito(ruta, {
    accion: "actualizar",
    id: registro.id,
    updated_at: registro.updated_at,
    datos,
  });
}

async function comprobarVersionAnterior(ruta, registro, datos) {
  const anterior = await obtener(ruta, registro.id);

  const r = await solicitar(ruta, {
    accion: "actualizar",
    id: registro.id,
    updated_at: VERSION_ANTERIOR,
    datos,
  });

  comprobarConflicto(r);

  const posterior = await obtener(ruta, registro.id);

  assert.deepEqual(
    posterior,
    anterior,
    "La solicitud rechazada modifico el registro.",
  );
}

// =====================================================
// 3. COMPROBAR ESCRITURAS CONCURRENTES
// =====================================================

async function comprobarConcurrencia(ruta, id, campo) {
  const original = await obtener(ruta, id);

  const valorOriginal = original[campo];

  const marcaA = `${MARCA} - CONCURRENCIA A`;

  const marcaB = `${MARCA} - CONCURRENCIA B`;

  try {
    const solicitudes = [
      {
        accion: "actualizar",
        id,
        updated_at: original.updated_at,
        datos: {
          [campo]: marcaA,
        },
      },
      {
        accion: "actualizar",
        id,
        updated_at: original.updated_at,
        datos: {
          [campo]: marcaB,
        },
      },
    ];

    const resultados = await Promise.allSettled(
      solicitudes.map((solicitud) => solicitar(ruta, solicitud)),
    );

    const fallosTransporte = resultados.filter((r) => r.status === "rejected");

    assert.equal(
      fallosTransporte.length,
      0,
      "Fallo de transporte durante la concurrencia.",
    );

    const respuestas = resultados.map((r) => r.value);

    assert.deepEqual(
      respuestas.map((r) => r.estado).sort((a, b) => a - b),
      [200, 409],
    );

    const aceptada = respuestas.find((r) => r.estado === 200);

    const rechazada = respuestas.find((r) => r.estado === 409);

    assert.equal(aceptada.cuerpo.ok, true);

    comprobarConflicto(rechazada);

    const actual = await obtener(ruta, id);

    assert.equal(actual[campo], aceptada.cuerpo.datos[campo]);

    assert.notEqual(actual.updated_at, original.updated_at);

    assert.ok([marcaA, marcaB].includes(actual[campo]));
  } finally {
    // Restaurar el contenido original.
    // No restaurar manualmente updated_at.

    const actual = await obtener(ruta, id);

    if ([marcaA, marcaB].includes(actual[campo])) {
      const restaurado = await actualizar(ruta, actual, {
        [campo]: valorOriginal,
      });

      assert.equal(restaurado[campo], valorOriginal);
    } else {
      assert.equal(
        actual[campo],
        valorOriginal,
        "Se detecto una modificacion externa.",
      );
    }
  }
}

// =====================================================
// 4. EJECUCION SECUENCIAL
// =====================================================

test("Concurrencia SIMRA-TEST", async (t) => {
  async function paso(nombre, ejecutar) {
    let completado = false;

    await t.test(nombre, async () => {
      await ejecutar();
      completado = true;
    });

    if (!completado) {
      throw new Error(`Pruebas detenidas: ${nombre}`);
    }
  }

  let curso;
  let unidad;
  let sesion;
  let recurso;
  let lms;
  let estructura;

  // =================================================
  // 5. VERIFICACIONES PREVIAS
  // =================================================

  await paso("01 - Verificar escenario ficticio", async () => {
    estructura = await exito(
      `cursos?curso_semestre_id=${ID_CURSO}&detalle=true`,
    );

    assert.ok(estructura);

    assert.equal(estructura.curso_semestre_id, ID_CURSO);

    assert.ok(estructura.observacion_monitoreo?.startsWith(MARCA));

    assert.equal(estructura.unidades.length, 2);

    curso = estructura;

    unidad = estructura.unidades.find((u) => u.numero === 1);

    assert.ok(unidad);

    sesion = unidad.sesiones.find((s) => s.numero === 1);

    assert.ok(sesion);

    assert.equal(sesion.recursos.length, 2);

    assert.equal(sesion.avance.estado_despliegue, "finalizado");

    recurso = sesion.recursos.find((r) => r.nombre === "Ebook - TEST");

    assert.ok(recurso);

    lms = estructura.lms;

    assert.ok(lms);
  });

  // =================================================
  // 6. VERSIONES DESACTUALIZADAS
  // =================================================

  await paso("02 - Rechazar version anterior del curso", async () => {
    await comprobarVersionAnterior("cursos", curso, {
      observacion_monitoreo: "NO DEBE GUARDARSE",
    });
  });

  await paso("03 - Rechazar version anterior de unidad", async () => {
    await comprobarVersionAnterior("unidades", unidad, {
      nombre: "NO DEBE GUARDARSE",
    });
  });

  await paso("04 - Rechazar version anterior de sesion", async () => {
    await comprobarVersionAnterior("sesiones", sesion, {
      nombre: "NO DEBE GUARDARSE",
    });
  });

  await paso("05 - Rechazar version anterior de recurso", async () => {
    await comprobarVersionAnterior("recursos", recurso, {
      nombre: "NO DEBE GUARDARSE",
    });
  });

  await paso("06 - Rechazar version anterior de LMS", async () => {
    await comprobarVersionAnterior("lms", lms, {
      observacion_lms: "NO DEBE GUARDARSE",
    });
  });

  // =================================================
  // 7. SOLICITUDES SIMULTANEAS
  // =================================================

  await paso("07 - Concurrencia de monitoreo de curso", async () => {
    await comprobarConcurrencia("cursos", curso.id, "observacion_monitoreo");
  });

  await paso("08 - Concurrencia de unidades", async () => {
    await comprobarConcurrencia("unidades", unidad.id, "nombre");
  });

  await paso("09 - Concurrencia de sesiones", async () => {
    await comprobarConcurrencia("sesiones", sesion.id, "nombre");
  });

  await paso("10 - Concurrencia de informacion LMS", async () => {
    await comprobarConcurrencia("lms", lms.id, "observacion_lms");
  });

  // =================================================
  // 8. IMPLEMENTACION Y VERSIONES
  // =================================================

  await paso(
    "11 - Rechazar implementacion individual desactualizada",
    async () => {
      const r = await solicitar("implementar", {
        accion: "implementar_recurso",
        sesion_id: sesion.id,
        recurso_id: recurso.id,
        updated_at: VERSION_ANTERIOR,
      });

      comprobarConflicto(r);
    },
  );

  await paso(
    "12 - Rechazar implementacion completa desactualizada",
    async () => {
      const r = await solicitar("implementar", {
        accion: "implementar_sesion",
        sesion_id: sesion.id,
        updated_at: VERSION_ANTERIOR,
      });

      comprobarConflicto(r);
    },
  );

  await paso("13 - Reimplementacion individual sin cambios", async () => {
    const sesionActual = await obtener("sesiones", sesion.id);

    const r = await exito("implementar", {
      accion: "implementar_recurso",
      sesion_id: sesion.id,
      recurso_id: recurso.id,
      updated_at: sesionActual.updated_at,
    });

    assert.equal(r.actualizados, 0);
    assert.equal(r.implementados, 2);
    assert.equal(r.estado, "finalizado");

    assert.equal(r.updated_at, sesionActual.updated_at);
  });

  await paso("14 - Reimplementacion completa sin cambios", async () => {
    const sesionActual = await obtener("sesiones", sesion.id);

    const r = await exito("implementar", {
      accion: "implementar_sesion",
      sesion_id: sesion.id,
      updated_at: sesionActual.updated_at,
    });

    assert.equal(r.actualizados, 0);
    assert.equal(r.implementados, 2);
    assert.equal(r.estado, "finalizado");

    assert.equal(r.updated_at, sesionActual.updated_at);
  });

  // =================================================
  // 9. VERIFICACION DE INTEGRIDAD
  // =================================================

  await paso("15 - Conservar fechas de implementacion", async () => {
    for (const anterior of sesion.recursos) {
      const actual = await obtener("recursos", anterior.id);

      assert.ok(anterior.fecha_implementacion);

      assert.equal(actual.fecha_implementacion, anterior.fecha_implementacion);

      assert.deepEqual(actual, anterior);
    }
  });

  await paso("16 - Conservar estructura academica", async () => {
    const actual = await exito(
      `cursos?curso_semestre_id=${ID_CURSO}&detalle=true`,
    );

    // Las versiones cambian al restaurar
    // los contenidos. El resto debe conservarse.

    function sinVersion(valor) {
      if (Array.isArray(valor)) {
        return valor.map(sinVersion);
      }

      if (valor !== null && typeof valor === "object") {
        return Object.fromEntries(
          Object.entries(valor)
            .filter(([campo]) => campo !== "updated_at")
            .map(([campo, contenido]) => [campo, sinVersion(contenido)]),
        );
      }

      return valor;
    }

    assert.deepEqual(sinVersion(actual), sinVersion(estructura));
  });

  console.log("CONCURRENCIA SIMRA-TEST COMPLETADA");
});
