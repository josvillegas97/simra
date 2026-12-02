import test from "node:test";
import assert from "node:assert/strict";

import { TRAMOS_CREDITOS, type TramoCredito } from "../src/types/tarifario.ts";

import type {
  CostoCursoResumen,
  CostoCursoDetalle,
  ComponenteCursoDetalle,
  MaterialConfiguracionMasiva,
  TarifaDisponibleCostoCurso,
  ConfigurarMaterialMasivoInput,
  CursoPrevisualizacionMasiva,
} from "../src/types/costo-curso.ts";

import {
  construirMaterialesConfiguracionIndividual,
  calcularCostoEstimadoCursoMasivo,
  calcularPrevisualizacionCostosPorTramo,
} from "../src/utils/previsualizacion-costos.ts";

import {
  sumarCostosEconomicos,
  calcularSubtotalComponenteCosto,
} from "../src/utils/costos-curso.ts";

// ======================================================
// IDENTIFICADORES FICTICIOS
// ======================================================

function uuid(numero: number): string {
  return "aaaaaaaa-0000-4000-8000-" + String(numero).padStart(12, "0");
}

const SEMESTRE_ID = uuid(1);
const TARIFARIO_ID = uuid(2);
const OTRO_TARIFARIO_ID = uuid(3);

const SILABO_ID = uuid(10);
const MDI_ID = uuid(11);
const GUIA_ID = uuid(12);
const GUION_ID = uuid(13);
const ESTILO_ID = uuid(14);
const VIDEOS_ID = uuid(15);

const FECHA = "2026-12-01T00:00:00Z";

// ======================================================
// CREAR MATERIAL CON TARIFAS POR TRAMO
// ======================================================

function crearMaterial(
  numero: number,

  responsabilidadId: string,

  nombre: string,

  montos: Record<TramoCredito, string>,

  cantidades: Record<TramoCredito, number>,
): MaterialConfiguracionMasiva {
  const tarifas: MaterialConfiguracionMasiva["tarifas"] = {};

  TRAMOS_CREDITOS.forEach((tramo, indice) => {
    tarifas[tramo] = {
      tarifa_id: uuid(numero * 10 + indice),

      tarifario_id: TARIFARIO_ID,

      responsabilidad_id: responsabilidadId,

      responsabilidad_nombre: nombre,

      tramo,

      cantidad_referencia: cantidades[tramo],

      monto_unitario: montos[tramo],
    };
  });

  return {
    responsabilidad_id: responsabilidadId,

    responsabilidad_nombre: nombre,

    seleccionado: false,

    modo_cantidad: "referencial",

    cantidad_personalizada: null,

    tarifas,
  };
}

// ======================================================
// GENERAR TARIFAS UNIFORMES
// ======================================================

function montoUniforme(monto: string): Record<TramoCredito, string> {
  return {
    hasta_2: monto,
    "3_a_5": monto,
    "6_o_mas": monto,
  };
}

function cantidadUniforme(cantidad: number): Record<TramoCredito, number> {
  return {
    hasta_2: cantidad,
    "3_a_5": cantidad,
    "6_o_mas": cantidad,
  };
}

// ======================================================
// CATALOGO FICTICIO DE MATERIALES
// ======================================================

const MATERIALES = [
  crearMaterial(
    20,
    SILABO_ID,
    "Sílabo",
    montoUniforme("240.00"),
    cantidadUniforme(1),
  ),

  crearMaterial(
    21,
    MDI_ID,
    "MDI",
    montoUniforme("300.00"),
    cantidadUniforme(1),
  ),

  crearMaterial(
    22,
    GUIA_ID,
    "Guía instructiva",
    {
      hasta_2: "1000.00",
      "3_a_5": "1300.00",
      "6_o_mas": "1600.00",
    },
    cantidadUniforme(1),
  ),

  crearMaterial(
    23,
    GUION_ID,
    "Guionización",
    montoUniforme("500.00"),
    cantidadUniforme(1),
  ),

  crearMaterial(
    24,
    ESTILO_ID,
    "Corrección de estilo",
    montoUniforme("150.00"),
    cantidadUniforme(1),
  ),

  crearMaterial(
    25,
    VIDEOS_ID,
    "Videos",
    montoUniforme("150.00"),
    cantidadUniforme(4),
  ),
];

