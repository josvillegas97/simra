import test from "node:test";
import assert from "node:assert/strict";

import type { FuentesReporteCostosCiclo } from "../src/types/reporte-costos-ciclo.ts";

import {
  calcularCostoComponenteReporte,
  consolidarCostosPorCurso,
  FILTROS_REPORTE_COSTOS_INICIALES,
  obtenerAnioSemestreReporte,
  construirCatalogosReporteCostos,
  validarFiltrosReporteCostos,
  obtenerSemestresReporte,
  filtrarCostosPorCurso,
  calcularIndicadoresCursosReporte,
  obtenerEtiquetaCicloReporte,
  agruparCostosPorCiclo,
  calcularTotalesCursosReporte,
  filtrarAsesoriasReporte,
  calcularAsesoriasReporte,
  completarIndicadoresEconomicos,
  obtenerPresupuestoPeriodoReporte,
  generarReporteCostosCiclo,
} from "../src/utils/reportes-costos-ciclo.ts";

// =============================================
// DATOS FICTICIOS EN MEMORIA
// =============================================

function crearFuentes(): FuentesReporteCostosCiclo {
  return {
    semestres: [
      {
        id: "S1",
        codigo: "2090-1",
        inicio: "2090-01-01",
        fin: "2090-07-31",
      },
    ],

    facultades: [
      {
        id: "F1",
        nombre: "Facultad TEST",
      },
    ],

    escuelas: [
      {
        id: "E1",
        facultad_id: "F1",
        nombre: "Escuela TEST",
      },
    ],

    cursos: [
      {
        curso_semestre_id: "CS1",
        curso_id: "C1",
        semestre_id: "S1",
        facultad_id: "F1",
        escuela_id: "E1",
        nombre: "Curso A",
        ciclo: 2,
      },
      {
        curso_semestre_id: "CS2",
        curso_id: "C2",
        semestre_id: "S1",
        facultad_id: "F1",
        escuela_id: "E1",
        nombre: "Curso B",
        ciclo: 4,
      },
      {
        curso_semestre_id: "CS3",
        curso_id: "C3",
        semestre_id: "S1",
        facultad_id: "F1",
        escuela_id: "E1",
        nombre: "Curso C",
        ciclo: 4,
      },
    ],

    componentes: [
      {
        id: "CO1",
        curso_semestre_id: "CS1",
        cantidad: "1",
        monto_unitario: "800.00",
      },
      {
        id: "CO2",
        curso_semestre_id: "CS1",
        cantidad: "2",
        monto_unitario: "300.00",
      },
      {
        id: "CO3",
        curso_semestre_id: "CS1",
        cantidad: "4",
        monto_unitario: "150.00",
      },
      {
        id: "CO4",
        curso_semestre_id: "CS2",
        cantidad: "1",
        monto_unitario: "1200.00",
      },
    ],

    asignaciones: [
      {
        id: "A1",
        curso_semestre_id: "CS1",
      },
      {
        id: "A2",
        curso_semestre_id: "CS1",
      },
    ],

    trabajos: [
      {
        id: "T1",
        asignacion_id: "A1",
        componente_id: "CO1",
      },
      {
        id: "T2",
        asignacion_id: "A2",
        componente_id: "CO2",
      },
    ],

    remuneraciones: [
      {
        id: "R1",
        trabajo_id: "T1",
        monto_base: "300.00",
        monto_descuento: "0.00",
        monto: "300.00",
        monto_desembolsado: "300.00",
      },
      {
        id: "R2",
        trabajo_id: "T2",
        monto_base: "300.00",
        monto_descuento: "60.00",
        monto: "240.00",
        monto_desembolsado: "150.00",
      },
    ],

    asesorias: [
      {
        id: "AS1",
        semestre_id: "S1",
        escuela_id: "E1",
        monto_total: "900.00",
        monto_desembolsado: "300.00",
      },
    ],

    montos_diseno: [
      {
        id: "MD1",
        semestre_id: "S1",
        concepto: "equipo_extras",
        monto_asignado: "300.00",
      },
      {
        id: "MD2",
        semestre_id: "S1",
        concepto: "disenadores_externos",
        monto_asignado: "150.00",
      },
    ],

    presupuestos: [
      {
        id: "P1",
        semestre_id: "S1",
        monto_asignado: "5000.00",
      },
    ],
  };
}

// =============================================
// COSTOS DE COMPONENTES
// =============================================

test("RCC-01. Calcula costo de componente", () => {
  assert.equal(calcularCostoComponenteReporte("2", "300.00"), 60000n);
});

test("RCC-02. Mantiene precision monetaria", () => {
  assert.equal(calcularCostoComponenteReporte("3.00", "100.01"), 30003n);
});

test("RCC-03. Rechaza cantidad negativa", () => {
  assert.throws(
    () => calcularCostoComponenteReporte("-1", "100.00"),
    /CANTIDAD_COMPONENTE_REPORTE_INVALIDA/,
  );
});

test("RCC-04. Rechaza tarifa negativa", () => {
  assert.throws(
    () => calcularCostoComponenteReporte("1", "-100.00"),
    /IMPORTE_DISTRIBUCION_INVALIDO/,
  );
});

// =============================================
// CONSOLIDACION ECONOMICA
// =============================================

test("RCC-05. Genera una fila por curso", () => {
  const resultado = consolidarCostosPorCurso(crearFuentes());

  assert.equal(resultado.cursos.length, 3);
});

test("RCC-06. Consolida componentes sin duplicar", () => {
  const resultado = consolidarCostosPorCurso(crearFuentes());

  const curso = resultado.cursos.find((c) => c.curso_semestre_id === "CS1")!;

  assert.equal(curso.cantidad_componentes, 3);

  assert.equal(curso.costo_materiales, "2000.00");
});

