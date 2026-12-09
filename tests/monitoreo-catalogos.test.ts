import test from "node:test";
import assert from "node:assert/strict";

import {
  normalizarTextoMonitoreo,
  normalizarCodigoEmpresa,
  normalizarCodigoEstado,
  normalizarColorEstado,
  esUUIDMonitoreo,
  esTipoPersonalDisenador,
  esColorMonitoreo,
  esCodigoEstadoMonitoreo,
  esOrdenMonitoreo,
  validarEmpresaRecurso,
  validarPersonalMonitoreo,
  validarDisenadorRecurso,
  validarTipoRecursoMonitoreo,
  validarEstadoMonitoreo,
  validarActualizacionEstadoMonitoreo,
  esEstadoRecursoEsencial,
  obtenerNombrePersonalMonitoreo,
} from "../src/utils/monitoreo-catalogos.ts";

// =============================================
// DATOS BASE
// =============================================

const empresa = {
  codigo: "EAD",
  nombre: "Educacion a distancia",
  activo: true,
};

const personal = {
  nombres: "Juan",
  apellidos: "Perez",
  activo: true,
};

const recurso = {
  nombre: "Ebook",
  orden: 1,
  activo: true,
};

const estado = {
  codigo: "aprobado",
  nombre: "Aprobado",
  color: "#16a34a",
  orden: 7,
  activo: true,
};

// =============================================
// NORMALIZACION Y VALIDACIONES GENERALES
// =============================================

test("01 - Normalizar espacios", () => {
  assert.equal(normalizarTextoMonitoreo("  Juan   Perez  "), "Juan Perez");
});

test("02 - Rechazar texto no valido", () => {
  assert.equal(normalizarTextoMonitoreo(null), "");
});

test("03 - Normalizar codigo EMP", () => {
  assert.equal(normalizarCodigoEmpresa(" ead "), "EAD");
});

test("04 - Normalizar codigo de estado", () => {
  assert.equal(normalizarCodigoEstado(" APROBADO "), "aprobado");
});

test("05 - Normalizar color", () => {
  assert.equal(normalizarColorEstado(" #ABCDEF "), "#abcdef");
});

test("06 - UUID valido", () => {
  assert.equal(esUUIDMonitoreo("12345678-1234-1234-1234-123456789012"), true);
});

test("07 - UUID invalido", () => {
  assert.equal(esUUIDMonitoreo("123"), false);
});

test("08 - Tipos de personal validos", () => {
  assert.equal(esTipoPersonalDisenador("Interno"), true);

  assert.equal(esTipoPersonalDisenador("Externo"), true);
});

test("09 - Tipo de personal invalido", () => {
  assert.equal(esTipoPersonalDisenador("Otro"), false);
});

test("10 - Color valido", () => {
  assert.equal(esColorMonitoreo("#16a34a"), true);
});

test("11 - Color invalido", () => {
  assert.equal(esColorMonitoreo("#123"), false);
});

test("12 - Codigo tecnico valido", () => {
  assert.equal(esCodigoEstadoMonitoreo("en_proceso"), true);
});

test("13 - Codigo tecnico invalido", () => {
  assert.equal(esCodigoEstadoMonitoreo("1 estado"), false);
});

test("14 - Orden valido", () => {
  assert.equal(esOrdenMonitoreo(1), true);
});

test("15 - Ordenes invalidos", () => {
  for (const valor of [0, -1, 1.5, "1", NaN, Infinity, 2147483648]) {
    assert.equal(esOrdenMonitoreo(valor), false);
  }
});

// =============================================
// EMPRESAS
// =============================================

test("16 - Empresa valida", () => {
  assert.equal(validarEmpresaRecurso(empresa).ok, true);
});

test("17 - Empresa normalizada", () => {
  const r = validarEmpresaRecurso({
    ...empresa,
    codigo: " ead ",
    nombre: "  Empresa   EAD ",
  });

  assert.equal(r.ok, true);

  if (r.ok) {
    assert.equal(r.datos.codigo, "EAD");
    assert.equal(r.datos.nombre, "Empresa EAD");
  }
});

test("18 - Empresa sin codigo", () => {
  assert.equal(
    validarEmpresaRecurso({
      ...empresa,
      codigo: "",
    }).ok,
    false,
  );
});

