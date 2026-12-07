import test from "node:test";
import assert from "node:assert/strict";

import type { ServicioAsesorResumen } from "../src/types/asesor.ts";

import { calcularAsesoria } from "../src/utils/asesores.ts";

import {
  filtrarServiciosAsesores,
  calcularIndicadoresAsesores,
  consolidarServiciosPorAsesor,
  obtenerResumenAsesores,
} from "../src/utils/indicadores-asesores.ts";

// =============================================
// DATOS DE PRUEBA
// =============================================

function crearServicio(
  datos: Partial<ServicioAsesorResumen> = {},
): ServicioAsesorResumen {
  const servicio: ServicioAsesorResumen = {
    id: "servicio-1",
    asesor_id: "asesor-1",
    grupo_id: null,
    semestre_id: "semestre-1",
    escuela_id: "escuela-1",

    modalidad: "curso",
    cantidad: 4,
    monto_unitario: "800.00",
    monto_total: "3200.00",
    monto_desembolsado: "0.00",

    estado_administrativo: "Pendiente",
    descripcion: null,
    observacion: null,

    created_at: "2026-12-01T10:00:00Z",
    updated_at: "2026-12-01T10:00:00Z",

    asesor_nombre: "Docente TEST",
    tipo_asesor: "docente",
    asesor_activo: true,

    semestre_codigo: "2090-1",

    facultad_id: "facultad-1",
    facultad_nombre: "Ciencias de la Salud",
    escuela_nombre: "Nutrición",

    saldo_pendiente: "3200.00",
    estado_pago: "sin_desembolso",

    ...datos,
  };

  return {
    ...servicio,

    ...calcularAsesoria({
      cantidad: servicio.cantidad,
      monto_unitario: servicio.monto_unitario,
      monto_desembolsado: servicio.monto_desembolsado,
    }),
  };
}

const REGISTROS = [
  crearServicio({
    id: "servicio-1",
    monto_desembolsado: "2000.00",
  }),

  crearServicio({
    id: "servicio-2",
    cantidad: 3,
    escuela_id: "escuela-2",
    escuela_nombre: "Enfermería",
    estado_administrativo: "En proceso",
  }),

  crearServicio({
    id: "servicio-3",
    asesor_id: "asesor-2",
    asesor_nombre: "Empresa TEST",
    tipo_asesor: "empresa_externa",

    facultad_id: "facultad-2",
    facultad_nombre: "Ingeniería",

    escuela_id: "escuela-3",
    escuela_nombre: "Ingeniería Ambiental",

    modalidad: "sesion",
    cantidad: 2,
    monto_unitario: "150.00",
    monto_desembolsado: "300.00",

    estado_administrativo: "Aprobado",
  }),

  crearServicio({
    id: "servicio-4",
    asesor_id: "asesor-3",
    asesor_nombre: "Persona TEST",
    tipo_asesor: "persona_externa",

    semestre_id: "semestre-2",
    semestre_codigo: "2090-2",

    facultad_id: "facultad-3",
    facultad_nombre: "Humanidades",

    escuela_id: "escuela-4",
    escuela_nombre: "Comunicaciones",

    cantidad: 5,
  }),
];

// =============================================
// INDICADORES GENERALES
// =============================================

test("IND-ASE-01. Cuenta asesores sin duplicarlos", () => {
  const resultado = calcularIndicadoresAsesores(REGISTROS);

  assert.equal(resultado.total_asesores, 3);
  assert.equal(resultado.total_servicios, 4);
});

test("IND-ASE-02. Cuenta tipos de asesores", () => {
  const resultado = calcularIndicadoresAsesores(REGISTROS);

  assert.equal(resultado.total_docentes_asesores, 1);
  assert.equal(resultado.total_personas_externas, 1);
  assert.equal(resultado.total_empresas_externas, 1);
});

test("IND-ASE-03. Cuenta facultades y escuelas", () => {
  const resultado = calcularIndicadoresAsesores(REGISTROS);

  assert.equal(resultado.total_facultades, 3);
  assert.equal(resultado.total_escuelas, 4);
});