test("RCC-07. Consolida remuneraciones", () => {
  const resultado = consolidarCostosPorCurso(crearFuentes());

  const curso = resultado.cursos.find((c) => c.curso_semestre_id === "CS1")!;

  assert.equal(curso.cantidad_trabajos, 2);

  assert.equal(curso.cantidad_remuneraciones, 2);

  assert.equal(curso.remuneracion_base, "600.00");

  assert.equal(curso.descuentos_docentes, "60.00");

  assert.equal(curso.pago_docentes, "540.00");
});

test("RCC-08. Calcula desembolsado y pendiente", () => {
  const resultado = consolidarCostosPorCurso(crearFuentes());

  const curso = resultado.cursos.find((c) => c.curso_semestre_id === "CS1")!;

  assert.equal(curso.desembolsado_docentes, "450.00");

  assert.equal(curso.pendiente_docentes, "90.00");
});

test("RCC-09. Calcula saldo a favor", () => {
  const resultado = consolidarCostosPorCurso(crearFuentes());

  const curso = resultado.cursos.find((c) => c.curso_semestre_id === "CS1")!;

  assert.equal(curso.saldo_a_favor, "1460.00");
});

test("RCC-10. Identifica curso sin valorizar", () => {
  const resultado = consolidarCostosPorCurso(crearFuentes());

  const curso = resultado.cursos.find((c) => c.curso_semestre_id === "CS3")!;

  assert.equal(curso.estado_valorizacion, "sin_valorizar");

  assert.equal(curso.costo_materiales, null);

  assert.equal(curso.saldo_a_favor, null);
});

test("RCC-11. Identifica curso sin remuneraciones", () => {
  const resultado = consolidarCostosPorCurso(crearFuentes());

  const curso = resultado.cursos.find((c) => c.curso_semestre_id === "CS2")!;

  assert.equal(curso.pago_docentes, "0.00");

  assert.equal(curso.saldo_a_favor, "1200.00");
});

// =============================================
// DISTRIBUCION DE DISENO
// =============================================

test("RCC-12. Distribuye montos de diseño", () => {
  const resultado = consolidarCostosPorCurso(crearFuentes());

  for (const curso of resultado.cursos) {
    assert.equal(curso.equipo_extras, "100.00");

    assert.equal(curso.disenadores_externos, "50.00");

    assert.equal(curso.total_diseno, "150.00");
  }
});

test("RCC-13. Conserva concepto no registrado", () => {
  const fuentes = crearFuentes();

  fuentes.montos_diseno = fuentes.montos_diseno.filter(
    (m) => m.concepto === "equipo_extras",
  );

  const resultado = consolidarCostosPorCurso(fuentes);

  for (const curso of resultado.cursos) {
    assert.equal(curso.equipo_extras, "100.00");

    assert.equal(curso.disenadores_externos, null);

    assert.equal(curso.total_diseno, null);
  }
});

test("RCC-14. Distingue monto cero de desconocido", () => {
  const fuentes = crearFuentes();

  fuentes.montos_diseno[1].monto_asignado = "0.00";

  const resultado = consolidarCostosPorCurso(fuentes);

  for (const curso of resultado.cursos) {
    assert.equal(curso.disenadores_externos, "0.00");

    assert.equal(curso.total_diseno, "100.00");
  }
});

test("RCC-15. Conserva montos de semestre sin cursos", () => {
  const fuentes = crearFuentes();

  fuentes.cursos = [];

  fuentes.componentes = [];

  fuentes.asignaciones = [];

  fuentes.trabajos = [];

  fuentes.remuneraciones = [];

  const resultado = consolidarCostosPorCurso(fuentes);

  assert.equal(resultado.cursos.length, 0);

  assert.equal(resultado.importes_no_distribuidos.length, 2);

  assert.equal(resultado.importes_no_distribuidos[0].monto, "300.00");

  assert.equal(resultado.importes_no_distribuidos[1].monto, "150.00");
});

// =============================================
// INTEGRIDAD DE LAS RELACIONES
// =============================================

test("RCC-16. Rechaza curso duplicado", () => {
  const fuentes = crearFuentes();

  fuentes.cursos.push(fuentes.cursos[0]);

  assert.throws(
    () => consolidarCostosPorCurso(fuentes),
    /CURSO_SEMESTRE_REPORTE_DUPLICADO/,
  );
});

test("RCC-17. Rechaza componente duplicado", () => {
  const fuentes = crearFuentes();

  fuentes.componentes.push(fuentes.componentes[0]);

  assert.throws(
    () => consolidarCostosPorCurso(fuentes),
    /COMPONENTE_REPORTE_DUPLICADO/,
  );
});

test("RCC-18. Rechaza componente sin curso", () => {
  const fuentes = crearFuentes();

  fuentes.componentes[0].curso_semestre_id = "INEXISTENTE";

  assert.throws(
    () => consolidarCostosPorCurso(fuentes),
    /COMPONENTE_CURSO_INCONSISTENTE/,
  );
});

test("RCC-19. Rechaza trabajo con componente incompatible", () => {
  const fuentes = crearFuentes();

  fuentes.trabajos[0].componente_id = "CO4";

  assert.throws(
    () => consolidarCostosPorCurso(fuentes),
    /TRABAJO_CURSO_COMPONENTE_INCOMPATIBLE/,
  );
});

test("RCC-20. Rechaza remuneracion sin trabajo", () => {
  const fuentes = crearFuentes();

  fuentes.remuneraciones[0].trabajo_id = "INEXISTENTE";

  assert.throws(
    () => consolidarCostosPorCurso(fuentes),
    /REMUNERACION_TRABAJO_INCONSISTENTE/,
  );
});

test("RCC-21. Rechaza remuneracion duplicada", () => {
  const fuentes = crearFuentes();

  fuentes.remuneraciones.push(fuentes.remuneraciones[0]);

  assert.throws(
    () => consolidarCostosPorCurso(fuentes),
    /REMUNERACION_REPORTE_DUPLICADA/,
  );
});

test("RCC-22. Rechaza dos remuneraciones por trabajo", () => {
  const fuentes = crearFuentes();

  fuentes.remuneraciones.push({
    ...fuentes.remuneraciones[0],
    id: "R3",
  });

  assert.throws(
    () => consolidarCostosPorCurso(fuentes),
    /TRABAJO_CON_REMUNERACION_DUPLICADA/,
  );
});

