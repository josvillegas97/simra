// =====================================================
// SIMRA - MONITOREO ACADEMICO
// ETAPA 31.4.4.2 - PRUEBAS DE FILTROS ACADEMICOS
// MIGRACION 051
// SIN CONEXIONES A SUPABASE
// =====================================================

import test from "node:test";
import assert from "node:assert/strict";

import {
  crearFiltrosAcademicosVacios,
  normalizarBusquedaMonitoreo,
  construirOpcionesCursosMonitoreo,
  filtrarCursosMonitoreo,
  buscarCursosMonitoreo,
  obtenerOpcionesFiltrosMonitoreo,
  normalizarFiltrosAcademicos,
  actualizarFiltroAcademico,
  obtenerCursoSeleccionadoMonitoreo,
  puedeConsultarCursoMonitoreo,
} from "../src/lib/monitoreo-filtros.ts";

import type {
  CatalogosFiltrosMonitoreo,
  FiltrosAcademicosMonitoreo,
} from "../src/lib/monitoreo-filtros.ts";

// =====================================================
// 1. IDENTIFICADORES FICTICIOS
// =====================================================

function uuid(numero: number): string {
  return "00000000-0000-4000-8000-" + String(numero).padStart(12, "0");
}

const ID = {
  semestre1: uuid(1),
  semestre2: uuid(2),
  semestre3: uuid(3),

  facultad1: uuid(11),
  facultad2: uuid(12),
  facultad3: uuid(13),

  escuela1: uuid(21),
  escuela2: uuid(22),
  escuela3: uuid(23),
  escuela4: uuid(24),

  curso1: uuid(31),
  curso2: uuid(32),
  curso3: uuid(33),
  curso4: uuid(34),
  curso5: uuid(35),

  cs1: uuid(41),
  cs2: uuid(42),
  cs3: uuid(43),
  cs4: uuid(44),
  cs5: uuid(45),
  cs6: uuid(46),

  inexistente: uuid(999),
};

// =====================================================
// 2. CATALOGOS FICTICIOS
// =====================================================

function crearCatalogos(): CatalogosFiltrosMonitoreo {
  return {
    semestres: [
      {
        id: ID.semestre1,
        codigo: "2027-I",
      },
      {
        id: ID.semestre2,
        codigo: "2027-II",
      },
      {
        id: ID.semestre3,
        codigo: "2028-I",
      },
    ],

    facultades: [
      {
        id: ID.facultad1,
        nombre: "Ciencias Empresariales",
      },
      {
        id: ID.facultad2,
        nombre: "Ciencias de la Salud",
      },
      {
        id: ID.facultad3,
        nombre: "Ingenieria",
      },
    ],

    escuelas: [
      {
        id: ID.escuela1,
        facultad_id: ID.facultad1,
        nombre: "Administración",
      },
      {
        id: ID.escuela2,
        facultad_id: ID.facultad1,
        nombre: "Contabilidad",
      },
      {
        id: ID.escuela3,
        facultad_id: ID.facultad2,
        nombre: "Psicología",
      },
      {
        id: ID.escuela4,
        facultad_id: ID.facultad3,
        nombre: "Ingeniería de Sistemas",
      },
    ],

    cursos: [
      {
        id: ID.curso1,
        escuela_id: ID.escuela1,
        nombre: "Administración General",
        codigo: "ADM101",
        ciclo: 1,
      },
      {
        id: ID.curso2,
        escuela_id: ID.escuela1,
        nombre: "Gestión Empresarial",
        codigo: "ADM201",
        ciclo: 2,
      },
      {
        id: ID.curso3,
        escuela_id: ID.escuela2,
        nombre: "Contabilidad General",
        codigo: "CON101",
        ciclo: 1,
      },
      {
        id: ID.curso4,
        escuela_id: ID.escuela3,
        nombre: "Psicología General",
        codigo: "PSI101",
        ciclo: 1,
      },
      {
        id: ID.curso5,
        escuela_id: ID.escuela3,
        nombre: "Investigación Académica",
        codigo: null,
        ciclo: null,
      },
    ],

    cursosSemestre: [
      {
        id: ID.cs1,
        curso_id: ID.curso1,
        semestre_id: ID.semestre1,
      },
      {
        id: ID.cs2,
        curso_id: ID.curso2,
        semestre_id: ID.semestre1,
      },
      {
        id: ID.cs3,
        curso_id: ID.curso3,
        semestre_id: ID.semestre1,
      },
      {
        id: ID.cs4,
        curso_id: ID.curso4,
        semestre_id: ID.semestre1,
      },
      {
        id: ID.cs5,
        curso_id: ID.curso1,
        semestre_id: ID.semestre2,
      },
      {
        id: ID.cs6,
        curso_id: ID.curso5,
        semestre_id: ID.semestre2,
      },
    ],
  };
}

