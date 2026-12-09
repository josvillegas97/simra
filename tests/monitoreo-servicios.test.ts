// =====================================================
// SIMRA - MONITOREO ACADEMICO
// ETAPA 31.3.4.9 - PRUEBAS DE SERVICIOS
// =====================================================

import test from "node:test";
import assert from "node:assert/strict";

import {
  ErrorMonitoreo,
  validarIdMonitoreo,
  obtenerDatosValidadosMonitoreo,
  procesarErrorBDMonitoreo,
} from "../src/services/monitoreo-base.server.ts";

import { calcularDisponibilidadDespliegue } from "../src/services/monitoreo-despliegue.server.ts";

import { calcularResumenInformacionLMS } from "../src/services/monitoreo-lms.server.ts";

import type {
  MonitoreoAvanceSesion,
  MonitoreoLMS,
} from "../src/types/monitoreo.ts";

// =====================================================
// 1. DATOS BASE
// =====================================================

const ID_CURSO = "00000000-0000-4000-8000-000000000001";

const ID_MONITOREO = "00000000-0000-4000-8000-000000000002";

const ID_SESION = "00000000-0000-4000-8000-000000000003";

const ID_TI = "00000000-0000-4000-8000-000000000004";

const ID_LMS = "00000000-0000-4000-8000-000000000005";

const VERSION = "2026-12-09T15:08:04.123456+00:00";

const avanceBase: MonitoreoAvanceSesion = {
  sesion_id: ID_SESION,
  monitoreo_curso_id: ID_MONITOREO,
  tipo_sesion: "recursos",
  activo: true,
  updated_at: VERSION,
  responsable_ti_id: null,
  recursos_activos: 4,
  recursos_aprobados: 0,
  recursos_implementados: 0,
  estado_despliegue: "pendiente",
};

const lmsBase: MonitoreoLMS = {
  id: ID_LMS,
  curso_semestre_id: ID_CURSO,
  programa_curricular: null,
  planificacion_base: null,
  ciclo_lms: null,
  observacion_despliegue: null,
  observacion_lms: null,
  created_at: VERSION,
  updated_at: VERSION,
};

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

function crearAvance(
  cambios: Partial<MonitoreoAvanceSesion> = {},
): MonitoreoAvanceSesion {
  return {
    ...avanceBase,
    ...cambios,
  };
}

// =====================================================
// 3. SERVICIO BASE
// =====================================================

test("01 - Error controlado de monitoreo", () => {
  const error = new ErrorMonitoreo("PRUEBA", "Mensaje de prueba", {
    nombre: "Campo obligatorio",
  });

  assert.equal(error.name, "ErrorMonitoreo");
  assert.equal(error.codigo, "PRUEBA");
  assert.equal(error.message, "Mensaje de prueba");

  assert.equal(error.errores.nombre, "Campo obligatorio");
});

test("02 - Identificador valido", () => {
  assert.equal(validarIdMonitoreo(ID_CURSO), ID_CURSO);
});

test("03 - Rechazar identificadores invalidos", () => {
  for (const valor of [null, undefined, "", "123", 123, {}]) {
    comprobarError(() => validarIdMonitoreo(valor), "ID_INVALIDO");
  }
});

test("04 - Obtener datos validados", () => {
  const datos = obtenerDatosValidadosMonitoreo({
    ok: true,
    datos: {
      nombre: "Unidad I",
    },
  });

  assert.equal(datos.nombre, "Unidad I");
});

test("05 - Rechazar datos invalidos", () => {
  assert.throws(
    () =>
      obtenerDatosValidadosMonitoreo({
        ok: false,
        errores: {
          nombre: "Campo obligatorio",
        },
      }),
    (error: unknown) => {
      assert.ok(error instanceof ErrorMonitoreo);

      assert.equal(error.codigo, "DATOS_INVALIDOS");

      assert.equal(error.errores.nombre, "Campo obligatorio");

      return true;
    },
  );
});

// =====================================================
// 4. ERRORES DE BASE DE DATOS
// =====================================================