test("IND-ASE-04. Consolida cursos y sesiones", () => {
  const resultado = calcularIndicadoresAsesores(REGISTROS);

  assert.equal(resultado.cantidad_cursos, 12);
  assert.equal(resultado.cantidad_sesiones, 2);
});

test("IND-ASE-05. Consolida importes por modalidad", () => {
  const resultado = calcularIndicadoresAsesores(REGISTROS);

  assert.equal(resultado.monto_cursos, "9600.00");
  assert.equal(resultado.monto_sesiones, "300.00");
});

test("IND-ASE-06. Consolida importes monetarios", () => {
  const resultado = calcularIndicadoresAsesores(REGISTROS);

  assert.equal(resultado.monto_total, "9900.00");
  assert.equal(resultado.monto_desembolsado, "2300.00");
  assert.equal(resultado.saldo_pendiente, "7600.00");
});

test("IND-ASE-07. Consolida estados administrativos", () => {
  const resultado = calcularIndicadoresAsesores(REGISTROS);

  assert.equal(resultado.servicios_pendientes, 2);
  assert.equal(resultado.servicios_en_proceso, 1);
  assert.equal(resultado.servicios_aprobados, 1);
});

test("IND-ASE-08. Consolida estados financieros", () => {
  const resultado = calcularIndicadoresAsesores(REGISTROS);

  assert.equal(resultado.servicios_sin_desembolso, 2);
  assert.equal(resultado.servicios_pago_parcial, 1);
  assert.equal(resultado.servicios_pagados, 1);
  assert.equal(resultado.servicios_sin_importe, 0);
});

test("IND-ASE-09. Permite indicadores sin registros", () => {
  const resultado = calcularIndicadoresAsesores([]);

  assert.equal(resultado.total_asesores, 0);
  assert.equal(resultado.total_servicios, 0);
  assert.equal(resultado.monto_total, "0.00");
  assert.equal(resultado.monto_desembolsado, "0.00");
  assert.equal(resultado.saldo_pendiente, "0.00");
});

// =============================================
// FILTROS
// =============================================

test("IND-ASE-10. Filtra por semestre", () => {
  const resultado = filtrarServiciosAsesores(REGISTROS, {
    semestre_id: "semestre-1",
  });

  assert.equal(resultado.length, 3);
});

test("IND-ASE-11. Filtra por facultad", () => {
  const resultado = filtrarServiciosAsesores(REGISTROS, {
    facultad_id: "facultad-1",
  });

  assert.equal(resultado.length, 2);
});

test("IND-ASE-12. Filtra por escuela", () => {
  const resultado = filtrarServiciosAsesores(REGISTROS, {
    escuela_id: "escuela-2",
  });

  assert.equal(resultado.length, 1);
  assert.equal(resultado[0].id, "servicio-2");
});

test("IND-ASE-13. Filtra por asesor", () => {
  const resultado = filtrarServiciosAsesores(REGISTROS, {
    asesor_id: "asesor-1",
  });

  assert.equal(resultado.length, 2);
});

test("IND-ASE-14. Filtra por tipo de asesor", () => {
  const resultado = filtrarServiciosAsesores(REGISTROS, {
    tipo_asesor: "empresa_externa",
  });

  assert.equal(resultado.length, 1);
  assert.equal(resultado[0].asesor_id, "asesor-2");
});

test("IND-ASE-15. Filtra por modalidad", () => {
  const resultado = filtrarServiciosAsesores(REGISTROS, {
    modalidad: "sesion",
  });

  assert.equal(resultado.length, 1);
});

test("IND-ASE-16. Filtra estado administrativo", () => {
  const resultado = filtrarServiciosAsesores(REGISTROS, {
    estado_administrativo: "Aprobado",
  });

  assert.equal(resultado.length, 1);
});

test("IND-ASE-17. Filtra estado financiero", () => {
  const resultado = filtrarServiciosAsesores(REGISTROS, {
    estado_pago: "parcial",
  });

  assert.equal(resultado.length, 1);
  assert.equal(resultado[0].id, "servicio-1");
});