// ======================================================
// GENERAR CURSOS FICTICIOS
// ======================================================

function crearCurso(
  numero: number,

  cambios: Partial<CostoCursoResumen> = {},
): CostoCursoResumen {
  return {
    curso_semestre_id: uuid(1000 + numero),

    curso_id: uuid(2000 + numero),

    curso_nombre: `Curso ${numero}`,

    creditos: 4,

    ciclo: 1,

    semestre_id: SEMESTRE_ID,

    semestre_codigo: "2026-2",

    facultad_id: uuid(4),

    facultad_nombre: "Facultad de prueba",

    escuela_id: uuid(5),

    escuela_nombre: "Escuela de prueba",

    tarifario_id: TARIFARIO_ID,

    tarifario_nombre: "Tarifario de prueba",

    tarifario_protegido: false,

    tramo: "3_a_5",

    estado_economico: "sin_configurar",

    cantidad_componentes: 0,

    cantidad_componentes_protegidos: 0,

    costo_real: "0.00",

    ...cambios,
  };
}

const CURSO_A = crearCurso(1, {
  creditos: 2,

  tramo: "hasta_2",
});

const CURSO_B = crearCurso(2);

const CURSO_C = crearCurso(3, {
  creditos: 6,

  tramo: "6_o_mas",
});

// ======================================================
// OBTENER TARIFA FICTICIA
// ======================================================

function obtenerTarifa(
  responsabilidadId: string,

  tramo: TramoCredito = "3_a_5",
): TarifaDisponibleCostoCurso {
  const material = MATERIALES.find(
    (item) => item.responsabilidad_id === responsabilidadId,
  );

  const tarifa = material?.tarifas[tramo];

  if (!tarifa) {
    throw new Error("No se encontró la tarifa de prueba.");
  }

  return structuredClone(tarifa);
}

// ======================================================
// GENERAR COMPONENTE ECONOMICO FICTICIO
// ======================================================

function crearComponente(
  numero: number,

  responsabilidadId: string,

  cantidad: number,

  cambios: Partial<ComponenteCursoDetalle> = {},
): ComponenteCursoDetalle {
  const tarifa = obtenerTarifa(responsabilidadId);

  return {
    id: uuid(3000 + numero),

    curso_semestre_id: CURSO_B.curso_semestre_id,

    tarifa_id: tarifa.tarifa_id,

    responsabilidad_id: tarifa.responsabilidad_id,

    responsabilidad_nombre: tarifa.responsabilidad_nombre,

    tramo: tarifa.tramo,

    cantidad,

    cantidad_referencia: tarifa.cantidad_referencia,

    monto_unitario: tarifa.monto_unitario,

    subtotal: calcularSubtotalComponenteCosto(
      tarifa.monto_unitario,

      cantidad,
    ),

    tiene_trabajos_realizados: false,

    cantidad_trabajos_realizados: 0,

    protegido: false,

    created_at: FECHA,

    updated_at: FECHA,

    ...cambios,
  };
}

// ======================================================
// GENERAR DETALLE ECONOMICO INDIVIDUAL
// ======================================================

function crearDetalle(
  componentes: ComponenteCursoDetalle[] = [],
): CostoCursoDetalle {
  return {
    ...CURSO_B,

    estado_economico: componentes.length > 0 ? "configurado" : "sin_configurar",

    cantidad_componentes: componentes.length,

    cantidad_componentes_protegidos: componentes.filter(
      (componente) => componente.protegido,
    ).length,

    costo_real: sumarCostosEconomicos(
      componentes.map((componente) => componente.subtotal),
    ),

    tarifario: {
      id: TARIFARIO_ID,

      nombre: "Tarifario de prueba",

      bloqueado_at: null,

      updated_at: FECHA,
    },

    componentes,

    tarifas_disponibles: MATERIALES.map((material) =>
      obtenerTarifa(material.responsabilidad_id),
    ),
  };
}