test("RCC-23. Rechaza exceso de desembolso", () => {
  const fuentes = crearFuentes();

  fuentes.remuneraciones[0].monto_desembolsado = "350.00";

  assert.throws(
    () => consolidarCostosPorCurso(fuentes),
    /REMUNERACION_CON_EXCESO_DE_PAGO/,
  );
});

test("RCC-24. Rechaza descuento inconsistente", () => {
  const fuentes = crearFuentes();

  fuentes.remuneraciones[1].monto_descuento = "30.00";

  assert.throws(
    () => consolidarCostosPorCurso(fuentes),
    /REMUNERACION_DESCUENTO_INCONSISTENTE/,
  );
});

test("RCC-25. Rechaza concepto de diseño duplicado", () => {
  const fuentes = crearFuentes();

  fuentes.montos_diseno.push({
    ...fuentes.montos_diseno[0],
    id: "MD3",
  });

  assert.throws(
    () => consolidarCostosPorCurso(fuentes),
    /CONCEPTO_DISENO_SEMESTRE_DUPLICADO/,
  );
});

test("RCC-26. No modifica las fuentes originales", () => {
  const fuentes = crearFuentes();

  const original = JSON.stringify(fuentes);

  consolidarCostosPorCurso(fuentes);

  assert.equal(JSON.stringify(fuentes), original);
});

// =============================================
// CATALOGOS Y FILTROS DEL REPORTE
// =============================================

test("RCC-27. Obtiene anio academico", () => {
  const fuentes = crearFuentes();

  assert.equal(obtenerAnioSemestreReporte(fuentes.semestres[0]), 2090);
});

test("RCC-28. Rechaza codigo de semestre invalido", () => {
  const fuentes = crearFuentes();

  fuentes.semestres[0].codigo = "INVALIDO";

  assert.throws(
    () => obtenerAnioSemestreReporte(fuentes.semestres[0]),
    /CODIGO_SEMESTRE_REPORTE_INVALIDO/,
  );
});

test("RCC-29. Construye catalogos academicos", () => {
  const catalogos = construirCatalogosReporteCostos(crearFuentes());

  assert.deepEqual(catalogos.anios, [2090]);

  assert.deepEqual(catalogos.ciclos, [2, 4]);

  assert.equal(catalogos.semestres.length, 1);

  assert.equal(catalogos.facultades.length, 1);

  assert.equal(catalogos.escuelas.length, 1);
});

test("RCC-30. Permite filtros vacios", () => {
  const catalogos = construirCatalogosReporteCostos(crearFuentes());

  assert.deepEqual(
    validarFiltrosReporteCostos({}, catalogos),

    FILTROS_REPORTE_COSTOS_INICIALES,
  );
});

test("RCC-31. Valida filtros academicos", () => {
  const catalogos = construirCatalogosReporteCostos(crearFuentes());

  const filtros = validarFiltrosReporteCostos(
    {
      anio: 2090,
      semestre_id: "S1",
      facultad_id: "F1",
      escuela_id: "E1",
      ciclo: 4,
    },
    catalogos,
  );

  assert.equal(filtros.anio, 2090);

  assert.equal(filtros.semestre_id, "S1");

  assert.equal(filtros.ciclo, 4);
});

test("RCC-32. Rechaza anio inexistente", () => {
  const catalogos = construirCatalogosReporteCostos(crearFuentes());

  assert.throws(
    () =>
      validarFiltrosReporteCostos(
        {
          anio: 2026,
        },
        catalogos,
      ),

    /ANIO_REPORTE_NO_DISPONIBLE/,
  );
});

test("RCC-33. Rechaza semestre inexistente", () => {
  const catalogos = construirCatalogosReporteCostos(crearFuentes());

  assert.throws(
    () =>
      validarFiltrosReporteCostos(
        {
          semestre_id: "INEXISTENTE",
        },
        catalogos,
      ),

    /SEMESTRE_REPORTE_NO_DISPONIBLE/,
  );
});

test("RCC-34. Rechaza facultad inexistente", () => {
  const catalogos = construirCatalogosReporteCostos(crearFuentes());

  assert.throws(
    () =>
      validarFiltrosReporteCostos(
        {
          facultad_id: "INEXISTENTE",
        },
        catalogos,
      ),

    /FACULTAD_REPORTE_NO_DISPONIBLE/,
  );
});

test("RCC-35. Rechaza escuela inexistente", () => {
  const catalogos = construirCatalogosReporteCostos(crearFuentes());

  assert.throws(
    () =>
      validarFiltrosReporteCostos(
        {
          escuela_id: "INEXISTENTE",
        },
        catalogos,
      ),

    /ESCUELA_REPORTE_NO_DISPONIBLE/,
  );
});

test("RCC-36. Rechaza ciclo inexistente", () => {
  const catalogos = construirCatalogosReporteCostos(crearFuentes());

  assert.throws(
    () =>
      validarFiltrosReporteCostos(
        {
          ciclo: 10,
        },
        catalogos,
      ),

    /CICLO_REPORTE_NO_DISPONIBLE/,
  );
});

test("RCC-37. Rechaza ciclo fraccionario", () => {
  const catalogos = construirCatalogosReporteCostos(crearFuentes());

  assert.throws(
    () =>
      validarFiltrosReporteCostos(
        {
          ciclo: 2.5,
        },
        catalogos,
      ),

    /FILTRO_REPORTE_INVALIDO/,
  );
});

test("RCC-38. Rechaza escuela de otra facultad", () => {
  const fuentes = crearFuentes();

  fuentes.facultades.push({
    id: "F2",
    nombre: "Otra facultad",
  });

  const catalogos = construirCatalogosReporteCostos(fuentes);

  assert.throws(
    () =>
      validarFiltrosReporteCostos(
        {
          facultad_id: "F2",
          escuela_id: "E1",
        },
        catalogos,
      ),

    /ESCUELA_FACULTAD_REPORTE_INCOMPATIBLE/,
  );
});