test("IND-ASE-18. Busca sin distinguir acentos", () => {
  const resultado = filtrarServiciosAsesores(REGISTROS, {
    busqueda: "nutricion",
  });

  assert.equal(resultado.length, 1);
  assert.equal(resultado[0].id, "servicio-1");
});

test("IND-ASE-19. Busca mediante varias palabras", () => {
  const resultado = filtrarServiciosAsesores(REGISTROS, {
    busqueda: "ambiental empresa",
  });

  assert.equal(resultado.length, 1);
  assert.equal(resultado[0].id, "servicio-3");
});

test("IND-ASE-20. Combina varios filtros", () => {
  const resultado = filtrarServiciosAsesores(REGISTROS, {
    semestre_id: "semestre-1",
    modalidad: "curso",
    estado_pago: "sin_desembolso",
  });

  assert.equal(resultado.length, 1);
  assert.equal(resultado[0].id, "servicio-2");
});

// =============================================
// CONSOLIDACION POR ASESOR
// =============================================

test("IND-ASE-21. Consolida servicios por asesor", () => {
  const resultado = consolidarServiciosPorAsesor(REGISTROS);

  assert.equal(resultado.length, 3);

  const docente = resultado.find(
    (registro) => registro.asesor_id === "asesor-1",
  );

  assert.equal(docente?.total_servicios, 2);
  assert.equal(docente?.cantidad_cursos, 7);
  assert.equal(docente?.monto_total, "5600.00");
  assert.equal(docente?.monto_desembolsado, "2000.00");
  assert.equal(docente?.saldo_pendiente, "3600.00");
});

test("IND-ASE-22. Ordena por importe reconocido", () => {
  const resultado = consolidarServiciosPorAsesor(REGISTROS);

  assert.equal(resultado[0].asesor_id, "asesor-1");
  assert.equal(resultado[1].asesor_id, "asesor-3");
  assert.equal(resultado[2].asesor_id, "asesor-2");
});

test("IND-ASE-23. Consolida informacion filtrada", () => {
  const resultado = obtenerResumenAsesores(REGISTROS, {
    semestre_id: "semestre-1",
  });

  assert.equal(resultado.servicios.length, 3);
  assert.equal(resultado.indicadores.total_asesores, 2);

  assert.equal(resultado.indicadores.monto_total, "5900.00");

  assert.equal(resultado.indicadores.monto_desembolsado, "2300.00");

  assert.equal(resultado.indicadores.saldo_pendiente, "3600.00");

  assert.equal(resultado.consolidado_asesores.length, 2);
});

// =============================================
// INTEGRIDAD DE LOS INDICADORES
// =============================================

test("IND-ASE-24. Rechaza servicios duplicados", () => {
  assert.throws(
    () => calcularIndicadoresAsesores([REGISTROS[0], REGISTROS[0]]),
    /SERVICIO_ASESOR_DUPLICADO/,
  );
});

test("IND-ASE-25. Detecta importe total inconsistente", () => {
  assert.throws(
    () =>
      calcularIndicadoresAsesores([
        {
          ...REGISTROS[0],
          monto_total: "9999.00",
        },
      ]),
    /SERVICIO_ASESOR_ECONOMICAMENTE_INCONSISTENTE/,
  );
});

test("IND-ASE-26. Detecta saldo pendiente inconsistente", () => {
  assert.throws(
    () =>
      calcularIndicadoresAsesores([
        {
          ...REGISTROS[0],
          saldo_pendiente: "9999.00",
        },
      ]),
    /SERVICIO_ASESOR_ECONOMICAMENTE_INCONSISTENTE/,
  );
});

test("IND-ASE-27. Detecta estado financiero inconsistente", () => {
  assert.throws(
    () =>
      calcularIndicadoresAsesores([
        {
          ...REGISTROS[0],
          estado_pago: "pagado",
        },
      ]),
    /SERVICIO_ASESOR_ECONOMICAMENTE_INCONSISTENTE/,
  );
});