// ======================================================
// SELECCIONES PARA CONFIGURACION MASIVA
// ======================================================

const TODOS_REFERENCIALES: ConfigurarMaterialMasivoInput[] = MATERIALES.map(
  (material) => ({
    responsabilidad_id: material.responsabilidad_id,

    cantidad: null,
  }),
);

const SELECCION_PARCIAL: ConfigurarMaterialMasivoInput[] = [
  {
    responsabilidad_id: MDI_ID,
    cantidad: null,
  },

  {
    responsabilidad_id: GUIA_ID,
    cantidad: null,
  },

  {
    responsabilidad_id: VIDEOS_ID,
    cantidad: 6,
  },
];

// ======================================================
// GRUPO A: CONFIGURACION INDIVIDUAL
// ======================================================

test("A01 - devuelve todos los materiales disponibles", () => {
  const resultado = construirMaterialesConfiguracionIndividual(crearDetalle());

  assert.equal(resultado.length, 6);
});

test("A02 - materiales inicialmente desmarcados", () => {
  const resultado = construirMaterialesConfiguracionIndividual(crearDetalle());

  assert.ok(resultado.every((material) => !material.seleccionado));
});

test("A03 - conserva cantidad referencial inicial", () => {
  const resultado = construirMaterialesConfiguracionIndividual(crearDetalle());

  const videos = resultado.find(
    (material) => material.responsabilidad_id === VIDEOS_ID,
  );

  assert.equal(videos?.cantidad, 4);
  assert.equal(videos?.cantidad_referencia, 4);
  assert.equal(videos?.subtotal, "0.00");
});

test("A04 - identifica materiales registrados", () => {
  const componente = crearComponente(1, MDI_ID, 1);

  const resultado = construirMaterialesConfiguracionIndividual(
    crearDetalle([componente]),
  );

  assert.equal(resultado.filter((material) => material.seleccionado).length, 1);
});

test("A05 - conserva cantidad personalizada existente", () => {
  const videos = crearComponente(2, VIDEOS_ID, 6);

  const resultado = construirMaterialesConfiguracionIndividual(
    crearDetalle([videos]),
  );

  const material = resultado.find(
    (item) => item.responsabilidad_id === VIDEOS_ID,
  );

  assert.equal(material?.cantidad, 6);
  assert.equal(material?.cantidad_referencia, 4);
  assert.equal(material?.subtotal, "900.00");
});

test("A06 - conserva identificador del componente", () => {
  const componente = crearComponente(3, MDI_ID, 1);

  const resultado = construirMaterialesConfiguracionIndividual(
    crearDetalle([componente]),
  );

  const material = resultado.find((item) => item.responsabilidad_id === MDI_ID);

  assert.equal(material?.componente_id, componente.id);
});

test("A07 - conserva precio histórico del componente", () => {
  const componente = crearComponente(4, VIDEOS_ID, 4, {
    monto_unitario: "125.00",
    subtotal: "500.00",
  });

  const resultado = construirMaterialesConfiguracionIndividual(
    crearDetalle([componente]),
  );

  const videos = resultado.find(
    (item) => item.responsabilidad_id === VIDEOS_ID,
  );

  assert.equal(videos?.monto_unitario, "125.00");
  assert.equal(videos?.subtotal, "500.00");
});

test("A08 - identifica componente protegido", () => {
  const componente = crearComponente(5, MDI_ID, 1, {
    protegido: true,
    tiene_trabajos_realizados: true,
    cantidad_trabajos_realizados: 2,
  });

  const resultado = construirMaterialesConfiguracionIndividual(
    crearDetalle([componente]),
  );

  const mdi = resultado.find((item) => item.responsabilidad_id === MDI_ID);

  assert.equal(mdi?.protegido, true);
  assert.equal(mdi?.cantidad_trabajos_realizados, 2);
});

test("A09 - protege componente si existen trabajos asociados", () => {
  const componente = crearComponente(6, MDI_ID, 1, {
    protegido: false,
    cantidad_trabajos_realizados: 1,
  });

  const resultado = construirMaterialesConfiguracionIndividual(
    crearDetalle([componente]),
  );

  const mdi = resultado.find((item) => item.responsabilidad_id === MDI_ID);

  assert.equal(mdi?.protegido, true);
});