test("19 - Codigo EMP demasiado largo", () => {
  assert.equal(
    validarEmpresaRecurso({
      ...empresa,
      codigo: "A".repeat(31),
    }).ok,
    false,
  );
});

test("20 - Empresa sin nombre valido", () => {
  assert.equal(
    validarEmpresaRecurso({
      ...empresa,
      nombre: "A",
    }).ok,
    false,
  );
});

test("21 - Nombre EMP demasiado largo", () => {
  assert.equal(
    validarEmpresaRecurso({
      ...empresa,
      nombre: "A".repeat(151),
    }).ok,
    false,
  );
});

test("22 - Estado activo invalido", () => {
  assert.equal(
    validarEmpresaRecurso({
      ...empresa,
      activo: "false",
    }).ok,
    false,
  );
});

// =============================================
// PERSONAL
// =============================================

test("23 - Personal DI o TI valido", () => {
  assert.equal(validarPersonalMonitoreo(personal).ok, true);
});

test("24 - Personal sin nombres", () => {
  assert.equal(
    validarPersonalMonitoreo({
      ...personal,
      nombres: "",
    }).ok,
    false,
  );
});

test("25 - Personal sin apellidos", () => {
  assert.equal(
    validarPersonalMonitoreo({
      ...personal,
      apellidos: " ",
    }).ok,
    false,
  );
});

test("26 - Nombres demasiado largos", () => {
  assert.equal(
    validarPersonalMonitoreo({
      ...personal,
      nombres: "A".repeat(101),
    }).ok,
    false,
  );
});

test("27 - Apellidos demasiado largos", () => {
  assert.equal(
    validarPersonalMonitoreo({
      ...personal,
      apellidos: "A".repeat(101),
    }).ok,
    false,
  );
});

test("28 - Personal inactivo valido", () => {
  assert.equal(
    validarPersonalMonitoreo({
      ...personal,
      activo: false,
    }).ok,
    true,
  );
});

test("29 - Personal con activo invalido", () => {
  assert.equal(
    validarPersonalMonitoreo({
      ...personal,
      activo: null,
    }).ok,
    false,
  );
});

// =============================================
// DISENADORES
// =============================================

test("30 - Disenador interno valido", () => {
  assert.equal(
    validarDisenadorRecurso({
      ...personal,
      tipo_personal: "Interno",
    }).ok,
    true,
  );
});

test("31 - Disenador externo valido", () => {
  assert.equal(
    validarDisenadorRecurso({
      ...personal,
      tipo_personal: "Externo",
    }).ok,
    true,
  );
});

test("32 - Disenador sin clasificacion", () => {
  assert.equal(validarDisenadorRecurso(personal).ok, false);
});

test("33 - Clasificacion invalida", () => {
  assert.equal(
    validarDisenadorRecurso({
      ...personal,
      tipo_personal: "Otro",
    }).ok,
    false,
  );
});

test("34 - Disenador con nombres invalidos", () => {
  assert.equal(
    validarDisenadorRecurso({
      ...personal,
      nombres: "",
      tipo_personal: "Interno",
    }).ok,
    false,
  );
});

// =============================================
// TIPOS DE RECURSOS
// =============================================

test("35 - Tipo de recurso valido", () => {
  assert.equal(validarTipoRecursoMonitoreo(recurso).ok, true);
});

test("36 - Tipo de recurso sin nombre", () => {
  assert.equal(
    validarTipoRecursoMonitoreo({
      ...recurso,
      nombre: "",
    }).ok,
    false,
  );
});

test("37 - Tipo de recurso con orden invalido", () => {
  assert.equal(
    validarTipoRecursoMonitoreo({
      ...recurso,
      orden: 0,
    }).ok,
    false,
  );
});

test("38 - Tipo de recurso inactivo valido", () => {
  assert.equal(
    validarTipoRecursoMonitoreo({
      ...recurso,
      activo: false,
    }).ok,
    true,
  );
});

test("39 - Tipo de recurso con activo invalido", () => {
  assert.equal(
    validarTipoRecursoMonitoreo({
      ...recurso,
      activo: "true",
    }).ok,
    false,
  );
});

// =============================================
// ESTADOS
// =============================================