test("RCC-39. Rechaza semestre de otro anio", () => {
  const fuentes = crearFuentes();

  fuentes.semestres.push({
    id: "S2",
    codigo: "2091-1",
    inicio: "2091-01-01",
    fin: "2091-07-31",
  });

  const catalogos = construirCatalogosReporteCostos(fuentes);

  assert.throws(
    () =>
      validarFiltrosReporteCostos(
        {
          anio: 2091,
          semestre_id: "S1",
        },
        catalogos,
      ),

    /SEMESTRE_ANIO_REPORTE_INCOMPATIBLE/,
  );
});

// =============================================
// APLICACION DE FILTROS
// =============================================

test("RCC-40. Obtiene semestres del periodo", () => {
  const fuentes = crearFuentes();

  const semestres = obtenerSemestresReporte(fuentes.semestres, {
    ...FILTROS_REPORTE_COSTOS_INICIALES,
    anio: 2090,
  });

  assert.equal(semestres.length, 1);

  assert.equal(semestres[0].id, "S1");
});

test("RCC-41. Filtra cursos por ciclo", () => {
  const fuentes = crearFuentes();

  const { cursos } = consolidarCostosPorCurso(fuentes);

  const filtrados = filtrarCostosPorCurso(cursos, fuentes.semestres, {
    ...FILTROS_REPORTE_COSTOS_INICIALES,
    ciclo: 4,
  });

  assert.equal(filtrados.length, 2);

  assert.ok(filtrados.every((curso) => curso.ciclo === 4));
});

test("RCC-42. Filtra cursos por escuela", () => {
  const fuentes = crearFuentes();

  const { cursos } = consolidarCostosPorCurso(fuentes);

  const filtrados = filtrarCostosPorCurso(cursos, fuentes.semestres, {
    ...FILTROS_REPORTE_COSTOS_INICIALES,
    escuela_id: "E1",
  });

  assert.equal(filtrados.length, 3);
});

test("RCC-43. Conserva distribucion al filtrar", () => {
  const fuentes = crearFuentes();

  const { cursos } = consolidarCostosPorCurso(fuentes);

  const filtrados = filtrarCostosPorCurso(cursos, fuentes.semestres, {
    ...FILTROS_REPORTE_COSTOS_INICIALES,
    ciclo: 2,
  });

  const resultado = calcularIndicadoresCursosReporte(filtrados);

  assert.equal(resultado.equipo_extras, "100.00");

  assert.equal(resultado.disenadores_externos, "50.00");

  assert.equal(resultado.total_diseno, "150.00");
});

test("RCC-44. Permite seleccion sin resultados", () => {
  const fuentes = crearFuentes();

  const { cursos } = consolidarCostosPorCurso(fuentes);

  const filtrados = filtrarCostosPorCurso(cursos, fuentes.semestres, {
    ...FILTROS_REPORTE_COSTOS_INICIALES,
    anio: 2091,
  });

  assert.deepEqual(filtrados, []);
});

// =============================================
// INDICADORES ECONOMICOS
// =============================================

test("RCC-45. Consolida indicadores academicos", () => {
  const { cursos } = consolidarCostosPorCurso(crearFuentes());

  const resultado = calcularIndicadoresCursosReporte(cursos);

  assert.equal(resultado.cantidad_cursos, 3);

  assert.equal(resultado.cursos_valorizados, 2);

  assert.equal(resultado.cursos_sin_valorizar, 1);

  assert.equal(resultado.cantidad_componentes, 4);
});

test("RCC-46. Distingue costo conocido de completo", () => {
  const { cursos } = consolidarCostosPorCurso(crearFuentes());

  const resultado = calcularIndicadoresCursosReporte(cursos);

  assert.equal(resultado.costo_materiales_conocido, "3200.00");

  assert.equal(resultado.costo_materiales, null);

  assert.equal(resultado.valorizacion_completa, false);

  assert.equal(resultado.saldo_a_favor, null);
});

test("RCC-47. Calcula costo completo de seleccion valorizada", () => {
  const { cursos } = consolidarCostosPorCurso(crearFuentes());

  const resultado = calcularIndicadoresCursosReporte(
    cursos.filter((curso) => curso.estado_valorizacion === "valorizado"),
  );

  assert.equal(resultado.costo_materiales, "3200.00");

  assert.equal(resultado.valorizacion_completa, true);

  assert.equal(resultado.saldo_a_favor, "2660.00");
});

test("RCC-48. Consolida remuneraciones y desembolsos", () => {
  const { cursos } = consolidarCostosPorCurso(crearFuentes());

  const resultado = calcularIndicadoresCursosReporte(cursos);

  assert.equal(resultado.remuneracion_base, "600.00");

  assert.equal(resultado.descuentos_docentes, "60.00");

  assert.equal(resultado.pago_docentes, "540.00");

  assert.equal(resultado.desembolsado_docentes, "450.00");

  assert.equal(resultado.pendiente_docentes, "90.00");
});

test("RCC-49. Conserva total asignado a diseño", () => {
  const { cursos } = consolidarCostosPorCurso(crearFuentes());

  const resultado = calcularIndicadoresCursosReporte(cursos);

  assert.equal(resultado.equipo_extras, "300.00");

  assert.equal(resultado.disenadores_externos, "150.00");

  assert.equal(resultado.total_diseno, "450.00");
});

test("RCC-50. Conserva proyeccion pendiente", () => {
  const { cursos } = consolidarCostosPorCurso(crearFuentes());

  const resultado = calcularIndicadoresCursosReporte(cursos);

  assert.equal(resultado.pago_asesores, null);

  assert.equal(resultado.gasto_proyectado, null);

  assert.equal(resultado.saldo_final_proyectado, null);

  assert.equal(resultado.proyeccion_completa, false);
});

test("RCC-51. Calcula indicadores sin cursos", () => {
  const resultado = calcularIndicadoresCursosReporte([]);

  assert.equal(resultado.cantidad_cursos, 0);

  assert.equal(resultado.costo_materiales_conocido, "0.00");

  assert.equal(resultado.costo_materiales, null);

  assert.equal(resultado.total_diseno, null);

  assert.equal(resultado.valorizacion_completa, false);
});