function crearFiltros(
  cambios: Partial<FiltrosAcademicosMonitoreo> = {},
): FiltrosAcademicosMonitoreo {
  return {
    ...crearFiltrosAcademicosVacios(),
    ...cambios,
  };
}

// =====================================================
// 3. ESTADO INICIAL Y NORMALIZACION
// =====================================================

test("01 - Crear filtros vacios", () => {
  assert.deepEqual(crearFiltrosAcademicosVacios(), {
    semestre_id: "",
    facultad_id: "",
    escuela_id: "",
    ciclo: "",
    curso_semestre_id: "",
  });
});

test("02 - Crear estados independientes", () => {
  const a = crearFiltrosAcademicosVacios();
  const b = crearFiltrosAcademicosVacios();

  a.semestre_id = ID.semestre1;

  assert.equal(b.semestre_id, "");
});

test("03 - Normalizar mayusculas y tildes", () => {
  assert.equal(
    normalizarBusquedaMonitoreo("ADMINISTRACIÓN ACADÉMICA"),
    "administracion academica",
  );
});

test("04 - Normalizar espacios", () => {
  assert.equal(
    normalizarBusquedaMonitoreo("  Gestión   Empresarial  "),
    "gestion empresarial",
  );
});

// =====================================================
// 4. CONSTRUCCION DE OPCIONES
// =====================================================

test("05 - Construir todos los cursos semestre", () => {
  const opciones = construirOpcionesCursosMonitoreo(crearCatalogos());

  assert.equal(opciones.length, 6);
});

test("06 - Conservar identificador curso semestre", () => {
  const opciones = construirOpcionesCursosMonitoreo(crearCatalogos());

  const curso = opciones.find((r) => r.id === ID.cs1);

  assert.ok(curso);
  assert.equal(curso.curso_id, ID.curso1);
  assert.equal(curso.semestre_id, ID.semestre1);
  assert.equal(curso.escuela_id, ID.escuela1);
  assert.equal(curso.facultad_id, ID.facultad1);
});

test("07 - Construir etiqueta completa", () => {
  const opciones = construirOpcionesCursosMonitoreo(crearCatalogos());

  const curso = opciones.find((r) => r.id === ID.cs1);

  assert.ok(curso);

  assert.equal(curso.etiqueta, "ADM101 - Administración General - Ciclo 1");
});

test("08 - Permitir curso sin codigo ni ciclo", () => {
  const opciones = construirOpcionesCursosMonitoreo(crearCatalogos());

  const curso = opciones.find((r) => r.id === ID.cs6);

  assert.ok(curso);

  assert.equal(curso.etiqueta, "Investigación Académica");

  assert.equal(curso.codigo, null);
  assert.equal(curso.ciclo, null);
});

test("09 - Evitar curso semestre duplicado", () => {
  const catalogos = crearCatalogos();

  catalogos.cursosSemestre.push({
    ...catalogos.cursosSemestre[0]!,
  });

  const opciones = construirOpcionesCursosMonitoreo(catalogos);

  assert.equal(opciones.length, 6);

  assert.equal(opciones.filter((r) => r.id === ID.cs1).length, 1);
});

test("10 - Excluir referencia a curso inexistente", () => {
  const catalogos = crearCatalogos();

  catalogos.cursosSemestre.push({
    id: uuid(100),
    curso_id: ID.inexistente,
    semestre_id: ID.semestre1,
  });

  assert.equal(construirOpcionesCursosMonitoreo(catalogos).length, 6);
});

test("11 - Excluir curso sin escuela o facultad valida", () => {
  const catalogos = crearCatalogos();

  catalogos.escuelas = catalogos.escuelas.filter((r) => r.id !== ID.escuela1);

  catalogos.facultades = catalogos.facultades.filter(
    (r) => r.id !== ID.facultad2,
  );

  const opciones = construirOpcionesCursosMonitoreo(catalogos);

  assert.deepEqual(
    opciones.map((r) => r.id),
    [ID.cs3],
  );
});