test("A10 - permite utilizar tarifario protegido", () => {
  const detalle = crearDetalle();

  detalle.tarifario_protegido = true;

  detalle.tarifario = {
    ...detalle.tarifario!,
    bloqueado_at: FECHA,
  };

  assert.equal(construirMaterialesConfiguracionIndividual(detalle).length, 6);
});

test("A11 - devuelve lista vacía sin tarifario", () => {
  const detalle = crearDetalle();

  detalle.tarifario = null;
  detalle.tarifario_id = null;

  assert.deepEqual(construirMaterialesConfiguracionIndividual(detalle), []);
});

test("A12 - devuelve lista vacía sin tramo válido", () => {
  const detalle = crearDetalle();

  detalle.creditos = 2.5;
  detalle.tramo = null;

  assert.deepEqual(construirMaterialesConfiguracionIndividual(detalle), []);
});

test("A13 - rechaza componentes duplicados", () => {
  assert.throws(() =>
    construirMaterialesConfiguracionIndividual(
      crearDetalle([
        crearComponente(7, MDI_ID, 1),

        crearComponente(8, MDI_ID, 2),
      ]),
    ),
  );
});

test("A14 - rechaza tarifas disponibles duplicadas", () => {
  const detalle = crearDetalle();

  detalle.tarifas_disponibles.push(obtenerTarifa(MDI_ID));

  assert.throws(() => construirMaterialesConfiguracionIndividual(detalle));
});

test("A15 - rechaza tarifa de otro tarifario", () => {
  const detalle = crearDetalle();

  detalle.tarifas_disponibles[0].tarifario_id = OTRO_TARIFARIO_ID;

  assert.throws(() => construirMaterialesConfiguracionIndividual(detalle));
});

test("A16 - rechaza tarifa de otro tramo", () => {
  const detalle = crearDetalle();

  detalle.tarifas_disponibles[0].tramo = "hasta_2";

  assert.throws(() => construirMaterialesConfiguracionIndividual(detalle));
});

test("A17 - rechaza componente con tarifa incompatible", () => {
  const componente = crearComponente(9, MDI_ID, 1, {
    tarifa_id: uuid(9000),
  });

  assert.throws(() =>
    construirMaterialesConfiguracionIndividual(crearDetalle([componente])),
  );
});

test("A18 - rechaza componente histórico fuera del catálogo", () => {
  const detalle = crearDetalle([crearComponente(10, MDI_ID, 1)]);

  detalle.tarifas_disponibles = detalle.tarifas_disponibles.filter(
    (tarifa) => tarifa.responsabilidad_id !== MDI_ID,
  );

  assert.throws(() => construirMaterialesConfiguracionIndividual(detalle));
});

test("A19 - rechaza componente perteneciente a otro curso", () => {
  const componente = crearComponente(11, MDI_ID, 1, {
    curso_semestre_id: CURSO_A.curso_semestre_id,
  });

  assert.throws(() =>
    construirMaterialesConfiguracionIndividual(crearDetalle([componente])),
  );
});

test("A20 - rechaza cantidad referencial inválida", () => {
  const detalle = crearDetalle();

  detalle.tarifas_disponibles[0].cantidad_referencia = 0;

  assert.throws(() => construirMaterialesConfiguracionIndividual(detalle));
});

test("A21 - no modifica el detalle original", () => {
  const detalle = crearDetalle([crearComponente(12, VIDEOS_ID, 6)]);

  const original = structuredClone(detalle);

  construirMaterialesConfiguracionIndividual(detalle);

  assert.deepEqual(detalle, original);
});

// ======================================================
// GRUPO B: PREVISUALIZACION MASIVA INDIVIDUAL
// ======================================================

test("B01 - calcula costo referencial hasta 2 créditos", () => {
  const resultado = calcularCostoEstimadoCursoMasivo(
    CURSO_A,
    TODOS_REFERENCIALES,
    MATERIALES,
  );

  assert.equal(resultado.costo_estimado, "2790.00");
  assert.equal(resultado.cantidad_componentes, 6);
});

