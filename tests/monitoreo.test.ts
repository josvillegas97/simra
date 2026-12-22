// =====================================================
// SIMRA - MONITOREO ACADEMICO
// ETAPA 31.3.3 - PRUEBAS UNITARIAS
// =====================================================

import test from "node:test";
import assert from "node:assert/strict";

import {
  esObjetoMonitoreo,
  esTablaMonitoreo,
  esTipoSesionMonitoreo,
  esVersionMonitoreo,
  validarCreacionMonitoreo,
  validarActualizacionMonitoreo,
  validarIdentidadMonitoreo,
  validarImplementacionMonitoreo,
} from "../src/utils/monitoreo.ts";

// =====================================================
// 1. DATOS BASE
// =====================================================

const ID_CURSO = "00000000-0000-4000-8000-000000000001";

const ID_MONITOREO = "00000000-0000-4000-8000-000000000002";

const ID_UNIDAD = "00000000-0000-4000-8000-000000000003";

const ID_SESION = "00000000-0000-4000-8000-000000000004";

const ID_TIPO_RECURSO = "00000000-0000-4000-8000-000000000005";

const ID_ESTADO = "00000000-0000-4000-8000-000000000006";

const ID_DISENADOR = "00000000-0000-4000-8000-000000000007";

const ID_TI = "00000000-0000-4000-8000-000000000008";

const ID_RECURSO = "00000000-0000-4000-8000-000000000009";

const VERSION = "2026-12-09T15:08:04.123456+00:00";

const curso = {
  curso_semestre_id: ID_CURSO,
};

const unidad = {
  monitoreo_curso_id: ID_MONITOREO,
  numero: 1,
  nombre: "Unidad I",
};

const sesion = {
  monitoreo_curso_id: ID_MONITOREO,
  unidad_id: ID_UNIDAD,
  numero: 1,
  tipo_sesion: "recursos",
};

const recurso = {
  curso_semestre_id: ID_CURSO,
  sesion_id: ID_SESION,
  tipo_recurso_id: ID_TIPO_RECURSO,
  nombre: "Ebook",
  estado_recurso_id: ID_ESTADO,
};

const condicionLaboral = {
  disenador_id: ID_DISENADOR,
  tipo_personal: "Interno",
  fuera_horario: false,
};

const despliegue = {
  sesion_id: ID_SESION,
  responsable_ti_id: ID_TI,
};

const lms = {
  curso_semestre_id: ID_CURSO,
  programa_curricular: "Programa curricular",
  planificacion_base: "Planificacion base",
  ciclo_lms: "2027-I",
};

// =====================================================
// 2. VALIDACIONES GENERALES
// =====================================================

test("01 - Reconocer objeto valido", () => {
  assert.equal(esObjetoMonitoreo({}), true);
});

test("02 - Rechazar objetos invalidos", () => {
  for (const valor of [null, undefined, [], "texto", 123, new Date()]) {
    assert.equal(esObjetoMonitoreo(valor), false);
  }
});

test("03 - Reconocer tablas autorizadas", () => {
  for (const tabla of [
    "monitoreo_cursos",
    "monitoreo_unidades",
    "monitoreo_sesiones",
    "recursos_curso",
    "monitoreo_despliegues",
    "monitoreo_lms",
  ]) {
    assert.equal(esTablaMonitoreo(tabla), true);
  }
});

test("04 - Rechazar tablas economicas", () => {
  for (const tabla of [
    "remuneraciones",
    "presupuestos",
    "desembolsos",
    "trabajos_diseno",
    "asignaciones",
  ]) {
    assert.equal(esTablaMonitoreo(tabla), false);
  }
});

test("05 - Rechazar nombres de propiedades especiales", () => {
  for (const tabla of ["__proto__", "constructor", "toString"]) {
    assert.equal(esTablaMonitoreo(tabla), false);
  }
});