// =============================================
// AGRUPACION POR CICLO
// =============================================

test("RCC-52. Agrupa cursos por ciclo", () => {
  const { cursos } = consolidarCostosPorCurso(crearFuentes());

  const filas = agruparCostosPorCiclo(cursos);

  assert.equal(filas.length, 2);

  assert.equal(filas[0].ciclo, 2);

  assert.equal(filas[0].cantidad_cursos, 1);

  assert.equal(filas[1].ciclo, 4);

  assert.equal(filas[1].cantidad_cursos, 2);
});

test("RCC-53. Calcula indicadores de cada ciclo", () => {
  const { cursos } = consolidarCostosPorCurso(crearFuentes());

  const filas = agruparCostosPorCiclo(cursos);

  assert.equal(filas[0].costo_materiales, "2000.00");

  assert.equal(filas[0].saldo_a_favor, "1460.00");

  assert.equal(filas[1].costo_materiales, null);

  assert.equal(filas[1].costo_materiales_conocido, "1200.00");

  assert.equal(filas[1].total_diseno, "300.00");
});

test("RCC-54. Genera etiquetas de ciclos", () => {
  assert.equal(obtenerEtiquetaCicloReporte(2), "Ciclo 2");

  assert.equal(obtenerEtiquetaCicloReporte(0), "Sin ciclo");
});

test("RCC-55. Ubica cursos sin ciclo al final", () => {
  const fuentes = crearFuentes();

  fuentes.cursos[2].ciclo = 0;

  const { cursos } = consolidarCostosPorCurso(fuentes);

  const filas = agruparCostosPorCiclo(cursos);

  assert.deepEqual(
    filas.map((fila) => fila.ciclo),
    [2, 4, 0],
  );
});

test("RCC-56. Rechaza duplicados en agrupacion", () => {
  const { cursos } = consolidarCostosPorCurso(crearFuentes());

  assert.throws(
    () => agruparCostosPorCiclo([...cursos, cursos[0]]),

    /CURSO_AGRUPACION_REPORTE_DUPLICADO/,
  );
});

// =============================================
// TOTALES DEL REPORTE
// =============================================

test("RCC-57. Calcula totales academicos", () => {
  const { cursos } = consolidarCostosPorCurso(crearFuentes());

  const resultado = calcularTotalesCursosReporte(cursos);

  assert.equal(resultado.cantidad_semestres, 1);

  assert.equal(resultado.cantidad_facultades, 1);

  assert.equal(resultado.cantidad_escuelas, 1);

  assert.equal(resultado.cantidad_ciclos, 2);
});

test("RCC-58. Conserva total economico al agrupar", () => {
  const { cursos } = consolidarCostosPorCurso(crearFuentes());

  const filas = agruparCostosPorCiclo(cursos);

  const total = calcularTotalesCursosReporte(cursos);

  assert.equal(
    filas.reduce((acumulado, fila) => acumulado + fila.cantidad_cursos, 0),

    total.cantidad_cursos,
  );

  assert.equal(total.total_diseno, "450.00");

  assert.deepEqual(
    filas.map((fila) => fila.total_diseno),
    ["150.00", "300.00"],
  );
});

test("RCC-59. No modifica cursos al filtrar y agrupar", () => {
  const fuentes = crearFuentes();

  const { cursos } = consolidarCostosPorCurso(fuentes);

  const original = JSON.stringify(cursos);

  const filtrados = filtrarCostosPorCurso(cursos, fuentes.semestres, {
    ...FILTROS_REPORTE_COSTOS_INICIALES,
    ciclo: 4,
  });

  agruparCostosPorCiclo(filtrados);

  calcularTotalesCursosReporte(cursos);

  assert.equal(JSON.stringify(cursos), original);
});

// =============================================
// INTEGRACION DE ASESORIAS
// =============================================

test("RCC-60. Consolida asesorias reconocidas", () => {
  const resultado = calcularAsesoriasReporte(crearFuentes().asesorias);

  assert.equal(resultado.pago_asesores, "900.00");

  assert.equal(resultado.desembolsado_asesores, "300.00");

  assert.equal(resultado.pendiente_asesores, "600.00");
});

test("RCC-61. No distribuye asesorias por ciclo", () => {
  const resultado = calcularAsesoriasReporte(crearFuentes().asesorias, true);

  assert.equal(resultado.pago_asesores, null);

  assert.equal(resultado.metodo_distribucion_asesores, "sin_distribuir");
});

test("RCC-62. Conserva ausencia de asesorias", () => {
  const resultado = calcularAsesoriasReporte([]);

  assert.equal(resultado.pago_asesores, "0.00");

  assert.equal(resultado.pendiente_asesores, "0.00");
});

test("RCC-63. Conserva importe de asesoria desconocido", () => {
  const fuentes = crearFuentes();

  fuentes.asesorias[0].monto_total = null;

  const resultado = calcularAsesoriasReporte(fuentes.asesorias);

  assert.equal(resultado.pago_asesores, null);

  assert.equal(resultado.desembolsado_asesores, "300.00");

  assert.equal(resultado.pendiente_asesores, null);
});

test("RCC-64. Rechaza exceso de desembolso de asesoria", () => {
  const fuentes = crearFuentes();

  fuentes.asesorias[0].monto_desembolsado = "1000.00";

  assert.throws(
    () => calcularAsesoriasReporte(fuentes.asesorias),
    /ASESORIA_CON_EXCESO_DE_PAGO/,
  );
});

test("RCC-65. Filtra asesorias por escuela", () => {
  const fuentes = crearFuentes();

  const resultado = filtrarAsesoriasReporte(fuentes, {
    ...FILTROS_REPORTE_COSTOS_INICIALES,

    escuela_id: "E1",
  });

  assert.equal(resultado.length, 1);

  assert.equal(resultado[0].id, "AS1");
});