test("B02 - calcula costo referencial de 3 a 5 créditos", () => {
  const resultado = calcularCostoEstimadoCursoMasivo(
    CURSO_B,
    TODOS_REFERENCIALES,
    MATERIALES,
  );

  assert.equal(resultado.costo_estimado, "3090.00");
});

test("B03 - calcula costo referencial de 6 o más créditos", () => {
  const resultado = calcularCostoEstimadoCursoMasivo(
    CURSO_C,
    TODOS_REFERENCIALES,
    MATERIALES,
  );

  assert.equal(resultado.costo_estimado, "3390.00");
});

test("B04 - calcula selección parcial hasta 2 créditos", () => {
  const resultado = calcularCostoEstimadoCursoMasivo(
    CURSO_A,
    SELECCION_PARCIAL,
    MATERIALES,
  );

  assert.equal(resultado.costo_estimado, "2200.00");
  assert.equal(resultado.cantidad_componentes, 3);
});

test("B05 - calcula selección parcial de 3 a 5 créditos", () => {
  assert.equal(
    calcularCostoEstimadoCursoMasivo(CURSO_B, SELECCION_PARCIAL, MATERIALES)
      .costo_estimado,

    "2500.00",
  );
});

test("B06 - calcula selección parcial de 6 o más créditos", () => {
  assert.equal(
    calcularCostoEstimadoCursoMasivo(CURSO_C, SELECCION_PARCIAL, MATERIALES)
      .costo_estimado,

    "2800.00",
  );
});

test("B07 - permite cantidades referenciales diferentes por tramo", () => {
  const materiales = structuredClone(MATERIALES);

  const videos = materiales.find(
    (material) => material.responsabilidad_id === VIDEOS_ID,
  )!;

  videos.tarifas.hasta_2!.cantidad_referencia = 2;
  videos.tarifas["3_a_5"]!.cantidad_referencia = 4;
  videos.tarifas["6_o_mas"]!.cantidad_referencia = 6;

  const seleccion = [
    {
      responsabilidad_id: VIDEOS_ID,
      cantidad: null,
    },
  ];

  const costos = [CURSO_A, CURSO_B, CURSO_C].map(
    (curso) =>
      calcularCostoEstimadoCursoMasivo(curso, seleccion, materiales)
        .costo_estimado,
  );

  assert.deepEqual(costos, ["300.00", "600.00", "900.00"]);
});

test("B08 - aplica cantidad personalizada sobre la referencial", () => {
  const resultado = calcularCostoEstimadoCursoMasivo(
    CURSO_B,
    [
      {
        responsabilidad_id: VIDEOS_ID,
        cantidad: 10,
      },
    ],
    MATERIALES,
  );

  assert.equal(resultado.costo_estimado, "1500.00");
});

test("B09 - permite configurar curso con tarifario protegido", () => {
  const resultado = calcularCostoEstimadoCursoMasivo(
    {
      ...CURSO_B,
      tarifario_protegido: true,
    },
    SELECCION_PARCIAL,
    MATERIALES,
  );

  assert.equal(resultado.costo_estimado, "2500.00");
});

test("B10 - rechaza curso previamente configurado", () => {
  assert.throws(() =>
    calcularCostoEstimadoCursoMasivo(
      {
        ...CURSO_B,
        estado_economico: "configurado",
        cantidad_componentes: 1,
        costo_real: "300.00",
      },
      SELECCION_PARCIAL,
      MATERIALES,
    ),
  );
});

test("B11 - rechaza curso sin tarifario", () => {
  assert.throws(() =>
    calcularCostoEstimadoCursoMasivo(
      {
        ...CURSO_B,
        tarifario_id: null,
      },
      SELECCION_PARCIAL,
      MATERIALES,
    ),
  );
});

test("B12 - rechaza curso con tramo inconsistente", () => {
  assert.throws(() =>
    calcularCostoEstimadoCursoMasivo(
      {
        ...CURSO_B,
        tramo: "hasta_2",
      },
      SELECCION_PARCIAL,
      MATERIALES,
    ),
  );
});