test("06 - Tipos de sesion validos", () => {
  assert.equal(esTipoSesionMonitoreo("recursos"), true);

  assert.equal(esTipoSesionMonitoreo("evaluacion"), true);
});

test("07 - Tipos de sesion invalidos", () => {
  for (const valor of ["Evaluacion", "aprobado", "", null]) {
    assert.equal(esTipoSesionMonitoreo(valor), false);
  }
});

// =====================================================
// 3. CONTROL DE VERSIONES
// =====================================================

test("08 - Version con microsegundos", () => {
  assert.equal(esVersionMonitoreo(VERSION), true);
});

test("09 - Version UTC valida", () => {
  assert.equal(esVersionMonitoreo("2026-12-09T15:08:04Z"), true);
});

test("10 - Version con zona horaria negativa", () => {
  assert.equal(esVersionMonitoreo("2026-12-09T10:08:04.123456-05:00"), true);
});

test("11 - Rechazar versiones invalidas", () => {
  for (const valor of [
    null,
    undefined,
    "",
    "2026-12-09",
    "2026-12-09T15:08:04",
    "2026-13-09T15:08:04Z",
    "2026-02-30T15:08:04Z",
    "2026-12-09T25:08:04Z",
    "2026-12-09T15:61:04Z",
    "2026-12-09T15:08:61Z",
    "2026-12-09T15:08:04.1234567Z",
    "2026-12-09T15:08:04+25:00",
  ]) {
    assert.equal(esVersionMonitoreo(valor), false, String(valor));
  }
});

test("12 - Validar anio bisiesto", () => {
  assert.equal(esVersionMonitoreo("2028-02-29T12:00:00Z"), true);

  assert.equal(esVersionMonitoreo("2027-02-29T12:00:00Z"), false);
});

test("13 - Identidad y version validas", () => {
  const r = validarIdentidadMonitoreo(ID_CURSO, VERSION);

  assert.equal(r.ok, true);

  if (r.ok) {
    assert.equal(r.datos.id, ID_CURSO);
    assert.equal(r.datos.updated_at, VERSION);
  }
});

test("14 - Identidad invalida", () => {
  assert.equal(validarIdentidadMonitoreo("123", VERSION).ok, false);
});

test("15 - Version invalida en identidad", () => {
  assert.equal(validarIdentidadMonitoreo(ID_CURSO, "2026-12-09").ok, false);
});

// =====================================================
// 4. MONITOREO DE CURSOS
// =====================================================

test("16 - Crear monitoreo de curso", () => {
  assert.equal(validarCreacionMonitoreo("monitoreo_cursos", curso).ok, true);
});

test("17 - Curso sin identificador", () => {
  assert.equal(
    validarCreacionMonitoreo("monitoreo_cursos", {
      observacion_monitoreo: "Prueba",
    }).ok,
    false,
  );
});

test("18 - Curso con identificador invalido", () => {
  assert.equal(
    validarCreacionMonitoreo("monitoreo_cursos", {
      curso_semestre_id: "123",
    }).ok,
    false,
  );
});

test("19 - Curso con campos opcionales nulos", () => {
  assert.equal(
    validarCreacionMonitoreo("monitoreo_cursos", {
      ...curso,
      empresa_id: null,
      di_id: null,
      estado_mdi_id: null,
      observacion_monitoreo: null,
    }).ok,
    true,
  );
});

test("20 - Rechazar campo desconocido", () => {
  assert.equal(
    validarCreacionMonitoreo("monitoreo_cursos", {
      ...curso,
      costo: 100,
    }).ok,
    false,
  );
});

test("21 - Actualizar observacion del curso", () => {
  const r = validarActualizacionMonitoreo("monitoreo_cursos", {
    observacion_monitoreo: "  Primera linea\nSegunda linea  ",
  });

  assert.equal(r.ok, true);

  if (r.ok) {
    assert.equal(r.datos.observacion_monitoreo, "Primera linea\nSegunda linea");
  }
});