test("12 - Excluir semestre inexistente", () => {
  const catalogos = crearCatalogos();

  catalogos.cursosSemestre.push({
    id: uuid(100),
    curso_id: ID.curso1,
    semestre_id: ID.inexistente,
  });

  assert.equal(construirOpcionesCursosMonitoreo(catalogos).length, 6);
});

// =====================================================
// 5. FILTRADO DE CURSOS
// =====================================================

test("13 - No mostrar cursos sin semestre", () => {
  const cursos = construirOpcionesCursosMonitoreo(crearCatalogos());

  assert.deepEqual(filtrarCursosMonitoreo(cursos, crearFiltros()), []);
});

test("14 - Filtrar cursos por semestre", () => {
  const cursos = construirOpcionesCursosMonitoreo(crearCatalogos());

  const resultado = filtrarCursosMonitoreo(
    cursos,
    crearFiltros({
      semestre_id: ID.semestre1,
    }),
  );

  assert.equal(resultado.length, 4);

  assert.ok(resultado.every((r) => r.semestre_id === ID.semestre1));
});

test("15 - Filtrar por facultad", () => {
  const cursos = construirOpcionesCursosMonitoreo(crearCatalogos());

  const resultado = filtrarCursosMonitoreo(
    cursos,
    crearFiltros({
      semestre_id: ID.semestre1,
      facultad_id: ID.facultad1,
    }),
  );

  assert.equal(resultado.length, 3);
});

test("16 - Filtrar por escuela", () => {
  const cursos = construirOpcionesCursosMonitoreo(crearCatalogos());

  const resultado = filtrarCursosMonitoreo(
    cursos,
    crearFiltros({
      semestre_id: ID.semestre1,
      escuela_id: ID.escuela1,
    }),
  );

  assert.deepEqual(
    resultado.map((r) => r.id),
    [ID.cs1, ID.cs2],
  );
});

test("17 - Rechazar combinacion incompatible", () => {
  const cursos = construirOpcionesCursosMonitoreo(crearCatalogos());

  const resultado = filtrarCursosMonitoreo(
    cursos,
    crearFiltros({
      semestre_id: ID.semestre1,
      facultad_id: ID.facultad1,
      escuela_id: ID.escuela3,
    }),
  );

  assert.deepEqual(resultado, []);
});

test("18 - Separar el mismo curso entre semestres", () => {
  const cursos = construirOpcionesCursosMonitoreo(crearCatalogos());

  const resultado = filtrarCursosMonitoreo(
    cursos,
    crearFiltros({
      semestre_id: ID.semestre2,
    }),
  );

  assert.equal(resultado.length, 2);

  assert.ok(resultado.some((r) => r.id === ID.cs5));

  assert.equal(
    resultado.some((r) => r.id === ID.cs1),
    false,
  );
});

// =====================================================
// 6. BUSQUEDA DE CURSOS
// =====================================================

test("19 - Buscar por codigo", () => {
  const cursos = construirOpcionesCursosMonitoreo(crearCatalogos());

  const resultado = buscarCursosMonitoreo(cursos, "CON101");

  assert.deepEqual(
    resultado.map((r) => r.id),
    [ID.cs3],
  );
});

test("20 - Buscar sin tildes", () => {
  const cursos = construirOpcionesCursosMonitoreo(crearCatalogos());

  const resultado = buscarCursosMonitoreo(cursos, "psicologia");

  assert.deepEqual(
    resultado.map((r) => r.id),
    [ID.cs4],
  );
});

test("21 - Buscar sin distinguir mayusculas", () => {
  const cursos = construirOpcionesCursosMonitoreo(crearCatalogos());

  const resultado = buscarCursosMonitoreo(cursos, "GESTION");

  assert.deepEqual(
    resultado.map((r) => r.id),
    [ID.cs2],
  );
});

test("22 - Buscar por varias palabras", () => {
  const cursos = construirOpcionesCursosMonitoreo(crearCatalogos());

  const resultado = buscarCursosMonitoreo(cursos, "empresarial gestion");

  assert.deepEqual(
    resultado.map((r) => r.id),
    [ID.cs2],
  );
});

test("23 - Gestionar busqueda vacia y sin resultados", () => {
  const cursos = construirOpcionesCursosMonitoreo(crearCatalogos());

  assert.equal(buscarCursosMonitoreo(cursos, "  ").length, 6);

  assert.deepEqual(buscarCursosMonitoreo(cursos, "curso inexistente"), []);
});