test("B13 - rechaza material fuera del catálogo", () => {
  assert.throws(() =>
    calcularCostoEstimadoCursoMasivo(
      CURSO_B,
      [
        {
          responsabilidad_id: uuid(9999),
          cantidad: 1,
        },
      ],
      MATERIALES,
    ),
  );
});

test("B14 - rechaza tarifa inexistente para un tramo", () => {
  const materiales = structuredClone(MATERIALES);

  const mdi = materiales.find(
    (material) => material.responsabilidad_id === MDI_ID,
  )!;

  delete mdi.tarifas["3_a_5"];

  assert.throws(() =>
    calcularCostoEstimadoCursoMasivo(CURSO_B, SELECCION_PARCIAL, materiales),
  );
});

test("B15 - rechaza tarifa correspondiente a otro tarifario", () => {
  const materiales = structuredClone(MATERIALES);

  const mdi = materiales.find(
    (material) => material.responsabilidad_id === MDI_ID,
  )!;

  mdi.tarifas["3_a_5"]!.tarifario_id = OTRO_TARIFARIO_ID;

  assert.throws(() =>
    calcularCostoEstimadoCursoMasivo(CURSO_B, SELECCION_PARCIAL, materiales),
  );
});

test("B16 - rechaza catálogo con materiales duplicados", () => {
  assert.throws(() =>
    calcularCostoEstimadoCursoMasivo(CURSO_B, SELECCION_PARCIAL, [
      ...MATERIALES,
      MATERIALES[0],
    ]),
  );
});

test("B17 - rechaza selección de materiales duplicados", () => {
  assert.throws(() =>
    calcularCostoEstimadoCursoMasivo(
      CURSO_B,
      [
        {
          responsabilidad_id: MDI_ID,
          cantidad: 1,
        },
        {
          responsabilidad_id: MDI_ID,
          cantidad: 2,
        },
      ],
      MATERIALES,
    ),
  );
});

test("B18 - rechaza cantidad referencial fuera del límite", () => {
  const materiales = structuredClone(MATERIALES);

  const mdi = materiales.find(
    (material) => material.responsabilidad_id === MDI_ID,
  )!;

  mdi.tarifas["3_a_5"]!.cantidad_referencia = 100000000;

  assert.throws(() =>
    calcularCostoEstimadoCursoMasivo(CURSO_B, SELECCION_PARCIAL, materiales),
  );
});

test("B19 - acepta costo económico cero", () => {
  const materiales = structuredClone(MATERIALES);

  const mdi = materiales.find(
    (material) => material.responsabilidad_id === MDI_ID,
  )!;

  mdi.tarifas["3_a_5"]!.monto_unitario = "0.00";

  const resultado = calcularCostoEstimadoCursoMasivo(
    CURSO_B,
    [
      {
        responsabilidad_id: MDI_ID,
        cantidad: 1,
      },
    ],
    materiales,
  );

  assert.equal(resultado.costo_estimado, "0.00");
  assert.equal(resultado.cantidad_componentes, 1);
});

test("B20 - calcula céntimos sin pérdida de precisión", () => {
  const materiales = structuredClone(MATERIALES);

  const videos = materiales.find(
    (material) => material.responsabilidad_id === VIDEOS_ID,
  )!;

  videos.tarifas["3_a_5"]!.monto_unitario = "0.10";

  const resultado = calcularCostoEstimadoCursoMasivo(
    CURSO_B,
    [
      {
        responsabilidad_id: VIDEOS_ID,
        cantidad: 3,
      },
    ],
    materiales,
  );

  assert.equal(resultado.costo_estimado, "0.30");
});

test("B21 - no modifica curso, materiales ni selección", () => {
  const curso = structuredClone(CURSO_B);

  const materiales = structuredClone(MATERIALES);

  const seleccion = structuredClone(SELECCION_PARCIAL);

  calcularCostoEstimadoCursoMasivo(curso, seleccion, materiales);

  assert.deepEqual(curso, CURSO_B);
  assert.deepEqual(materiales, MATERIALES);
  assert.deepEqual(seleccion, SELECCION_PARCIAL);
});