test("22 - Impedir cambiar curso semestre", () => {
  assert.equal(
    validarActualizacionMonitoreo("monitoreo_cursos", curso).ok,
    false,
  );
});

test("23 - Rechazar actualizacion vacia", () => {
  assert.equal(validarActualizacionMonitoreo("monitoreo_cursos", {}).ok, false);
});

// =====================================================
// 5. UNIDADES ACADEMICAS
// =====================================================

test("24 - Crear unidad valida", () => {
  assert.equal(validarCreacionMonitoreo("monitoreo_unidades", unidad).ok, true);
});

test("25 - Rechazar numeracion invalida", () => {
  for (const numero of [0, -1, 1.5, "1", null, NaN, Infinity, 2147483648]) {
    assert.equal(
      validarCreacionMonitoreo("monitoreo_unidades", {
        ...unidad,
        numero,
      }).ok,
      false,
    );
  }
});

test("26 - Permitir unidad sin nombre", () => {
  assert.equal(
    validarCreacionMonitoreo("monitoreo_unidades", {
      ...unidad,
      nombre: null,
    }).ok,
    true,
  );
});

test("27 - Normalizar nombre vacio a null", () => {
  const r = validarCreacionMonitoreo("monitoreo_unidades", {
    ...unidad,
    nombre: "   ",
  });

  assert.equal(r.ok, true);

  if (r.ok) {
    assert.equal(r.datos.nombre, null);
  }
});

test("28 - Actualizar numero de unidad", () => {
  assert.equal(
    validarActualizacionMonitoreo("monitoreo_unidades", {
      numero: 2,
    }).ok,
    true,
  );
});

test("29 - Impedir cambiar curso de unidad", () => {
  assert.equal(
    validarActualizacionMonitoreo("monitoreo_unidades", {
      monitoreo_curso_id: ID_MONITOREO,
    }).ok,
    false,
  );
});

test("30 - Permitir desactivar unidad", () => {
  assert.equal(
    validarActualizacionMonitoreo("monitoreo_unidades", {
      activo: false,
    }).ok,
    true,
  );
});

// =====================================================
// 6. SESIONES ACADEMICAS
// =====================================================

test("31 - Crear sesion de recursos", () => {
  assert.equal(validarCreacionMonitoreo("monitoreo_sesiones", sesion).ok, true);
});

test("32 - Crear sesion de evaluacion", () => {
  assert.equal(
    validarCreacionMonitoreo("monitoreo_sesiones", {
      ...sesion,
      tipo_sesion: "evaluacion",
    }).ok,
    true,
  );
});

test("33 - Permitir sesion superior a 16", () => {
  assert.equal(
    validarCreacionMonitoreo("monitoreo_sesiones", {
      ...sesion,
      numero: 20,
    }).ok,
    true,
  );
});

test("34 - Rechazar sesion sin unidad", () => {
  assert.equal(
    validarCreacionMonitoreo("monitoreo_sesiones", {
      monitoreo_curso_id: ID_MONITOREO,
      numero: 1,
    }).ok,
    false,
  );
});

test("35 - Rechazar tipo de sesion invalido", () => {
  assert.equal(
    validarCreacionMonitoreo("monitoreo_sesiones", {
      ...sesion,
      tipo_sesion: "aprobado",
    }).ok,
    false,
  );
});

test("36 - Permitir actualizar unidad de sesion", () => {
  assert.equal(
    validarActualizacionMonitoreo("monitoreo_sesiones", {
      unidad_id: ID_UNIDAD,
    }).ok,
    true,
  );
});

test("37 - Impedir modificar curso de sesion", () => {
  assert.equal(
    validarActualizacionMonitoreo("monitoreo_sesiones", {
      monitoreo_curso_id: ID_MONITOREO,
    }).ok,
    false,
  );
});