// =============================================
// INTEGRACION DE PRESUPUESTOS
// =============================================

test("RCC-66. Obtiene presupuesto semestral", () => {
  const resultado = obtenerPresupuestoPeriodoReporte(
    crearFuentes(),
    FILTROS_REPORTE_COSTOS_INICIALES,
  );

  assert.equal(resultado, "5000.00");
});

test("RCC-67. No atribuye presupuesto a una escuela", () => {
  const resultado = obtenerPresupuestoPeriodoReporte(crearFuentes(), {
    ...FILTROS_REPORTE_COSTOS_INICIALES,

    escuela_id: "E1",
  });

  assert.equal(resultado, null);
});

test("RCC-68. No atribuye presupuesto a un ciclo", () => {
  const resultado = obtenerPresupuestoPeriodoReporte(crearFuentes(), {
    ...FILTROS_REPORTE_COSTOS_INICIALES,

    ciclo: 2,
  });

  assert.equal(resultado, null);
});

test("RCC-69. Conserva presupuesto no registrado", () => {
  const fuentes = crearFuentes();

  fuentes.presupuestos = [];

  const resultado = obtenerPresupuestoPeriodoReporte(
    fuentes,
    FILTROS_REPORTE_COSTOS_INICIALES,
  );

  assert.equal(resultado, null);
});

// =============================================
// RESULTADOS ECONOMICOS FINALES
// =============================================

test("RCC-70. Calcula gasto conocido", () => {
  const { cursos } = consolidarCostosPorCurso(crearFuentes());

  const indicadores = calcularIndicadoresCursosReporte(cursos);

  const resultado = completarIndicadoresEconomicos({
    ...indicadores,

    pago_asesores: "900.00",
  });

  assert.equal(resultado.gasto_conocido, "1440.00");
});

test("RCC-71. Calcula gasto proyectado", () => {
  const reporte = generarReporteCostosCiclo(crearFuentes());

  assert.equal(reporte.totales.gasto_proyectado, "1890.00");
});

test("RCC-72. Conserva saldo de materiales pendiente", () => {
  const reporte = generarReporteCostosCiclo(crearFuentes());

  assert.equal(reporte.totales.saldo_final_proyectado, null);

  assert.equal(reporte.totales.proyeccion_completa, false);
});

test("RCC-73. Calcula saldo presupuestario proyectado", () => {
  const reporte = generarReporteCostosCiclo(crearFuentes());

  assert.equal(reporte.semestres[0].presupuesto_asignado, "5000.00");

  assert.equal(
    reporte.semestres[0].saldo_presupuestario_proyectado,

    "3110.00",
  );
});

test("RCC-74. Calcula saldo final con valorizacion completa", () => {
  const fuentes = crearFuentes();

  fuentes.componentes.push({
    id: "CO5",

    curso_semestre_id: "CS3",

    cantidad: "1",

    monto_unitario: "800.00",
  });

  const reporte = generarReporteCostosCiclo(fuentes);

  assert.equal(reporte.totales.costo_materiales, "4000.00");

  assert.equal(reporte.totales.saldo_final_proyectado, "2110.00");

  assert.equal(reporte.totales.proyeccion_completa, true);
});

// =============================================
// REPORTE COMPLETO
// =============================================

test("RCC-75. Genera reporte completo", () => {
  const reporte = generarReporteCostosCiclo(crearFuentes());

  assert.equal(reporte.filas.length, 2);

  assert.equal(reporte.totales.cantidad_cursos, 3);

  assert.equal(reporte.semestres.length, 1);
});

test("RCC-76. Conserva asesorias en el consolidado", () => {
  const reporte = generarReporteCostosCiclo(crearFuentes());

  assert.equal(reporte.totales.pago_asesores, "900.00");

  for (const fila of reporte.filas) {
    assert.equal(fila.pago_asesores, null);
  }
});

test("RCC-77. Conserva importes no distribuidos", () => {
  const reporte = generarReporteCostosCiclo(crearFuentes());

  const asesoria = reporte.importes_no_distribuidos.find(
    (importe) => importe.concepto === "asesores",
  );

  assert.equal(asesoria?.monto, "900.00");

  assert.equal(asesoria?.motivo, "asesoria_sin_ciclo");
});

test("RCC-78. Mantiene distribucion de diseno al filtrar", () => {
  const reporte = generarReporteCostosCiclo(crearFuentes(), { ciclo: 2 });

  assert.equal(reporte.totales.cantidad_cursos, 1);

  assert.equal(reporte.totales.total_diseno, "150.00");

  assert.equal(reporte.totales.pago_asesores, null);
});

test("RCC-79. Conserva montos globales sin cursos", () => {
  const fuentes = crearFuentes();

  fuentes.cursos = [];

  fuentes.componentes = [];

  fuentes.asignaciones = [];

  fuentes.trabajos = [];

  fuentes.remuneraciones = [];

  const reporte = generarReporteCostosCiclo(fuentes);

  assert.equal(reporte.totales.cantidad_cursos, 0);

  assert.equal(reporte.totales.cantidad_semestres, 1);

  assert.equal(reporte.totales.total_diseno, "450.00");

  assert.equal(reporte.totales.pago_asesores, "900.00");

  assert.equal(reporte.totales.gasto_proyectado, "1350.00");
});

test("RCC-80. Genera advertencias de valorizacion", () => {
  const reporte = generarReporteCostosCiclo(crearFuentes());

  assert.ok(
    reporte.advertencias.some(
      (advertencia) => advertencia.codigo === "CURSOS_SIN_VALORIZAR",
    ),
  );
});

test("RCC-81. Genera advertencia de asesorias sin ciclo", () => {
  const reporte = generarReporteCostosCiclo(crearFuentes());

  assert.ok(
    reporte.advertencias.some(
      (advertencia) =>
        advertencia.codigo === "ASESORIAS_SIN_DISTRIBUCION_CICLO",
    ),
  );
});

