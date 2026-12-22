// =====================================================
// SIMRA - MONITOREO ACADEMICO
// ETAPA 31.3.10.4 - INTEGRACION DE ESCRITURA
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

const ID = {
  curso: "039f772a-2322-4fd2-a8e4-65650c2682d7",

  empresa: "c816bfd2-36f6-41a0-8214-79acfad5c5f4",

  di: "a1c3d905-0ff1-4f49-99e8-ce287e4d4eeb",

  mdi: "738251a2-9e84-4899-9926-14567deda5b6",

  interno: "4f62cf5b-9e47-436e-9648-d8f363176aad",

  externo: "9f5e6119-42fd-4d59-af42-088e48f35cab",

  ti: "f53f0e0b-6b03-423f-be0a-be1d65e22224",

  ebook: "5b38b14b-d216-44ae-8599-be7530820627",

  ppt: "71024fe5-265b-4809-a0d9-fbd6a8c19ffa",

  pendiente: "33d1f5b0-05dd-4c99-a02b-493da40db16d",

  aprobado: "914254d7-ca50-4ef1-9a39-ba7f7bd848f1",

  implementado: "f710db76-b660-429b-89db-4a579c97ccf0",
};

const MARCA = "INTEGRACION SIMRA-TEST 051";

// =====================================================
// 2. FUNCIONES AUXILIARES
// =====================================================