test("06 - Conflicto de version de registro", () => {
  comprobarError(
    () =>
      procesarErrorBDMonitoreo({
        code: "P0001",
        message: "VERSION_MONITOREO_DESACTUALIZADA",
      }),
    "CONFLICTO_CONCURRENCIA",
  );
});

test("07 - Conflicto de version de sesion", () => {
  comprobarError(
    () =>
      procesarErrorBDMonitoreo({
        code: "P0001",
        message: "VERSION_SESION_DESACTUALIZADA",
      }),
    "CONFLICTO_CONCURRENCIA",
  );
});

test("08 - Registro no encontrado", () => {
  comprobarError(
    () =>
      procesarErrorBDMonitoreo({
        code: "P0001",
        message: "REGISTRO_MONITOREO_NO_ENCONTRADO",
      }),
    "REGISTRO_NO_ENCONTRADO",
  );
});

test("09 - Registro duplicado", () => {
  comprobarError(
    () =>
      procesarErrorBDMonitoreo({
        code: "23505",
      }),
    "REGISTRO_DUPLICADO",
  );
});

test("10 - Referencia inexistente", () => {
  comprobarError(
    () =>
      procesarErrorBDMonitoreo({
        code: "23503",
      }),
    "REFERENCIA_INVALIDA",
  );
});

test("11 - Condicion laboral invalida", () => {
  comprobarError(
    () =>
      procesarErrorBDMonitoreo({
        code: "23514",
        message: "violates check constraint recursos_051_condicion_laboral",
      }),
    "CONDICION_LABORAL_INVALIDA",
  );
});

test("12 - Restricciones de integridad", () => {
  for (const codigo of ["23514", "23502", "22P02", "22007", "22008", "22003"]) {
    comprobarError(
      () =>
        procesarErrorBDMonitoreo({
          code: codigo,
        }),
      "RESTRICCION_INTEGRIDAD",
    );
  }
});

test("13 - Operacion no autorizada", () => {
  comprobarError(
    () =>
      procesarErrorBDMonitoreo({
        code: "42501",
      }),
    "OPERACION_NO_AUTORIZADA",
  );
});

test("14 - Conflictos transaccionales", () => {
  for (const codigo of ["40P01", "40001", "55P03", "57014"]) {
    comprobarError(
      () =>
        procesarErrorBDMonitoreo({
          code: codigo,
        }),
      "OPERACION_EN_CURSO",
    );
  }
});

test("15 - Unidad con sesiones activas", () => {
  comprobarError(
    () =>
      procesarErrorBDMonitoreo({
        message: "UNIDAD_CON_SESIONES_ACTIVAS",
      }),
    "UNIDAD_CON_SESIONES_ACTIVAS",
  );
});

test("16 - Evaluacion sin recursos ni TI", () => {
  comprobarError(
    () =>
      procesarErrorBDMonitoreo({
        message: "EVALUACION_NO_ADMITE_RECURSOS_NI_TI",
      }),
    "EVALUACION_NO_ADMITE_RECURSOS_NI_TI",
  );
});

test("17 - Disenador inactivo", () => {
  comprobarError(
    () =>
      procesarErrorBDMonitoreo({
        message: "DISENADOR_NO_ACTIVO",
      }),
    "DISENADOR_NO_ACTIVO",
  );
});

test("18 - Responsable TI inactivo", () => {
  comprobarError(
    () =>
      procesarErrorBDMonitoreo({
        message: "TI_NO_ACTIVO",
      }),
    "TI_NO_ACTIVO",
  );
});

test("19 - Recurso implementado protegido", () => {
  comprobarError(
    () =>
      procesarErrorBDMonitoreo({
        message: "RECURSO_IMPLEMENTADO_PROTEGIDO",
      }),
    "RECURSO_IMPLEMENTADO_PROTEGIDO",
  );
});

test("20 - Recurso pendiente de aprobacion", () => {
  comprobarError(
    () =>
      procesarErrorBDMonitoreo({
        message: "RECURSOS_PENDIENTES_DE_APROBACION",
      }),
    "RECURSOS_PENDIENTES_DE_APROBACION",
  );
});