test("38 - Rechazar activo no booleano", () => {
  assert.equal(
    validarCreacionMonitoreo("monitoreo_sesiones", {
      ...sesion,
      activo: "true",
    }).ok,
    false,
  );
});

// =====================================================
// 7. RECURSOS ACADEMICOS
// =====================================================

test("39 - Crear recurso sin disenador", () => {
  assert.equal(validarCreacionMonitoreo("recursos_curso", recurso).ok, true);
});

test("40 - Crear recurso con disenador interno", () => {
  assert.equal(
    validarCreacionMonitoreo("recursos_curso", {
      ...recurso,
      ...condicionLaboral,
    }).ok,
    true,
  );
});

test("41 - Crear recurso con disenador externo", () => {
  assert.equal(
    validarCreacionMonitoreo("recursos_curso", {
      ...recurso,
      ...condicionLaboral,
      tipo_personal: "Externo",
    }).ok,
    true,
  );
});

test("42 - Permitir trabajo fuera de horario", () => {
  assert.equal(
    validarCreacionMonitoreo("recursos_curso", {
      ...recurso,
      ...condicionLaboral,
      fuera_horario: true,
    }).ok,
    true,
  );
});

test("43 - Permitir recurso sin nombre", () => {
  const { nombre, ...datosSinNombre } = recurso;

  const resultadoSinNombre = validarCreacionMonitoreo(
    "recursos_curso",
    datosSinNombre,
  );

  assert.equal(resultadoSinNombre.ok, true);

  if (resultadoSinNombre.ok) {
    assert.equal("nombre" in resultadoSinNombre.datos, false);
  }

  for (const valor of [null, "", " "]) {
    const resultadoNombreOpcional = validarCreacionMonitoreo("recursos_curso", {
      ...recurso,
      nombre: valor,
    });

    assert.equal(resultadoNombreOpcional.ok, true);

    if (resultadoNombreOpcional.ok) {
      assert.equal(resultadoNombreOpcional.datos.nombre, null);
    }
  }
});

test("44 - Rechazar recurso sin estado", () => {
  const { estado_recurso_id, ...datos } = recurso;

  assert.equal(validarCreacionMonitoreo("recursos_curso", datos).ok, false);
});

test("45 - Rechazar recurso sin sesion", () => {
  const { sesion_id, ...datos } = recurso;

  assert.equal(validarCreacionMonitoreo("recursos_curso", datos).ok, false);
});

test("46 - Rechazar fecha de implementacion manual", () => {
  assert.equal(
    validarCreacionMonitoreo("recursos_curso", {
      ...recurso,
      fecha_implementacion: VERSION,
    }).ok,
    false,
  );
});

test("47 - Actualizar nombre de recurso", () => {
  const r = validarActualizacionMonitoreo("recursos_curso", {
    nombre: "  Ebook actualizado  ",
  });

  assert.equal(r.ok, true);

  if (r.ok) {
    assert.equal(r.datos.nombre, "Ebook actualizado");
  }
});

test("48 - Impedir cambiar sesion del recurso", () => {
  assert.equal(
    validarActualizacionMonitoreo("recursos_curso", {
      sesion_id: ID_SESION,
    }).ok,
    false,
  );
});

test("49 - Impedir cambiar curso del recurso", () => {
  assert.equal(
    validarActualizacionMonitoreo("recursos_curso", {
      curso_semestre_id: ID_CURSO,
    }).ok,
    false,
  );
});

test("50 - Impedir actualizar fecha de implementacion", () => {
  assert.equal(
    validarActualizacionMonitoreo("recursos_curso", {
      fecha_implementacion: VERSION,
    }).ok,
    false,
  );
});

// =====================================================
// 8. CONDICION LABORAL
// =====================================================

test("51 - Rechazar asignacion parcial de disenador", () => {
  assert.equal(
    validarActualizacionMonitoreo("recursos_curso", {
      disenador_id: ID_DISENADOR,
    }).ok,
    false,
  );
});