async function solicitar(ruta, cuerpo = undefined) {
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

async function exito(ruta, cuerpo = undefined, estadoEsperado = 200) {
  const r = await solicitar(ruta, cuerpo);

  assert.equal(r.estado, estadoEsperado, JSON.stringify(r.cuerpo));

  assert.equal(r.cuerpo.ok, true, JSON.stringify(r.cuerpo));

  return r.cuerpo.datos;
}

async function rechazo(ruta, cuerpo, estadoEsperado, codigoEsperado) {
  const r = await solicitar(ruta, cuerpo);

  assert.equal(r.estado, estadoEsperado, JSON.stringify(r.cuerpo));

  assert.equal(r.cuerpo.ok, false);

  assert.equal(r.cuerpo.codigo, codigoEsperado);

  return r.cuerpo;
}

async function crear(ruta, datos) {
  return exito(
    ruta,
    {
      accion: "crear",
      datos,
    },
    201,
  );
}

async function actualizar(ruta, registro, datos) {
  return exito(ruta, {
    accion: "actualizar",
    id: registro.id,
    updated_at: registro.updated_at,
    datos,
  });
}

// =====================================================
// 3. EJECUCION SECUENCIAL
// =====================================================

test("Integracion academica SIMRA-TEST", async (t) => {
  // Evitar continuar despues de un fallo.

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
  let unidad1;
  let unidad2;
  let sesion1;
  let sesion2;
  let sesion3;
  let ebook;
  let ppt;
  let despliegue;
  let lms;

  // =================================================
  // 4. VERIFICACIONES PREVIAS
  // =================================================

  await paso("01 - Verificar monitoreo automático vacío del curso de prueba", async () => {
    const registro = await exito(`cursos?curso_semestre_id=${ID.curso}&detalle=true`);

    assert.ok(registro, "El curso debe tener monitoreo automático (migración 058).");
    assert.equal(registro.curso_semestre_id, ID.curso);
    for (const campo of ["empresa_id", "di_id", "estado_mdi_id", "observacion_monitoreo", "recursos_url"]) {
      assert.equal(registro[campo], null, "El curso ya tiene información: no repetir el script.");
    }
    assert.equal(registro.unidades.length, 0);
    assert.equal(registro.lms, null);
    curso = registro;
  });

  await paso("02 - Verificar curso sin informacion LMS", async () => {
    const registro = await exito(`lms?curso_semestre_id=${ID.curso}`);

    assert.equal(registro, null);
  });

  await paso("03 - Verificar catalogos de recursos", async () => {
    const c = await exito("recursos?catalogos=true");

    assert.ok(
      c.disenadores.some(
        (r) => r.id === ID.interno && r.tipo_personal === "Interno",
      ),
    );

    assert.ok(
      c.disenadores.some(
        (r) => r.id === ID.externo && r.tipo_personal === "Externo",
      ),
    );

    for (const id of [ID.ebook, ID.ppt]) {
      assert.ok(c.tipos_recurso.some((r) => r.id === id));
    }

    for (const id of [ID.pendiente, ID.aprobado, ID.implementado]) {
      assert.ok(c.estados_recurso.some((r) => r.id === id));
    }
  });

  await paso("04 - Verificar responsable TI activo", async () => {
    const registros = await exito("despliegues?catalogos=true");

    assert.ok(registros.some((r) => r.id === ID.ti && r.activo));
  });

  // =================================================
  // 5. MONITOREO DE CURSO
  // =================================================

  await paso("05 - Completar monitoreo automático del curso", async () => {
    curso = await actualizar("cursos", curso, {
      empresa_id: ID.empresa,
      di_id: ID.di,
      estado_mdi_id: ID.mdi,
      observacion_monitoreo: MARCA,
    });

    assert.ok(curso.id);

    assert.equal(curso.curso_semestre_id, ID.curso);

    assert.ok(curso.updated_at);
  });

  await paso("06 - Consultar monitoreo creado", async () => {
    const r = await exito(`cursos?id=${curso.id}`);

    assert.equal(r.id, curso.id);

    assert.equal(r.observacion_monitoreo, MARCA);
  });

  await paso("07 - Impedir monitoreo duplicado", async () => {
    await rechazo(
      "cursos",
      {
        accion: "crear",
        datos: {
          curso_semestre_id: ID.curso,
        },
      },
      409,
      "REGISTRO_DUPLICADO",
    );
  });

  await paso("08 - Actualizar monitoreo", async () => {
    const anterior = curso.updated_at;

    curso = await actualizar("cursos", curso, {
      observacion_monitoreo: `${MARCA} - ACTUALIZADO`,
    });

    assert.notEqual(curso.updated_at, anterior);
  });

  // =================================================
  // 6. UNIDADES ACADEMICAS
  // =================================================

  await paso("09 - Crear unidad 1", async () => {
    unidad1 = await crear("unidades", {
      monitoreo_curso_id: curso.id,
      numero: 1,
      nombre: "Unidad 1 - TEST",
    });

    assert.equal(unidad1.numero, 1);
    assert.equal(unidad1.activo, true);
  });

  await paso("10 - Crear unidad 2", async () => {
    unidad2 = await crear("unidades", {
      monitoreo_curso_id: curso.id,
      numero: 2,
      nombre: "Unidad 2 - TEST",
    });

    assert.equal(unidad2.numero, 2);
  });

  await paso("11 - Consultar unidades ordenadas", async () => {
    const registros = await exito(`unidades?monitoreo_curso_id=${curso.id}`);

    assert.deepEqual(
      registros.map((r) => r.numero),
      [1, 2],
    );
  });

  // =================================================
  // 7. SESIONES ACADEMICAS
  // =================================================

  await paso("12 - Crear sesion de recursos", async () => {
    sesion1 = await crear("sesiones", {
      monitoreo_curso_id: curso.id,
      unidad_id: unidad1.id,
      numero: 1,
      nombre: "Sesion 1 - TEST",
      tipo_sesion: "recursos",
    });

    assert.equal(sesion1.tipo_sesion, "recursos");
  });

  await paso("13 - Crear sesion de evaluacion", async () => {
    sesion2 = await crear("sesiones", {
      monitoreo_curso_id: curso.id,
      unidad_id: unidad1.id,
      numero: 2,
      nombre: "Evaluacion - TEST",
      tipo_sesion: "evaluacion",
    });

    assert.equal(sesion2.tipo_sesion, "evaluacion");
  });

  await paso("14 - Crear sesion en segunda unidad", async () => {
    sesion3 = await crear("sesiones", {
      monitoreo_curso_id: curso.id,
      unidad_id: unidad2.id,
      numero: 3,
      nombre: "Sesion 3 - TEST",
      tipo_sesion: "recursos",
    });

    assert.equal(sesion3.unidad_id, unidad2.id);
  });

  await paso("15 - Consultar sesiones del curso", async () => {
    const registros = await exito(`sesiones?monitoreo_curso_id=${curso.id}`);

    assert.equal(registros.length, 3);
  });

  await paso("16 - Filtrar sesiones de evaluacion", async () => {
    const registros = await exito(
      `sesiones?monitoreo_curso_id=${curso.id}&tipo_sesion=evaluacion`,
    );

    assert.equal(registros.length, 1);

    assert.equal(registros[0].id, sesion2.id);
  });

  // =================================================
  // 8. RECURSOS
  // =================================================

  await paso("17 - Crear Ebook sin disenador", async () => {
    ebook = await crear("recursos", {
      curso_semestre_id: ID.curso,
      sesion_id: sesion1.id,
      tipo_recurso_id: ID.ebook,
      nombre: "Ebook - TEST",
      estado_recurso_id: ID.pendiente,
    });

    assert.equal(ebook.disenador_id, null);
    assert.equal(ebook.tipo_personal, null);
  });

  await paso("18 - Crear PPT sin disenador", async () => {
    ppt = await crear("recursos", {
      curso_semestre_id: ID.curso,
      sesion_id: sesion1.id,
      tipo_recurso_id: ID.ppt,
      nombre: "PPT - TEST",
      estado_recurso_id: ID.pendiente,
    });

    assert.equal(ppt.disenador_id, null);
  });

  await paso("19 - Asignar disenador interno", async () => {
    ebook = await exito("recursos", {
      accion: "asignar_disenador",
      id: ebook.id,
      updated_at: ebook.updated_at,
      disenador_id: ID.interno,
      fuera_horario: true,
    });

    assert.equal(ebook.tipo_personal, "Interno");

    assert.equal(ebook.fuera_horario, true);
  });

  await paso("20 - Asignar disenador externo", async () => {
    ppt = await exito("recursos", {
      accion: "asignar_disenador",
      id: ppt.id,
      updated_at: ppt.updated_at,
      disenador_id: ID.externo,
      fuera_horario: false,
    });

    assert.equal(ppt.tipo_personal, "Externo");
  });

  await paso("21 - Consultar detalle de recursos", async () => {
    const registros = await exito(
      `recursos?sesion_id=${sesion1.id}&detalle=true`,
    );

    assert.equal(registros.length, 2);

    for (const r of registros) {
      assert.ok(r.disenador);
      assert.ok(r.tipo_recurso);
      assert.ok(r.estado_recurso);
    }
  });

  // =================================================
  // 9. APROBACION Y DESPLIEGUE
  // =================================================

  await paso("22 - Aprobar Ebook", async () => {
    ebook = await exito("recursos", {
      accion: "cambiar_estado",
      id: ebook.id,
      updated_at: ebook.updated_at,
      estado_recurso_id: ID.aprobado,
    });

    assert.equal(ebook.estado_recurso_id, ID.aprobado);
  });

  await paso("23 - Verificar disponibilidad de TI", async () => {
    const r = await exito(
      `despliegues?sesion_id=${sesion1.id}&disponibilidad=true`,
    );

    assert.equal(r.puede_asignar_ti, true);
    assert.equal(r.recursos_aprobados, 1);
    assert.equal(r.recursos_pendientes, 1);
  });

  await paso("24 - Asignar responsable TI", async () => {
    despliegue = await exito(
      "despliegues",
      {
        accion: "asignar_ti",
        sesion_id: sesion1.id,
        responsable_ti_id: ID.ti,
      },
      201,
    );

    assert.equal(despliegue.responsable_ti_id, ID.ti);
  });

  await paso(
    "25 - Bloquear implementacion completa con pendientes",
    async () => {
      sesion1 = await exito(`sesiones?id=${sesion1.id}`);

      await rechazo(
        "implementar",
        {
          accion: "implementar_sesion",
          sesion_id: sesion1.id,
          updated_at: sesion1.updated_at,
        },
        409,
        "RECURSOS_PENDIENTES_DE_APROBACION",
      );
    },
  );

  await paso("26 - Implementar Ebook individual", async () => {
    sesion1 = await exito(`sesiones?id=${sesion1.id}`);

    const r = await exito("implementar", {
      accion: "implementar_recurso",
      sesion_id: sesion1.id,
      recurso_id: ebook.id,
      updated_at: sesion1.updated_at,
    });

    assert.equal(r.actualizados, 1);
    assert.equal(r.implementados, 1);
    assert.equal(r.estado, "en_despliegue");
  });

  await paso("27 - Verificar fecha de implementacion", async () => {
    ebook = await exito(`recursos?id=${ebook.id}`);

    assert.equal(ebook.estado_recurso_id, ID.implementado);

    assert.ok(ebook.fecha_implementacion);
  });

  await paso("28 - Aprobar PPT", async () => {
    ppt = await exito("recursos", {
      accion: "cambiar_estado",
      id: ppt.id,
      updated_at: ppt.updated_at,
      estado_recurso_id: ID.aprobado,
    });

    assert.equal(ppt.estado_recurso_id, ID.aprobado);
  });

  await paso("29 - Implementar sesion completa", async () => {
    sesion1 = await exito(`sesiones?id=${sesion1.id}`);

    const r = await exito("implementar", {
      accion: "implementar_sesion",
      sesion_id: sesion1.id,
      updated_at: sesion1.updated_at,
    });

    assert.equal(r.actualizados, 1);
    assert.equal(r.implementados, 2);
    assert.equal(r.estado, "finalizado");
  });

  await paso("30 - Conservar fecha original del Ebook", async () => {
    const r = await exito(`recursos?id=${ebook.id}`);

    assert.equal(r.fecha_implementacion, ebook.fecha_implementacion);
  });

  await paso("31 - Verificar avance finalizado", async () => {
    const r = await exito(`despliegues?sesion_id=${sesion1.id}&avance=true`);

    assert.equal(r.recursos_activos, 2);
    assert.equal(r.recursos_aprobados, 0);
    assert.equal(r.recursos_implementados, 2);
    assert.equal(r.estado_despliegue, "finalizado");
  });

  await paso("32 - Verificar disponibilidad finalizada", async () => {
    const r = await exito(
      `despliegues?sesion_id=${sesion1.id}&disponibilidad=true`,
    );

    assert.equal(r.recursos_pendientes, 0);
    assert.equal(r.puede_asignar_ti, false);
    assert.equal(r.puede_implementar_individual, false);
    assert.equal(r.puede_implementar_sesion, false);
  });

  // =================================================
  // 10. INFORMACION LMS
  // =================================================

  await paso("33 - Crear informacion LMS", async () => {
    lms = await crear("lms", {
      curso_semestre_id: ID.curso,
      programa_curricular: "Programa TEST",
      planificacion_base: "Planificacion TEST",
      ciclo_lms: "2027-I",
      observacion_despliegue: MARCA,
    });

    assert.equal(lms.curso_semestre_id, ID.curso);
  });

  await paso("34 - Actualizar observacion LMS", async () => {
    lms = await actualizar("lms", lms, {
      observacion_lms: "Integracion academica conforme",
    });

    assert.equal(lms.observacion_lms, "Integracion academica conforme");
  });

  await paso("35 - Verificar resumen LMS", async () => {
    const r = await exito(`lms?curso_semestre_id=${ID.curso}&resumen=true`);

    assert.equal(r.tiene_registro, true);
    assert.equal(r.tiene_programa_curricular, true);
    assert.equal(r.tiene_planificacion_base, true);
    assert.equal(r.tiene_ciclo_lms, true);
    assert.equal(r.tiene_observacion_despliegue, true);
    assert.equal(r.tiene_observacion_lms, true);
  });

  // =================================================
  // 11. DETALLE INTEGRAL
  // =================================================

  await paso("36 - Consultar estructura academica completa", async () => {
    const r = await exito(`cursos?id=${curso.id}&detalle=true`);

    assert.equal(r.unidades.length, 2);
    assert.ok(r.lms);

    const sesiones = r.unidades.flatMap((unidad) => unidad.sesiones);

    assert.equal(sesiones.length, 3);

    const principal = sesiones.find((s) => s.id === sesion1.id);

    assert.ok(principal);

    assert.equal(principal.recursos.length, 2);

    assert.ok(principal.despliegue);

    assert.equal(principal.avance.estado_despliegue, "finalizado");

    const evaluacion = sesiones.find((s) => s.id === sesion2.id);

    assert.ok(evaluacion);

    assert.equal(evaluacion.recursos.length, 0);

    assert.equal(evaluacion.despliegue, null);

    assert.equal(evaluacion.avance.estado_despliegue, "evaluacion");
  });

  console.log("\nINTEGRACION SIMRA-TEST COMPLETADA");

  console.log("Los registros de prueba permanecen en SIMRA-TEST.");
});