// =====================================================
// 7. OPCIONES DEPENDIENTES
// =====================================================

test("24 - Mostrar semestres disponibles", () => {
  const opciones = obtenerOpcionesFiltrosMonitoreo(
    crearCatalogos(),
    crearFiltros(),
  );

  assert.equal(opciones.semestres.length, 3);
  assert.equal(opciones.facultades.length, 0);
  assert.equal(opciones.escuelas.length, 0);
  assert.equal(opciones.cursos.length, 0);
});

test("25 - Mostrar facultades con cursos en semestre", () => {
  const opciones = obtenerOpcionesFiltrosMonitoreo(
    crearCatalogos(),
    crearFiltros({
      semestre_id: ID.semestre1,
    }),
  );

  assert.equal(opciones.facultades.length, 2);

  assert.equal(
    opciones.facultades.some((r) => r.id === ID.facultad3),
    false,
  );
});

test("26 - Mostrar escuelas del semestre", () => {
  const opciones = obtenerOpcionesFiltrosMonitoreo(
    crearCatalogos(),
    crearFiltros({
      semestre_id: ID.semestre1,
    }),
  );

  assert.equal(opciones.escuelas.length, 3);
});

test("27 - Mostrar escuelas de facultad seleccionada", () => {
  const opciones = obtenerOpcionesFiltrosMonitoreo(
    crearCatalogos(),
    crearFiltros({
      semestre_id: ID.semestre1,
      facultad_id: ID.facultad1,
    }),
  );

  assert.deepEqual(
    opciones.escuelas.map((r) => r.id),
    [ID.escuela1, ID.escuela2],
  );
});

test("28 - Gestionar semestre sin cursos", () => {
  const opciones = obtenerOpcionesFiltrosMonitoreo(
    crearCatalogos(),
    crearFiltros({
      semestre_id: ID.semestre3,
    }),
  );

  assert.equal(opciones.facultades.length, 0);
  assert.equal(opciones.escuelas.length, 0);
  assert.equal(opciones.cursos.length, 0);
});

// =====================================================
// 8. NORMALIZACION DE FILTROS
// =====================================================

test("29 - Limpiar semestre invalido", () => {
  const resultado = normalizarFiltrosAcademicos(
    crearCatalogos(),
    crearFiltros({
      semestre_id: ID.inexistente,
      facultad_id: ID.facultad1,
      escuela_id: ID.escuela1,
      curso_semestre_id: ID.cs1,
    }),
  );

  assert.deepEqual(resultado, crearFiltrosAcademicosVacios());
});

test("30 - Limpiar facultad incompatible", () => {
  const resultado = normalizarFiltrosAcademicos(
    crearCatalogos(),
    crearFiltros({
      semestre_id: ID.semestre1,
      facultad_id: ID.facultad3,
      escuela_id: ID.escuela4,
      curso_semestre_id: ID.cs1,
    }),
  );

  assert.equal(resultado.semestre_id, ID.semestre1);

  assert.equal(resultado.facultad_id, "");
  assert.equal(resultado.escuela_id, "");
  assert.equal(resultado.curso_semestre_id, "");
});

test("31 - Limpiar escuela incompatible", () => {
  const resultado = normalizarFiltrosAcademicos(
    crearCatalogos(),
    crearFiltros({
      semestre_id: ID.semestre1,
      facultad_id: ID.facultad1,
      escuela_id: ID.escuela3,
      curso_semestre_id: ID.cs4,
    }),
  );

  assert.equal(resultado.facultad_id, ID.facultad1);

  assert.equal(resultado.escuela_id, "");
  assert.equal(resultado.curso_semestre_id, "");
});

test("32 - Limpiar curso de otro semestre", () => {
  const resultado = normalizarFiltrosAcademicos(
    crearCatalogos(),
    crearFiltros({
      semestre_id: ID.semestre1,
      curso_semestre_id: ID.cs5,
    }),
  );

  assert.equal(resultado.curso_semestre_id, "");
});

test("33 - Conservar filtros validos", () => {
  const filtros = crearFiltros({
    semestre_id: ID.semestre1,
    facultad_id: ID.facultad1,
    escuela_id: ID.escuela1,
    curso_semestre_id: ID.cs1,
  });

  assert.deepEqual(
    normalizarFiltrosAcademicos(crearCatalogos(), filtros),
    filtros,
  );
});

// =====================================================
// 9. ACTUALIZACION DE FILTROS
// =====================================================