test("52 - Exigir tipo de personal", () => {
  assert.equal(
    validarCreacionMonitoreo("recursos_curso", {
      ...recurso,
      disenador_id: ID_DISENADOR,
      fuera_horario: false,
    }).ok,
    false,
  );
});

test("53 - Exigir condicion de horario", () => {
  assert.equal(
    validarCreacionMonitoreo("recursos_curso", {
      ...recurso,
      disenador_id: ID_DISENADOR,
      tipo_personal: "Interno",
    }).ok,
    false,
  );
});

test("54 - Rechazar tipo de personal incorrecto", () => {
  assert.equal(
    validarCreacionMonitoreo("recursos_curso", {
      ...recurso,
      ...condicionLaboral,
      tipo_personal: "Otro",
    }).ok,
    false,
  );
});

test("55 - Rechazar horario nulo con disenador", () => {
  assert.equal(
    validarCreacionMonitoreo("recursos_curso", {
      ...recurso,
      ...condicionLaboral,
      fuera_horario: null,
    }).ok,
    false,
  );
});

test("56 - Rechazar condicion laboral sin disenador", () => {
  assert.equal(
    validarCreacionMonitoreo("recursos_curso", {
      ...recurso,
      disenador_id: null,
      tipo_personal: "Interno",
      fuera_horario: false,
    }).ok,
    false,
  );
});

test("57 - Permitir retirar asignacion completa", () => {
  assert.equal(
    validarActualizacionMonitoreo("recursos_curso", {
      disenador_id: null,
      tipo_personal: null,
      fuera_horario: null,
    }).ok,
    true,
  );
});

test("58 - Conservar asignacion al actualizar nombre", () => {
  const r = validarActualizacionMonitoreo("recursos_curso", {
    nombre: "Nuevo nombre",
  });

  assert.equal(r.ok, true);

  if (r.ok) {
    assert.equal("disenador_id" in r.datos, false);

    assert.equal("tipo_personal" in r.datos, false);

    assert.equal("fuera_horario" in r.datos, false);
  }
});

// =====================================================
// 9. DESPLIEGUE TI
// =====================================================

test("59 - Crear asignacion TI valida", () => {
  assert.equal(
    validarCreacionMonitoreo("monitoreo_despliegues", despliegue).ok,
    true,
  );
});

test("60 - Rechazar asignacion sin TI", () => {
  assert.equal(
    validarCreacionMonitoreo("monitoreo_despliegues", {
      sesion_id: ID_SESION,
    }).ok,
    false,
  );
});

test("61 - Rechazar TI invalido", () => {
  assert.equal(
    validarCreacionMonitoreo("monitoreo_despliegues", {
      ...despliegue,
      responsable_ti_id: "123",
    }).ok,
    false,
  );
});

test("62 - Rechazar fecha de asignacion manual", () => {
  assert.equal(
    validarCreacionMonitoreo("monitoreo_despliegues", {
      ...despliegue,
      fecha_asignacion: VERSION,
    }).ok,
    false,
  );
});

// =====================================================
// 10. INFORMACION LMS
// =====================================================

test("63 - Crear informacion LMS", () => {
  assert.equal(validarCreacionMonitoreo("monitoreo_lms", lms).ok, true);
});

test("64 - Actualizar observacion de despliegue", () => {
  assert.equal(
    validarActualizacionMonitoreo("monitoreo_lms", {
      observacion_despliegue: "Pendiente de revision",
    }).ok,
    true,
  );
});

test("65 - Permitir limpiar observacion LMS", () => {
  const r = validarActualizacionMonitoreo("monitoreo_lms", {
    observacion_lms: null,
  });

  assert.equal(r.ok, true);

  if (r.ok) {
    assert.equal(r.datos.observacion_lms, null);
  }
});

test("66 - Impedir modificar curso LMS", () => {
  assert.equal(validarActualizacionMonitoreo("monitoreo_lms", curso).ok, false);
});