test("RCC-82. Rechaza presupuestos duplicados", () => {
  const fuentes = crearFuentes();

  fuentes.presupuestos.push({
    ...fuentes.presupuestos[0],

    id: "P2",
  });

  assert.throws(
    () => generarReporteCostosCiclo(fuentes),

    /PRESUPUESTO_SEMESTRE_DUPLICADO/,
  );
});

test("RCC-83. Rechaza asesorias con escuela inexistente", () => {
  const fuentes = crearFuentes();

  fuentes.asesorias[0].escuela_id = "INEXISTENTE";

  assert.throws(
    () => generarReporteCostosCiclo(fuentes),

    /ASESORIA_ESCUELA_INCONSISTENTE/,
  );
});

test("RCC-84. No modifica las fuentes del reporte", () => {
  const fuentes = crearFuentes();

  const original = JSON.stringify(fuentes);

  generarReporteCostosCiclo(fuentes);

  generarReporteCostosCiclo(fuentes, { ciclo: 2 });

  assert.equal(JSON.stringify(fuentes), original);
});

test("RCC-85. No suma desembolsos nuevamente al gasto", () => {
  const reporte = generarReporteCostosCiclo(crearFuentes());

  assert.equal(reporte.totales.gasto_conocido, "1440.00");

  assert.equal(reporte.totales.gasto_proyectado, "1890.00");

  assert.equal(reporte.totales.desembolsado_docentes, "450.00");

  assert.equal(reporte.totales.desembolsado_asesores, "300.00");
});

// =============================================
// COMPATIBILIDAD CON COSTOS POR CURSO
// =============================================

test("RCC-86. Rechaza cantidad fraccionaria", () => {
  assert.throws(
    () => calcularCostoComponenteReporte("1.5", "100.00"),

    /CANTIDAD_COMPONENTE_REPORTE_INVALIDA/,
  );
});

test("RCC-87. Rechaza cantidad cero", () => {
  assert.throws(
    () => calcularCostoComponenteReporte("0.00", "100.00"),

    /CANTIDAD_COMPONENTE_REPORTE_INVALIDA/,
  );
});

test("RCC-88. Acepta cantidad entera decimal de PostgreSQL", () => {
  assert.equal(
    calcularCostoComponenteReporte("16.00", "50.00"),

    80000n,
  );
});

test("RCC-89. Permite componente con tarifa cero", () => {
  assert.equal(
    calcularCostoComponenteReporte("16", "0.00"),

    0n,
  );
});

test("RCC-90. Conserva precision de importes", () => {
  assert.equal(
    calcularCostoComponenteReporte("3", "0.10"),

    30n,
  );
});

// =============================================
// SIMRA
// PRUEBAS ADICIONALES DE INTEGRIDAD ECONOMICA
// ETAPA 24.9.2
// =============================================

// =============================================
// INTEGRIDAD PRESUPUESTARIA
// =============================================

test("RCC-91. Conserva deficit presupuestario", () => {
  const fuentes = crearFuentes();

  fuentes.presupuestos[0].monto_asignado = "1000.00";

  const reporte = generarReporteCostosCiclo(fuentes);

  assert.equal(reporte.totales.gasto_proyectado, "1890.00");

  assert.equal(reporte.semestres[0].saldo_presupuestario_proyectado, "-890.00");
});

test("RCC-92. Diferencia presupuesto cero de desconocido", () => {
  const fuentes = crearFuentes();

  fuentes.presupuestos[0].monto_asignado = "0.00";

  const reporte = generarReporteCostosCiclo(fuentes);

  assert.equal(reporte.semestres[0].presupuesto_asignado, "0.00");

  assert.equal(
    reporte.semestres[0].saldo_presupuestario_proyectado,
    "-1890.00",
  );
});

test("RCC-93. Conserva presupuesto no registrado", () => {
  const fuentes = crearFuentes();

  fuentes.presupuestos = [];

  const reporte = generarReporteCostosCiclo(fuentes);

  assert.equal(reporte.semestres[0].presupuesto_asignado, null);

  assert.equal(reporte.semestres[0].saldo_presupuestario_proyectado, null);

  assert.equal(reporte.totales.gasto_proyectado, "1890.00");
});

test("RCC-94. Detecta presupuesto sin registrar", () => {
  const fuentes = crearFuentes();

  fuentes.presupuestos = [];

  const reporte = generarReporteCostosCiclo(fuentes);

  assert.ok(
    reporte.advertencias.some(
      (advertencia) => advertencia.codigo === "PRESUPUESTO_SIN_REGISTRAR",
    ),
  );
});

// =============================================
// INTEGRIDAD DE ASESORIAS
// =============================================

test("RCC-95. Conserva desembolsos de asesoria desconocida", () => {
  const fuentes = crearFuentes();

  fuentes.asesorias[0].monto_total = null;

  const reporte = generarReporteCostosCiclo(fuentes);

  assert.equal(reporte.totales.pago_asesores, null);

  assert.equal(reporte.totales.desembolsado_asesores, "300.00");

  assert.equal(reporte.totales.pendiente_asesores, null);

  assert.equal(reporte.totales.gasto_proyectado, null);
});

test("RCC-96. Advierte importe de asesoria desconocido", () => {
  const fuentes = crearFuentes();

  fuentes.asesorias[0].monto_total = null;

  const reporte = generarReporteCostosCiclo(fuentes);

  assert.ok(
    reporte.advertencias.some(
      (advertencia) =>
        advertencia.codigo === "ASESORIAS_CON_IMPORTE_DESCONOCIDO",
    ),
  );
});

test("RCC-97. Permite asesoria totalmente desembolsada", () => {
  const fuentes = crearFuentes();

  fuentes.asesorias[0].monto_desembolsado = "900.00";

  const reporte = generarReporteCostosCiclo(fuentes);

  assert.equal(reporte.totales.pago_asesores, "900.00");

  assert.equal(reporte.totales.desembolsado_asesores, "900.00");

  assert.equal(reporte.totales.pendiente_asesores, "0.00");

  assert.equal(reporte.totales.gasto_proyectado, "1890.00");
});