test("21 - Bloquear reasignacion TI", () => {
  comprobarError(
    () =>
      procesarErrorBDMonitoreo({
        message: "REASIGNACION_TI_PENDIENTE_DE_HISTORIAL",
      }),
    "REASIGNACION_TI_PENDIENTE_DE_HISTORIAL",
  );
});

test("22 - Bloquear eliminacion fisica", () => {
  comprobarError(
    () =>
      procesarErrorBDMonitoreo({
        message: "REGISTRO_MONITOREO_NO_ELIMINABLE",
      }),
    "REGISTRO_MONITOREO_NO_ELIMINABLE",
  );
});

test("23 - No exponer detalles internos de BD", () => {
  const original = console.error;

  try {
    console.error = () => {};

    assert.throws(
      () =>
        procesarErrorBDMonitoreo({
          code: "XX000",
          message: "DETALLE_INTERNO_CONFIDENCIAL",
        }),
      (error: unknown) => {
        assert.ok(error instanceof ErrorMonitoreo);

        assert.equal(error.codigo, "ERROR_BASE_DATOS");

        assert.equal(error.message, "No fue posible completar la operación.");

        assert.equal(
          error.message.includes("DETALLE_INTERNO_CONFIDENCIAL"),
          false,
        );

        return true;
      },
    );
  } finally {
    console.error = original;
  }
});

// =====================================================
// 5. DISPONIBILIDAD DE DESPLIEGUE
// =====================================================

test("24 - Sesion sin recursos aprobados", () => {
  const r = calcularDisponibilidadDespliegue(crearAvance());

  assert.equal(r.puede_asignar_ti, false);
  assert.equal(r.puede_implementar_individual, false);
  assert.equal(r.puede_implementar_sesion, false);
  assert.equal(r.recursos_pendientes, 4);
  assert.equal(r.motivo, "SIN_RECURSOS_APROBADOS");
});

test("25 - Permitir TI con aprobacion parcial", () => {
  const r = calcularDisponibilidadDespliegue(
    crearAvance({
      recursos_aprobados: 1,
    }),
  );

  assert.equal(r.puede_asignar_ti, true);
  assert.equal(r.puede_implementar_individual, false);
  assert.equal(r.puede_implementar_sesion, false);
});

test("26 - Impedir duplicidad de TI", () => {
  const r = calcularDisponibilidadDespliegue(
    crearAvance({
      responsable_ti_id: ID_TI,
      recursos_aprobados: 2,
      estado_despliegue: "en_despliegue",
    }),
  );

  assert.equal(r.tiene_ti, true);
  assert.equal(r.puede_asignar_ti, false);
});

test("27 - Implementacion individual con pendientes", () => {
  const r = calcularDisponibilidadDespliegue(
    crearAvance({
      responsable_ti_id: ID_TI,
      recursos_aprobados: 2,
      recursos_implementados: 1,
      estado_despliegue: "en_despliegue",
    }),
  );

  assert.equal(r.recursos_pendientes, 1);
  assert.equal(r.puede_implementar_individual, true);
  assert.equal(r.puede_implementar_sesion, false);
});

test("28 - Implementacion completa con todos aprobados", () => {
  const r = calcularDisponibilidadDespliegue(
    crearAvance({
      responsable_ti_id: ID_TI,
      recursos_aprobados: 4,
      estado_despliegue: "en_despliegue",
    }),
  );

  assert.equal(r.recursos_pendientes, 0);
  assert.equal(r.puede_implementar_individual, true);
  assert.equal(r.puede_implementar_sesion, true);
});

test("29 - Implementacion completa con avance previo", () => {
  const r = calcularDisponibilidadDespliegue(
    crearAvance({
      responsable_ti_id: ID_TI,
      recursos_aprobados: 1,
      recursos_implementados: 3,
      estado_despliegue: "en_despliegue",
    }),
  );

  assert.equal(r.recursos_pendientes, 0);
  assert.equal(r.puede_implementar_sesion, true);
});