test("67 - Rechazar texto con caracter nulo", () => {
  assert.equal(
    validarActualizacionMonitoreo("monitoreo_lms", {
      observacion_lms: "Texto\u0000invalido",
    }).ok,
    false,
  );
});

// =====================================================
// 11. IMPLEMENTACION TRANSACCIONAL
// =====================================================

test("68 - Implementacion individual valida", () => {
  const r = validarImplementacionMonitoreo({
    p_sesion_id: ID_SESION,
    p_updated_at_esperado: VERSION,
    p_recurso_id: ID_RECURSO,
  });

  assert.equal(r.ok, true);

  if (r.ok) {
    assert.equal(r.datos.p_recurso_id, ID_RECURSO);

    assert.equal(r.datos.p_updated_at_esperado, VERSION);
  }
});

test("69 - Implementacion de sesion completa", () => {
  const r = validarImplementacionMonitoreo({
    p_sesion_id: ID_SESION,
    p_updated_at_esperado: VERSION,
    p_recurso_id: null,
  });

  assert.equal(r.ok, true);

  if (r.ok) {
    assert.equal(r.datos.p_recurso_id, null);
  }
});

test("70 - Implementacion sin recurso especifico", () => {
  const r = validarImplementacionMonitoreo({
    p_sesion_id: ID_SESION,
    p_updated_at_esperado: VERSION,
  });

  assert.equal(r.ok, true);

  if (r.ok) {
    assert.equal(r.datos.p_recurso_id, null);
  }
});

test("71 - Rechazar sesion invalida", () => {
  assert.equal(
    validarImplementacionMonitoreo({
      p_sesion_id: "123",
      p_updated_at_esperado: VERSION,
    }).ok,
    false,
  );
});

test("72 - Rechazar version de sesion invalida", () => {
  assert.equal(
    validarImplementacionMonitoreo({
      p_sesion_id: ID_SESION,
      p_updated_at_esperado: "incorrecto",
    }).ok,
    false,
  );
});

test("73 - Rechazar recurso invalido", () => {
  assert.equal(
    validarImplementacionMonitoreo({
      p_sesion_id: ID_SESION,
      p_updated_at_esperado: VERSION,
      p_recurso_id: "123",
    }).ok,
    false,
  );
});

test("74 - Rechazar parametros adicionales", () => {
  assert.equal(
    validarImplementacionMonitoreo({
      p_sesion_id: ID_SESION,
      p_updated_at_esperado: VERSION,
      costo: 100,
    }).ok,
    false,
  );
});

test("75 - Rechazar datos de implementacion invalidos", () => {
  for (const entrada of [null, undefined, [], "texto", 123]) {
    assert.equal(validarImplementacionMonitoreo(entrada).ok, false);
  }
});

test("ETAPA 38 - Validar enlace de recursos y permitir retirarlo", () => {
  const url = "https://example.org/recursos?curso=1";
  assert.deepEqual(validarActualizacionMonitoreo("monitoreo_cursos", {
    recursos_url: url,
  }), { ok: true, datos: { recursos_url: url } });
  assert.deepEqual(validarActualizacionMonitoreo("monitoreo_cursos", {
    recursos_url: null,
  }), { ok: true, datos: { recursos_url: null } });

  for (const invalido of [
    "javascript:alert(1)",
    "https://",
    "https:///example.org",
    "https://user:password@example.org",
    "https://example.org/mi carpeta",
    "https://example.org/" + "a".repeat(2048),
    123,
  ]) {
    const r = validarActualizacionMonitoreo("monitoreo_cursos", { recursos_url: invalido });
    assert.equal(r.ok, false);
    if (!r.ok) assert.ok(r.errores.recursos_url);
  }

  assert.equal(validarActualizacionMonitoreo("monitoreo_cursos", {
    inicio_automatico: true,
  }).ok, false);
});