test("RCC-98. Permite asesoria sin desembolsos", () => {
  const fuentes = crearFuentes();

  fuentes.asesorias[0].monto_desembolsado = "0.00";

  const reporte = generarReporteCostosCiclo(fuentes);

  assert.equal(reporte.totales.desembolsado_asesores, "0.00");

  assert.equal(reporte.totales.pendiente_asesores, "900.00");
});

// =============================================
// INTEGRIDAD DE MONTOS DE DISENO
// =============================================

test("RCC-99. Conserva diseno parcialmente configurado", () => {
  const fuentes = crearFuentes();

  fuentes.montos_diseno = fuentes.montos_diseno.filter(
    (registro) => registro.concepto === "equipo_extras",
  );

  const reporte = generarReporteCostosCiclo(fuentes);

  assert.equal(reporte.totales.equipo_extras, "300.00");

  assert.equal(reporte.totales.disenadores_externos, null);

  assert.equal(reporte.totales.total_diseno, null);

  assert.equal(reporte.totales.gasto_proyectado, null);
});

test("RCC-100. Diferencia diseno cero de desconocido", () => {
  const fuentes = crearFuentes();

  for (const registro of fuentes.montos_diseno) {
    registro.monto_asignado = "0.00";
  }

  const reporte = generarReporteCostosCiclo(fuentes);

  assert.equal(reporte.totales.equipo_extras, "0.00");

  assert.equal(reporte.totales.disenadores_externos, "0.00");

  assert.equal(reporte.totales.total_diseno, "0.00");

  assert.equal(reporte.totales.gasto_proyectado, "1440.00");
});

test("RCC-101. Conserva gasto reconocido sin montos de diseno", () => {
  const fuentes = crearFuentes();

  fuentes.montos_diseno = [];

  const reporte = generarReporteCostosCiclo(fuentes);

  assert.equal(reporte.totales.gasto_conocido, "1440.00");

  assert.equal(reporte.totales.gasto_proyectado, null);

  assert.equal(reporte.totales.total_diseno, null);
});

test("RCC-102. Advierte configuracion incompleta de diseno", () => {
  const fuentes = crearFuentes();

  fuentes.montos_diseno = [];

  const reporte = generarReporteCostosCiclo(fuentes);

  assert.ok(
    reporte.advertencias.some(
      (advertencia) => advertencia.codigo === "DISENO_SIN_CONFIGURAR",
    ),
  );
});

// =============================================
// INTEGRIDAD DE FILTROS ACADEMICOS
// =============================================

test("RCC-103. No atribuye presupuesto global a facultad", () => {
  const reporte = generarReporteCostosCiclo(crearFuentes(), {
    facultad_id: "F1",
  });

  assert.equal(reporte.semestres[0].presupuesto_asignado, null);

  assert.equal(reporte.semestres[0].saldo_presupuestario_proyectado, null);
});

test("RCC-104. Conserva asesorias directas por escuela", () => {
  const reporte = generarReporteCostosCiclo(crearFuentes(), {
    escuela_id: "E1",
  });

  assert.equal(reporte.totales.pago_asesores, "900.00");

  assert.equal(reporte.totales.metodo_distribucion_asesores, "directo");

  assert.equal(reporte.semestres[0].presupuesto_asignado, null);
});

test("RCC-105. No atribuye asesorias directamente a ciclo", () => {
  const reporte = generarReporteCostosCiclo(crearFuentes(), {
    ciclo: 4,
  });

  assert.equal(reporte.totales.pago_asesores, null);

  assert.equal(reporte.totales.gasto_proyectado, null);

  assert.equal(reporte.totales.metodo_distribucion_asesores, "sin_distribuir");
});

test("RCC-106. Conserva distribucion entre consultas", () => {
  const fuentes = crearFuentes();

  const ciclo2 = generarReporteCostosCiclo(fuentes, {
    ciclo: 2,
  });

  const ciclo4 = generarReporteCostosCiclo(fuentes, {
    ciclo: 4,
  });

  const consolidado = generarReporteCostosCiclo(fuentes);

  assert.equal(ciclo2.totales.total_diseno, "150.00");

  assert.equal(ciclo4.totales.total_diseno, "300.00");

  assert.equal(consolidado.totales.total_diseno, "450.00");
});

// =============================================
// INTEGRIDAD REFERENCIAL
// =============================================

test("RCC-107. Rechaza asesoria de semestre inexistente", () => {
  const fuentes = crearFuentes();

  fuentes.asesorias[0].semestre_id = "INEXISTENTE";

  assert.throws(
    () => generarReporteCostosCiclo(fuentes),
    /ASESORIA_SEMESTRE_INCONSISTENTE/,
  );
});

test("RCC-108. Rechaza presupuesto de semestre inexistente", () => {
  const fuentes = crearFuentes();

  fuentes.presupuestos[0].semestre_id = "INEXISTENTE";

  assert.throws(
    () => generarReporteCostosCiclo(fuentes),
    /PRESUPUESTO_SEMESTRE_INCONSISTENTE/,
  );
});

test("RCC-109. Rechaza asesorias duplicadas", () => {
  const fuentes = crearFuentes();

  fuentes.asesorias.push({
    ...fuentes.asesorias[0],
  });

  assert.throws(
    () => generarReporteCostosCiclo(fuentes),
    /ASESORIA_REPORTE_DUPLICADA/,
  );
});

// =============================================
// CONSERVACION DE IMPORTES ECONOMICOS
// =============================================

test("RCC-110. Conserva gasto proyectado al modificar desembolsos", () => {
  const fuentes = crearFuentes();

  const anterior = generarReporteCostosCiclo(fuentes);

  fuentes.asesorias[0].monto_desembolsado = "500.00";

  const posterior = generarReporteCostosCiclo(fuentes);

  assert.equal(
    posterior.totales.gasto_proyectado,
    anterior.totales.gasto_proyectado,
  );

  assert.equal(
    posterior.totales.gasto_conocido,
    anterior.totales.gasto_conocido,
  );

  assert.equal(posterior.totales.pendiente_asesores, "400.00");
});