test("40 - Estado de recurso valido", () => {
  assert.equal(validarEstadoMonitoreo(estado, "recurso").ok, true);
});

test("41 - Estado MDI valido", () => {
  assert.equal(
    validarEstadoMonitoreo(
      {
        ...estado,
        codigo: "pendiente",
        nombre: "Pendiente",
      },
      "mdi",
    ).ok,
    true,
  );
});

test("42 - Estado con codigo invalido", () => {
  assert.equal(
    validarEstadoMonitoreo(
      {
        ...estado,
        codigo: "1 estado",
      },
      "recurso",
    ).ok,
    false,
  );
});

test("43 - Estado con color invalido", () => {
  assert.equal(
    validarEstadoMonitoreo(
      {
        ...estado,
        color: "verde",
      },
      "recurso",
    ).ok,
    false,
  );
});

test("44 - Estado con orden invalido", () => {
  assert.equal(
    validarEstadoMonitoreo(
      {
        ...estado,
        orden: -1,
      },
      "recurso",
    ).ok,
    false,
  );
});

test("45 - Evaluacion no es estado de recurso", () => {
  assert.equal(
    validarEstadoMonitoreo(
      {
        ...estado,
        codigo: "evaluacion",
        nombre: "Evaluación",
      },
      "recurso",
    ).ok,
    false,
  );
});

test("46 - Evaluacion bloqueada por nombre", () => {
  assert.equal(
    validarEstadoMonitoreo(
      {
        ...estado,
        codigo: "otro_estado",
        nombre: "Evaluación",
      },
      "recurso",
    ).ok,
    false,
  );
});

test("47 - Aprobado no puede desactivarse", () => {
  assert.equal(
    validarEstadoMonitoreo(
      {
        ...estado,
        activo: false,
      },
      "recurso",
    ).ok,
    false,
  );
});

test("48 - Implementado no puede desactivarse", () => {
  assert.equal(
    validarEstadoMonitoreo(
      {
        ...estado,
        codigo: "implementado",
        nombre: "Implementado",
        activo: false,
      },
      "recurso",
    ).ok,
    false,
  );
});

test("49 - Estado no esencial puede desactivarse", () => {
  assert.equal(
    validarEstadoMonitoreo(
      {
        ...estado,
        codigo: "observado",
        nombre: "Observado",
        activo: false,
      },
      "recurso",
    ).ok,
    true,
  );
});

test("50 - Identificar estados esenciales", () => {
  assert.equal(esEstadoRecursoEsencial("aprobado"), true);

  assert.equal(esEstadoRecursoEsencial("implementado"), true);

  assert.equal(esEstadoRecursoEsencial("observado"), false);
});

// =============================================
// ACTUALIZACION DE ESTADOS
// =============================================

test("51 - Actualizar nombre y color de estado", () => {
  const r = validarActualizacionEstadoMonitoreo(
    "aprobado",
    {
      ...estado,
      nombre: "Recurso aprobado",
      color: "#15803d",
    },
    "recurso",
  );

  assert.equal(r.ok, true);

  if (r.ok) {
    assert.equal(r.datos.nombre, "Recurso aprobado");

    assert.equal("codigo" in r.datos, false);
  }
});

test("52 - Bloquear cambio de codigo tecnico", () => {
  assert.equal(
    validarActualizacionEstadoMonitoreo(
      "aprobado",
      {
        ...estado,
        codigo: "otro_codigo",
      },
      "recurso",
    ).ok,
    false,
  );
});

test("53 - Bloquear desactivacion al actualizar", () => {
  assert.equal(
    validarActualizacionEstadoMonitoreo(
      "aprobado",
      {
        ...estado,
        activo: false,
      },
      "recurso",
    ).ok,
    false,
  );
});

test("54 - Actualizar sin enviar codigo tecnico", () => {
  assert.equal(
    validarActualizacionEstadoMonitoreo(
      "aprobado",
      {
        nombre: "Aprobado",
        color: "#16a34a",
        orden: 7,
        activo: true,
      },
      "recurso",
    ).ok,
    true,
  );
});

// =============================================
// PRESENTACION DE PERSONAL
// =============================================

test("55 - Obtener nombre completo", () => {
  assert.equal(obtenerNombrePersonalMonitoreo(personal), "Perez, Juan");
});