test("30 - Sesion finalizada", () => {
  const r = calcularDisponibilidadDespliegue(
    crearAvance({
      responsable_ti_id: ID_TI,
      recursos_implementados: 4,
      estado_despliegue: "finalizado",
    }),
  );

  assert.equal(r.puede_asignar_ti, false);
  assert.equal(r.puede_implementar_individual, false);
  assert.equal(r.puede_implementar_sesion, false);
  assert.equal(r.motivo, "SESION_FINALIZADA");
});

test("31 - Sesion de evaluacion", () => {
  const r = calcularDisponibilidadDespliegue(
    crearAvance({
      tipo_sesion: "evaluacion",
      recursos_activos: 0,
      estado_despliegue: "evaluacion",
    }),
  );

  assert.equal(r.puede_asignar_ti, false);
  assert.equal(r.puede_implementar_individual, false);
  assert.equal(r.puede_implementar_sesion, false);
  assert.equal(r.motivo, "SESION_EVALUACION");
});

test("32 - Sesion inactiva", () => {
  const r = calcularDisponibilidadDespliegue(
    crearAvance({
      activo: false,
      recursos_aprobados: 4,
    }),
  );

  assert.equal(r.puede_asignar_ti, false);
  assert.equal(r.puede_implementar_individual, false);
  assert.equal(r.puede_implementar_sesion, false);
  assert.equal(r.motivo, "SESION_INACTIVA");
});

test("33 - Sesion sin recursos", () => {
  const r = calcularDisponibilidadDespliegue(
    crearAvance({
      recursos_activos: 0,
    }),
  );

  assert.equal(r.puede_asignar_ti, false);
  assert.equal(r.puede_implementar_sesion, false);
  assert.equal(r.motivo, "SESION_SIN_RECURSOS");
});

test("34 - Recursos aprobados sin TI", () => {
  const r = calcularDisponibilidadDespliegue(
    crearAvance({
      recursos_aprobados: 4,
    }),
  );

  assert.equal(r.puede_asignar_ti, true);
  assert.equal(r.puede_implementar_sesion, false);

  assert.equal(r.motivo, "TI_PENDIENTE_DE_ASIGNACION");
});

test("35 - TI asignado con recursos pendientes", () => {
  const r = calcularDisponibilidadDespliegue(
    crearAvance({
      responsable_ti_id: ID_TI,
      recursos_aprobados: 1,
      estado_despliegue: "en_despliegue",
    }),
  );

  assert.equal(r.recursos_pendientes, 3);

  assert.equal(r.motivo, "RECURSOS_PENDIENTES_DE_APROBACION");
});

test("36 - Conservar version de la sesion", () => {
  const r = calcularDisponibilidadDespliegue(crearAvance());

  assert.equal(r.updated_at, VERSION);
  assert.equal(r.sesion_id, ID_SESION);
});

test("37 - TI asignado sin recursos por implementar aprobados", () => {
  const r = calcularDisponibilidadDespliegue(
    crearAvance({
      responsable_ti_id: ID_TI,
      recursos_implementados: 1,
      recursos_aprobados: 0,
      estado_despliegue: "en_despliegue",
    }),
  );

  assert.equal(r.recursos_pendientes, 3);
  assert.equal(r.puede_implementar_individual, false);
  assert.equal(r.puede_implementar_sesion, false);
});

// =====================================================
// 6. INFORMACION LMS
// =====================================================

test("38 - Curso sin registro LMS", () => {
  const r = calcularResumenInformacionLMS(ID_CURSO, null);

  assert.equal(r.tiene_registro, false);
  assert.equal(r.tiene_programa_curricular, false);
  assert.equal(r.tiene_planificacion_base, false);
  assert.equal(r.tiene_ciclo_lms, false);
  assert.equal(r.tiene_observacion_despliegue, false);
  assert.equal(r.tiene_observacion_lms, false);
  assert.equal(r.updated_at, null);
});