test("34 - Cambiar semestre reinicia dependientes", () => {
  const filtros = crearFiltros({
    semestre_id: ID.semestre1,
    facultad_id: ID.facultad1,
    escuela_id: ID.escuela1,
    curso_semestre_id: ID.cs1,
  });

  const resultado = actualizarFiltroAcademico(
    crearCatalogos(),
    filtros,
    "semestre_id",
    ID.semestre2,
  );

  assert.deepEqual(
    resultado,
    crearFiltros({
      semestre_id: ID.semestre2,
    }),
  );
});

test("35 - Cambiar facultad reinicia escuela y curso", () => {
  const resultado = actualizarFiltroAcademico(
    crearCatalogos(),
    crearFiltros({
      semestre_id: ID.semestre1,
      facultad_id: ID.facultad1,
      escuela_id: ID.escuela1,
      curso_semestre_id: ID.cs1,
    }),
    "facultad_id",
    ID.facultad2,
  );

  assert.equal(resultado.facultad_id, ID.facultad2);

  assert.equal(resultado.escuela_id, "");
  assert.equal(resultado.curso_semestre_id, "");
});

test("36 - Cambiar escuela reinicia curso", () => {
  const resultado = actualizarFiltroAcademico(
    crearCatalogos(),
    crearFiltros({
      semestre_id: ID.semestre1,
      facultad_id: ID.facultad1,
      escuela_id: ID.escuela1,
      curso_semestre_id: ID.cs1,
    }),
    "escuela_id",
    ID.escuela2,
  );

  assert.equal(resultado.escuela_id, ID.escuela2);

  assert.equal(resultado.curso_semestre_id, "");
});

test("37 - Seleccionar curso valido", () => {
  const resultado = actualizarFiltroAcademico(
    crearCatalogos(),
    crearFiltros({
      semestre_id: ID.semestre1,
    }),
    "curso_semestre_id",
    ID.cs1,
  );

  assert.equal(resultado.curso_semestre_id, ID.cs1);
});

test("38 - Conservar estado original y filtro sin cambios", () => {
  const filtros = crearFiltros({
    semestre_id: ID.semestre1,
    facultad_id: ID.facultad1,
    escuela_id: ID.escuela1,
    curso_semestre_id: ID.cs1,
  });

  const original = { ...filtros };

  const resultado = actualizarFiltroAcademico(
    crearCatalogos(),
    filtros,
    "semestre_id",
    ID.semestre1,
  );

  assert.deepEqual(resultado, original);
  assert.deepEqual(filtros, original);
  assert.notEqual(resultado, filtros);
});

// =====================================================
// 10. SELECCION Y DISPONIBILIDAD
// =====================================================

test("39 - Obtener curso seleccionado", () => {
  const curso = obtenerCursoSeleccionadoMonitoreo(
    crearCatalogos(),
    crearFiltros({
      semestre_id: ID.semestre1,
      curso_semestre_id: ID.cs1,
    }),
  );

  assert.ok(curso);
  assert.equal(curso.id, ID.cs1);
  assert.equal(curso.curso_id, ID.curso1);
});

test("40 - Devolver null sin curso seleccionado", () => {
  assert.equal(
    obtenerCursoSeleccionadoMonitoreo(
      crearCatalogos(),
      crearFiltros({
        semestre_id: ID.semestre1,
      }),
    ),
    null,
  );
});

test("41 - Permitir consulta con seleccion valida", () => {
  assert.equal(
    puedeConsultarCursoMonitoreo(
      crearCatalogos(),
      crearFiltros({
        semestre_id: ID.semestre1,
        curso_semestre_id: ID.cs1,
      }),
    ),
    true,
  );
});

test("42 - Impedir consulta con seleccion incompatible", () => {
  assert.equal(
    puedeConsultarCursoMonitoreo(
      crearCatalogos(),
      crearFiltros({
        semestre_id: ID.semestre1,
        curso_semestre_id: ID.cs5,
      }),
    ),
    false,
  );
});

// =====================================================
// 11. FILTRO DE CICLO CURRICULAR
// ETAPA 34
// =====================================================

test("43 - Obtener ciclos disponibles sin duplicados", () => {
  const opciones = obtenerOpcionesFiltrosMonitoreo(
    crearCatalogos(),
    crearFiltros({
      semestre_id: ID.semestre1,
      ciclo: "2",
    }),
  );

  assert.deepEqual(
    opciones.ciclos.map((ciclo) => ciclo.id),
    ["1", "2"],
  );

  assert.deepEqual(
    opciones.cursos.map((curso) => curso.id),
    [ID.cs2],
  );
});