// ======================================================
// GRUPO C: PREVISUALIZACION CONSOLIDADA
// ======================================================

const PREVISIONES = [CURSO_A, CURSO_B, CURSO_C].map((curso) =>
  calcularCostoEstimadoCursoMasivo(curso, SELECCION_PARCIAL, MATERIALES),
);

test("C01 - devuelve los tres tramos sin cursos", () => {
  const resultado = calcularPrevisualizacionCostosPorTramo([]);

  assert.equal(resultado.length, 3);

  assert.ok(
    resultado.every(
      (item) =>
        item.cantidad_cursos === 0 &&
        item.cantidad_componentes === 0 &&
        item.costo_estimado === "0.00",
    ),
  );
});

test("C02 - consolida correctamente los tres tramos", () => {
  assert.deepEqual(
    calcularPrevisualizacionCostosPorTramo(PREVISIONES),

    [
      {
        tramo: "hasta_2",
        cantidad_cursos: 1,
        cantidad_componentes: 3,
        costo_estimado: "2200.00",
      },

      {
        tramo: "3_a_5",
        cantidad_cursos: 1,
        cantidad_componentes: 3,
        costo_estimado: "2500.00",
      },

      {
        tramo: "6_o_mas",
        cantidad_cursos: 1,
        cantidad_componentes: 3,
        costo_estimado: "2800.00",
      },
    ],
  );
});

test("C03 - calcula costo total de los tres cursos", () => {
  const resumen = calcularPrevisualizacionCostosPorTramo(PREVISIONES);

  assert.equal(
    sumarCostosEconomicos(resumen.map((item) => item.costo_estimado)),

    "7500.00",
  );
});

test("C04 - consolida varios cursos del mismo tramo", () => {
  const otroCurso = crearCurso(4);

  const otroResultado = calcularCostoEstimadoCursoMasivo(
    otroCurso,
    SELECCION_PARCIAL,
    MATERIALES,
  );

  const resultado = calcularPrevisualizacionCostosPorTramo([
    ...PREVISIONES,
    otroResultado,
  ]);

  assert.deepEqual(resultado[1], {
    tramo: "3_a_5",
    cantidad_cursos: 2,
    cantidad_componentes: 6,
    costo_estimado: "5000.00",
  });
});

test("C05 - rechaza cursos duplicados", () => {
  assert.throws(() =>
    calcularPrevisualizacionCostosPorTramo([PREVISIONES[0], PREVISIONES[0]]),
  );
});

test("C06 - rechaza tramo incompatible con créditos", () => {
  const curso: CursoPrevisualizacionMasiva = {
    ...PREVISIONES[0],

    tramo: "6_o_mas",
  };

  assert.throws(() => calcularPrevisualizacionCostosPorTramo([curso]));
});

test("C07 - rechaza cantidad de componentes inválida", () => {
  assert.throws(() =>
    calcularPrevisualizacionCostosPorTramo([
      {
        ...PREVISIONES[0],
        cantidad_componentes: 0,
      },
    ]),
  );
});

test("C08 - rechaza costo estimado negativo", () => {
  assert.throws(() =>
    calcularPrevisualizacionCostosPorTramo([
      {
        ...PREVISIONES[0],
        costo_estimado: "-10.00",
      },
    ]),
  );
});

test("C09 - conserva importes consolidados grandes", () => {
  const cursos: CursoPrevisualizacionMasiva[] = [
    {
      ...PREVISIONES[1],
      costo_estimado: "999999999999999999.99",
    },

    {
      ...PREVISIONES[1],
      curso_semestre_id: uuid(9998),
      costo_estimado: "0.01",
    },
  ];

  const resultado = calcularPrevisualizacionCostosPorTramo(cursos);

  assert.equal(resultado[1].costo_estimado, "1000000000000000000.00");
});

test("C10 - no modifica resultados originales", () => {
  const original = structuredClone(PREVISIONES);

  calcularPrevisualizacionCostosPorTramo(PREVISIONES);

  assert.deepEqual(PREVISIONES, original);
});