test("39 - Registro LMS con campos nulos", () => {
  const r = calcularResumenInformacionLMS(ID_CURSO, lmsBase);

  assert.equal(r.tiene_registro, true);
  assert.equal(r.tiene_programa_curricular, false);
  assert.equal(r.tiene_planificacion_base, false);
  assert.equal(r.tiene_ciclo_lms, false);
});

test("40 - Programa curricular registrado", () => {
  const r = calcularResumenInformacionLMS(ID_CURSO, {
    ...lmsBase,
    programa_curricular: "Programa curricular",
  });

  assert.equal(r.tiene_programa_curricular, true);
});

test("41 - Planificacion base registrada", () => {
  const r = calcularResumenInformacionLMS(ID_CURSO, {
    ...lmsBase,
    planificacion_base: "Planificacion base",
  });

  assert.equal(r.tiene_planificacion_base, true);
});

test("42 - Ciclo LMS registrado", () => {
  const r = calcularResumenInformacionLMS(ID_CURSO, {
    ...lmsBase,
    ciclo_lms: "2027-I",
  });

  assert.equal(r.tiene_ciclo_lms, true);
});

test("43 - Observacion de despliegue registrada", () => {
  const r = calcularResumenInformacionLMS(ID_CURSO, {
    ...lmsBase,
    observacion_despliegue: "Pendiente de revision",
  });

  assert.equal(r.tiene_observacion_despliegue, true);
});

test("44 - Observacion LMS registrada", () => {
  const r = calcularResumenInformacionLMS(ID_CURSO, {
    ...lmsBase,
    observacion_lms: "Revision realizada",
  });

  assert.equal(r.tiene_observacion_lms, true);
});

test("45 - Informacion LMS completa", () => {
  const r = calcularResumenInformacionLMS(ID_CURSO, {
    ...lmsBase,
    programa_curricular: "Programa",
    planificacion_base: "Planificacion",
    ciclo_lms: "2027-I",
    observacion_despliegue: "Despliegue",
    observacion_lms: "Observacion",
  });

  assert.equal(r.tiene_registro, true);
  assert.equal(r.tiene_programa_curricular, true);
  assert.equal(r.tiene_planificacion_base, true);
  assert.equal(r.tiene_ciclo_lms, true);
  assert.equal(r.tiene_observacion_despliegue, true);
  assert.equal(r.tiene_observacion_lms, true);
});

test("46 - No considerar espacios como informacion", () => {
  const r = calcularResumenInformacionLMS(ID_CURSO, {
    ...lmsBase,
    programa_curricular: "   ",
    planificacion_base: "\n\t",
    ciclo_lms: "",
    observacion_despliegue: " ",
    observacion_lms: "\n",
  });

  assert.equal(r.tiene_programa_curricular, false);
  assert.equal(r.tiene_planificacion_base, false);
  assert.equal(r.tiene_ciclo_lms, false);
  assert.equal(r.tiene_observacion_despliegue, false);
  assert.equal(r.tiene_observacion_lms, false);
});

test("47 - Rechazar LMS de otro curso", () => {
  comprobarError(
    () =>
      calcularResumenInformacionLMS(ID_CURSO, {
        ...lmsBase,
        curso_semestre_id: ID_MONITOREO,
      }),
    "REFERENCIA_INVALIDA",
  );
});

test("48 - Rechazar identificador LMS invalido", () => {
  comprobarError(
    () => calcularResumenInformacionLMS("123", null),
    "ID_INVALIDO",
  );
});

test("49 - Conservar version LMS", () => {
  const r = calcularResumenInformacionLMS(ID_CURSO, lmsBase);

  assert.equal(r.updated_at, VERSION);
  assert.equal(r.curso_semestre_id, ID_CURSO);
});

test("50 - No modificar registro LMS original", () => {
  const registro = {
    ...lmsBase,
    programa_curricular: "  Programa  ",
  };

  const original = {
    ...registro,
  };

  calcularResumenInformacionLMS(ID_CURSO, registro);

  assert.deepEqual(registro, original);
});