test("44 - Obtener ciclos correspondientes a la escuela", () => {
  const opciones = obtenerOpcionesFiltrosMonitoreo(
    crearCatalogos(),
    crearFiltros({
      semestre_id: ID.semestre1,
      facultad_id: ID.facultad1,
      escuela_id: ID.escuela2,
    }),
  );

  assert.deepEqual(
    opciones.ciclos.map((ciclo) => ciclo.id),
    ["1"],
  );
});

test("45 - Filtrar cursos por ciclo curricular", () => {
  const cursos = construirOpcionesCursosMonitoreo(crearCatalogos());

  const resultado = filtrarCursosMonitoreo(
    cursos,
    crearFiltros({
      semestre_id: ID.semestre1,
      ciclo: "1",
    }),
  );

  assert.deepEqual(
    new Set(resultado.map((curso) => curso.id)),
    new Set([ID.cs1, ID.cs3, ID.cs4]),
  );
});

test("46 - Todos los ciclos incluyen cursos sin ciclo", () => {
  const cursos = construirOpcionesCursosMonitoreo(crearCatalogos());

  const resultado = filtrarCursosMonitoreo(
    cursos,
    crearFiltros({
      semestre_id: ID.semestre2,
      ciclo: "",
    }),
  );

  assert.equal(resultado.length, 2);

  assert.ok(resultado.some((curso) => curso.id === ID.cs6));
});

test("47 - Limpiar ciclo incompatible con la escuela", () => {
  const resultado = normalizarFiltrosAcademicos(
    crearCatalogos(),
    crearFiltros({
      semestre_id: ID.semestre1,
      facultad_id: ID.facultad1,
      escuela_id: ID.escuela2,
      ciclo: "2",
    }),
  );

  assert.equal(resultado.ciclo, "");
});

test("48 - Conservar curso compatible y limpiar curso incompatible", () => {
  const catalogos = crearCatalogos();

  const inicial = crearFiltros({
    semestre_id: ID.semestre1,
    facultad_id: ID.facultad1,
    escuela_id: ID.escuela1,
    curso_semestre_id: ID.cs2,
  });

  const compatible = actualizarFiltroAcademico(
    catalogos,
    inicial,
    "ciclo",
    "2",
  );

  assert.equal(compatible.ciclo, "2");
  assert.equal(compatible.curso_semestre_id, ID.cs2);

  const incompatible = actualizarFiltroAcademico(
    catalogos,
    compatible,
    "ciclo",
    "1",
  );

  assert.equal(incompatible.ciclo, "1");
  assert.equal(incompatible.curso_semestre_id, "");
});

test("49 - Reiniciar ciclo al cambiar filtros superiores", () => {
  const catalogos = crearCatalogos();

  const filtros = crearFiltros({
    semestre_id: ID.semestre1,
    facultad_id: ID.facultad1,
    escuela_id: ID.escuela1,
    ciclo: "2",
    curso_semestre_id: ID.cs2,
  });

  const cambios = [
    ["semestre_id", ID.semestre2],
    ["facultad_id", ID.facultad2],
    ["escuela_id", ID.escuela2],
  ] as const;

  for (const [campo, valor] of cambios) {
    const resultado = actualizarFiltroAcademico(
      catalogos,
      filtros,
      campo,
      valor,
    );

    assert.equal(resultado.ciclo, "");
    assert.equal(resultado.curso_semestre_id, "");
  }
});

test("50 - Ordenar ciclos numericamente y aceptar valores de texto", () => {
  const catalogos = crearCatalogos();

  const curso = catalogos.cursos.find((registro) => registro.id === ID.curso4);

  assert.ok(curso);

  curso.ciclo = "10";

  const opciones = obtenerOpcionesFiltrosMonitoreo(
    catalogos,
    crearFiltros({
      semestre_id: ID.semestre1,
    }),
  );

  assert.deepEqual(
    opciones.ciclos.map((ciclo) => ciclo.id),
    ["1", "2", "10"],
  );

  const resultado = filtrarCursosMonitoreo(
    construirOpcionesCursosMonitoreo(catalogos),
    crearFiltros({
      semestre_id: ID.semestre1,
      ciclo: "10",
    }),
  );

  assert.deepEqual(
    resultado.map((registro) => registro.id),
    [ID.cs4],
  );
});
