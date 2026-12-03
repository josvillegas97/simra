import { supabase } from "../lib/supabase.server";

import { TRAMOS_CREDITOS, type TramoCredito } from "../types/tarifario";

import type {
  ComponenteCurso,
  CursoCostoAcademico,
  CostoCursoResumen,
  CostoCursoDetalle,
  ComponenteCursoDetalle,
  TarifarioCostoCurso,
  TarifaDisponibleCostoCurso,
  MaterialConfiguracionMasiva,
  FiltrosCostosCursos,
  IndicadoresCostosCursos,
  ResumenCostosPorTramo,
  ResultadoGuardarCostoCurso,
  ResultadoConfigurarCostosCursosMasivo,
  CursoOmitidoConfiguracionMasiva,
  CursoPrevisualizacionMasiva,
  PrevisualizacionConfiguracionMasiva,
  CursoCostoConsulta,
  MaterialCostoAsignado,
  EstadoValorizacionCurso,
} from "../types/costo-curso";

import {
  listarTarifasDetalle,
  listarMaterialesAcademicos,
} from "./tarifarios.server";

import {
  validarResultadoGuardarCostoCurso,
  validarResultadoConfigurarCostosCursosMasivo,
} from "../utils/resultados-costos";

export {
  validarResultadoGuardarCostoCurso,
  validarResultadoConfigurarCostosCursosMasivo,
} from "../utils/resultados-costos";

import {
  calcularCostoEstimadoCursoMasivo,
  calcularPrevisualizacionCostosPorTramo,
} from "../utils/previsualizacion-costos";

export {
  construirMaterialesConfiguracionIndividual,
  calcularCostoEstimadoCursoMasivo,
  calcularPrevisualizacionCostosPorTramo,
} from "../utils/previsualizacion-costos";

import {
  filtrarCostosCursos,
  calcularIndicadoresCostosCursos,
  calcularResumenCostosPorTramo,
  listarCursosSinTramoEconomico,
  listarCursosSinTarifarioEconomico,
  listarCursosPendientesConfiguracion,
} from "../utils/indicadores-costos";

export {
  filtrarCostosCursos,
  calcularIndicadoresCostosCursos,
  calcularResumenCostosPorTramo,
  listarCursosSinTramoEconomico,
  listarCursosSinTarifarioEconomico,
  listarCursosPendientesConfiguracion,
  listarCursosElegiblesConfiguracionMasiva,
} from "../utils/indicadores-costos";

import {
  validarUUIDCostoCurso,
  obtenerTramoCreditoCostoCurso,
  validarCantidadComponente,
  normalizarMontoUnitarioCosto,
  calcularSubtotalComponenteCosto,
  sumarCostosEconomicos,
  calcularCostoRealCurso,
  validarGuardarCostoCursoInput,
  validarConfigurarCostosCursosMasivoInput,
} from "../utils/costos-curso";

// Mantener compatibilidad con las exportaciones
// anteriores del servicio economico.

export {
  validarUUIDCostoCurso,
  obtenerTramoCreditoCostoCurso,
  validarCantidadComponente,
  normalizarImporteEconomico,
  normalizarMontoUnitarioCosto,
  calcularSubtotalComponenteCosto,
  sumarCostosEconomicos,
  calcularCostoRealCurso,
  validarComponentesCostoCurso,
  validarGuardarCostoCursoInput,
  validarCursosConfiguracionMasiva,
  validarMaterialesConfiguracionMasiva,
  validarConfigurarCostosCursosMasivoInput,
} from "../utils/costos-curso";

// ======================================================
// TIPOS INTERNOS PARA CONSULTAS A SUPABASE
// ======================================================

interface FacultadCostoFila {
  id: string;
  nombre: string;
}

interface EscuelaCostoFila {
  id: string;
  facultad_id: string;
  nombre: string;
}

interface CursoCostoFila {
  id: string;
  escuela_id: string;
  nombre: string;
  creditos: number;
  ciclo: number;
}

interface CursoSemestreCostoFila {
  id: string;
  curso_id: string;
  semestre_id: string;
}

interface SemestreCostoFila {
  id: string;
  codigo: string;
  tarifario_id: string | null;
}

interface TrabajoCostoFila {
  id: string;
  componente_id: string;
}

// ======================================================
// CONSTANTES DE CONSULTA
// ======================================================

const TAMANO_PAGINA_COSTOS = 200;

// ======================================================
// RECUPERAR TODAS LAS PAGINAS DE UNA CONSULTA
// ======================================================

async function consultarPaginasCostos<T>(
  consultarPagina: (
    desde: number,

    hasta: number,
  ) => PromiseLike<{
    data: T[] | null;

    error: unknown;
  }>,
): Promise<T[]> {
  const registros: T[] = [];

  let desde = 0;

  while (true) {
    const hasta = desde + TAMANO_PAGINA_COSTOS - 1;

    const { data, error } = await consultarPagina(desde, hasta);

    if (error) {
      throw error;
    }

    const pagina = data ?? [];

    registros.push(...pagina);

    if (pagina.length < TAMANO_PAGINA_COSTOS) {
      break;
    }

    desde += pagina.length;
  }

  return registros;
}

// ======================================================
// CONSULTAR SEMESTRES
// ======================================================

async function listarSemestresCosto(): Promise<SemestreCostoFila[]> {
  return consultarPaginasCostos<SemestreCostoFila>((desde, hasta) =>
    supabase

      .from("semestres")

      .select("id, codigo, tarifario_id")

      .order("id", {
        ascending: true,
      })

      .range(desde, hasta),
  );
}

// ======================================================
// CONSULTAR FACULTADES
// ======================================================

async function listarFacultadesCosto(): Promise<FacultadCostoFila[]> {
  return consultarPaginasCostos<FacultadCostoFila>((desde, hasta) =>
    supabase

      .from("facultades")

      .select("id, nombre")

      .order("id", {
        ascending: true,
      })

      .range(desde, hasta),
  );
}

// ======================================================
// CONSULTAR ESCUELAS
// ======================================================

async function listarEscuelasCosto(): Promise<EscuelaCostoFila[]> {
  return consultarPaginasCostos<EscuelaCostoFila>((desde, hasta) =>
    supabase

      .from("escuelas")

      .select("id, facultad_id, nombre")

      .order("id", {
        ascending: true,
      })

      .range(desde, hasta),
  );
}

// ======================================================
// CONSULTAR CURSOS ACADEMICOS
// ======================================================

async function listarCursosAcademicosCosto(): Promise<CursoCostoFila[]> {
  return consultarPaginasCostos<CursoCostoFila>((desde, hasta) =>
    supabase

      .from("cursos")

      .select("id, escuela_id, nombre, creditos, ciclo")

      .order("id", {
        ascending: true,
      })

      .range(desde, hasta),
  );
}

// ======================================================
// CONSULTAR CURSOS POR SEMESTRE
// ======================================================

async function listarCursosSemestreCosto(
  semestreId?: string,
): Promise<CursoSemestreCostoFila[]> {
  const identificador = semestreId
    ? validarUUIDCostoCurso(semestreId, "Semestre")
    : undefined;

  return consultarPaginasCostos<CursoSemestreCostoFila>((desde, hasta) => {
    let consulta = supabase

      .from("cursos_semestre")

      .select("id, curso_id, semestre_id");

    if (identificador) {
      consulta = consulta.eq(
        "semestre_id",

        identificador,
      );
    }

    return consulta

      .order("id", {
        ascending: true,
      })

      .range(desde, hasta);
  });
}

// ======================================================
// CONSULTAR TARIFARIOS
// ======================================================

async function listarTarifariosCosto(): Promise<TarifarioCostoCurso[]> {
  return consultarPaginasCostos<TarifarioCostoCurso>((desde, hasta) =>
    supabase

      .from("tarifarios")

      .select("id, nombre, bloqueado_at, updated_at")

      .order("id", {
        ascending: true,
      })

      .range(desde, hasta),
  );
}

// ======================================================
// DIVIDIR IDENTIFICADORES EN LOTES
// ======================================================

function dividirIdsCostos(
  identificadores: readonly string[],

  tamano = 100,
): string[][] {
  const ids = [
    ...new Set(
      identificadores.map((id) => validarUUIDCostoCurso(id, "Identificador")),
    ),
  ];

  const lotes: string[][] = [];

  for (let indice = 0; indice < ids.length; indice += tamano) {
    lotes.push(ids.slice(indice, indice + tamano));
  }

  return lotes;
}

// ======================================================
// CONSULTAR COMPONENTES ECONOMICOS
// ======================================================

export async function listarComponentesCostosCursos(
  cursosSemestreIds: readonly string[],
): Promise<ComponenteCurso[]> {
  if (cursosSemestreIds.length === 0) {
    return [];
  }

  const componentes: ComponenteCurso[] = [];

  const lotes = dividirIdsCostos(cursosSemestreIds);

  for (const lote of lotes) {
    const registros = await consultarPaginasCostos<ComponenteCurso>(
      (desde, hasta) =>
        supabase

          .from("componentes_curso")

          .select(
            `

                        id,
                        curso_semestre_id,
                        tarifa_id,
                        cantidad,
                        monto_unitario,
                        created_at,
                        updated_at

                    `,
          )

          .in("curso_semestre_id", lote)

          .order("id", {
            ascending: true,
          })

          .range(desde, hasta),
    );

    componentes.push(...registros);
  }

  return componentes;
}

// ======================================================
// CONTAR TRABAJOS POR COMPONENTE
// ======================================================

export async function contarTrabajosPorComponente(
  componenteIds: readonly string[],
): Promise<Map<string, number>> {
  const cantidades = new Map<string, number>();

  if (componenteIds.length === 0) {
    return cantidades;
  }

  const lotes = dividirIdsCostos(componenteIds);

  for (const lote of lotes) {
    const trabajos = await consultarPaginasCostos<TrabajoCostoFila>(
      (desde, hasta) =>
        supabase

          .from("trabajos_realizados")

          .select("id, componente_id")

          .in("componente_id", lote)

          .order("id", {
            ascending: true,
          })

          .range(desde, hasta),
    );

    for (const trabajo of trabajos) {
      const cantidadActual = cantidades.get(trabajo.componente_id) ?? 0;

      cantidades.set(
        trabajo.componente_id,

        cantidadActual + 1,
      );
    }
  }

  return cantidades;
}

// ======================================================
// CONSULTAR RESUMEN ECONOMICO DE LOS CURSOS
// ======================================================

export async function listarCostosCursos(
  filtros: FiltrosCostosCursos = {},
): Promise<CostoCursoResumen[]> {
  const filtrosNormalizados: FiltrosCostosCursos = {
    ...filtros,
  };

  if (filtros.semestre_id) {
    filtrosNormalizados.semestre_id = validarUUIDCostoCurso(
      filtros.semestre_id,

      "Semestre",
    );
  }

  if (filtros.facultad_id) {
    filtrosNormalizados.facultad_id = validarUUIDCostoCurso(
      filtros.facultad_id,

      "Facultad",
    );
  }

  if (filtros.escuela_id) {
    filtrosNormalizados.escuela_id = validarUUIDCostoCurso(
      filtros.escuela_id,

      "Escuela",
    );
  }

  // Recuperar informacion institucional.

  const [semestres, facultades, escuelas, cursos, cursosSemestre, tarifarios] =
    await Promise.all([
      listarSemestresCosto(),

      listarFacultadesCosto(),

      listarEscuelasCosto(),

      listarCursosAcademicosCosto(),

      listarCursosSemestreCosto(filtrosNormalizados.semestre_id),

      listarTarifariosCosto(),
    ]);

  // Recuperar componentes economicos.

  const componentes = await listarComponentesCostosCursos(
    cursosSemestre.map((curso) => curso.id),
  );

  // Recuperar trabajos relacionados.

  const trabajosPorComponente = await contarTrabajosPorComponente(
    componentes.map((componente) => componente.id),
  );

  // Crear mapas de referencia.

  const mapaSemestres = new Map(
    semestres.map((semestre) => [semestre.id, semestre]),
  );

  const mapaFacultades = new Map(
    facultades.map((facultad) => [facultad.id, facultad]),
  );

  const mapaEscuelas = new Map(
    escuelas.map((escuela) => [escuela.id, escuela]),
  );

  const mapaCursos = new Map(cursos.map((curso) => [curso.id, curso]));

  const mapaTarifarios = new Map(
    tarifarios.map((tarifario) => [tarifario.id, tarifario]),
  );

  // Agrupar componentes por curso.

  const componentesPorCurso = new Map<string, ComponenteCurso[]>();

  for (const componente of componentes) {
    const grupo = componentesPorCurso.get(componente.curso_semestre_id) ?? [];

    grupo.push(componente);

    componentesPorCurso.set(
      componente.curso_semestre_id,

      grupo,
    );
  }

  // Construir resumen economico.

  const resultados: CostoCursoResumen[] = [];

  for (const cursoSemestre of cursosSemestre) {
    const curso = mapaCursos.get(cursoSemestre.curso_id);

    const semestre = mapaSemestres.get(cursoSemestre.semestre_id);

    if (!curso || !semestre) {
      throw new Error(
        "No se encontró la información " +
          "académica del curso por semestre: " +
          cursoSemestre.id,
      );
    }

    const escuela = mapaEscuelas.get(curso.escuela_id);

    if (!escuela) {
      throw new Error(`No se encontró la escuela del curso ${curso.nombre}.`);
    }

    const facultad = mapaFacultades.get(escuela.facultad_id);

    if (!facultad) {
      throw new Error(
        `No se encontró la facultad de la escuela ${escuela.nombre}.`,
      );
    }

    const tarifario = semestre.tarifario_id
      ? mapaTarifarios.get(semestre.tarifario_id)
      : undefined;

    if (semestre.tarifario_id && !tarifario) {
      throw new Error(
        `No se encontró el tarifario del semestre ${semestre.codigo}.`,
      );
    }

    // Determinar tramo.
    // Los creditos incompatibles se
    // representaran con tramo null.

    let tramo: TramoCredito | null = null;

    try {
      tramo = obtenerTramoCreditoCostoCurso(curso.creditos);
    } catch {
      tramo = null;
    }

    const componentesCurso = componentesPorCurso.get(cursoSemestre.id) ?? [];

    const cantidadProtegidos = componentesCurso.filter(
      (componente) => (trabajosPorComponente.get(componente.id) ?? 0) > 0,
    ).length;

    const datosAcademicos: CursoCostoAcademico = {
      curso_semestre_id: cursoSemestre.id,

      curso_id: curso.id,

      curso_nombre: curso.nombre,

      creditos: curso.creditos,

      ciclo: curso.ciclo,

      semestre_id: semestre.id,

      semestre_codigo: semestre.codigo,

      facultad_id: facultad.id,

      facultad_nombre: facultad.nombre,

      escuela_id: escuela.id,

      escuela_nombre: escuela.nombre,
    };

    resultados.push({
      ...datosAcademicos,

      tarifario_id: semestre.tarifario_id,

      tarifario_nombre: tarifario?.nombre ?? null,

      tarifario_protegido: Boolean(tarifario?.bloqueado_at),

      tramo,

      estado_economico:
        componentesCurso.length > 0 ? "configurado" : "sin_configurar",

      cantidad_componentes: componentesCurso.length,

      cantidad_componentes_protegidos: cantidadProtegidos,

      costo_real: calcularCostoRealCurso(componentesCurso),
    });
  }

  // Aplicar filtros y orden institucional.

  return filtrarCostosCursos(
    resultados,

    filtrosNormalizados,
  ).sort(
    (a, b) =>
      b.semestre_codigo.localeCompare(a.semestre_codigo) ||
      a.facultad_nombre.localeCompare(b.facultad_nombre, "es", {
        sensitivity: "base",
      }) ||
      a.escuela_nombre.localeCompare(b.escuela_nombre, "es", {
        sensitivity: "base",
      }) ||
      a.ciclo - b.ciclo ||
      a.curso_nombre.localeCompare(b.curso_nombre, "es", {
        sensitivity: "base",
      }) ||
      a.curso_semestre_id.localeCompare(b.curso_semestre_id),
  );
}

// ======================================================
// CONSTANTE DEL CATALOGO ECONOMICO
// ======================================================

const PRINCIPAL_MATERIALES_COSTOS = "Elaboracion de materiales academicos";

// ======================================================
// CONSULTAR TARIFARIO DE UN CURSO
// ======================================================

export async function obtenerTarifarioCostoCurso(
  tarifarioId: string,
): Promise<TarifarioCostoCurso | null> {
  const id = validarUUIDCostoCurso(tarifarioId, "Tarifario");

  const { data, error } = await supabase

    .from("tarifarios")

    .select(
      `
            id,
            nombre,
            bloqueado_at,
            updated_at
        `,
    )

    .eq("id", id)

    .maybeSingle();

  if (error) {
    throw error;
  }

  return data as TarifarioCostoCurso | null;
}

// ======================================================
// CONSULTAR TARIFAS DISPONIBLES POR TRAMO
// ======================================================

export async function listarTarifasDisponiblesCostoCurso(
  tarifarioId: string,

  tramo: TramoCredito,
): Promise<TarifaDisponibleCostoCurso[]> {
  const id = validarUUIDCostoCurso(tarifarioId, "Tarifario");

  if (tramo !== "hasta_2" && tramo !== "3_a_5" && tramo !== "6_o_mas") {
    throw new Error("El tramo tarifario no es válido.");
  }

  const tarifas = await listarTarifasDetalle(id);

  const responsabilidades = new Set<string>();

  const disponibles: TarifaDisponibleCostoCurso[] = [];

  for (const tarifa of tarifas) {
    // Considerar solamente materiales
    // del tramo correspondiente.

    if (tarifa.tramo !== tramo) {
      continue;
    }

    if (tarifa.responsabilidad.principal !== PRINCIPAL_MATERIALES_COSTOS) {
      continue;
    }

    if (responsabilidades.has(tarifa.responsabilidad_id)) {
      throw new Error(
        "El tarifario contiene materiales " + "duplicados para el mismo tramo.",
      );
    }

    responsabilidades.add(tarifa.responsabilidad_id);

    disponibles.push({
      tarifa_id: tarifa.id,

      tarifario_id: tarifa.tarifario_id,

      responsabilidad_id: tarifa.responsabilidad_id,

      responsabilidad_nombre: tarifa.responsabilidad.secundaria,

      tramo: tarifa.tramo,

      cantidad_referencia: validarCantidadComponente(
        tarifa.cantidad_referencia,
      ),

      monto_unitario: normalizarMontoUnitarioCosto(tarifa.monto_unitario),
    });
  }

  return disponibles.sort((a, b) =>
    a.responsabilidad_nombre.localeCompare(
      b.responsabilidad_nombre,

      "es",

      {
        sensitivity: "base",
      },
    ),
  );
}

// ======================================================
// CONSULTAR COMPONENTES DETALLADOS DE UN CURSO
// ======================================================

export async function listarComponentesDetalleCostoCurso(
  cursoSemestreId: string,
): Promise<ComponenteCursoDetalle[]> {
  const id = validarUUIDCostoCurso(
    cursoSemestreId,

    "Curso por semestre",
  );

  const componentes = await listarComponentesCostosCursos([id]);

  if (componentes.length === 0) {
    return [];
  }

  // Recuperar tarifas historicas utilizadas
  // por los componentes registrados.

  interface TarifaHistoricaFila {
    id: string;

    responsabilidad_id: string;

    tramo: TramoCredito;

    cantidad_referencia: number;
  }

  interface ResponsabilidadHistoricaFila {
    id: string;

    secundaria: string;
  }

  const tarifasHistoricas: TarifaHistoricaFila[] = [];

  const responsabilidadesHistoricas: ResponsabilidadHistoricaFila[] = [];

  const tarifasIds = componentes.map((componente) => componente.tarifa_id);

  for (const lote of dividirIdsCostos(tarifasIds)) {
    const registros = await consultarPaginasCostos<TarifaHistoricaFila>(
      (desde, hasta) =>
        supabase

          .from("tarifas")

          .select(
            `
                        id,
                        responsabilidad_id,
                        tramo,
                        cantidad_referencia
                    `,
          )

          .in("id", lote)

          .order("id", {
            ascending: true,
          })

          .range(desde, hasta),
    );

    tarifasHistoricas.push(...registros);
  }

  // Recuperar las responsabilidades
  // correspondientes a las tarifas historicas.

  const responsabilidadesIds = tarifasHistoricas.map(
    (tarifa) => tarifa.responsabilidad_id,
  );

  for (const lote of dividirIdsCostos(responsabilidadesIds)) {
    const registros =
      await consultarPaginasCostos<ResponsabilidadHistoricaFila>(
        (desde, hasta) =>
          supabase

            .from("responsabilidades")

            .select("id, secundaria")

            .in("id", lote)

            .order("id", {
              ascending: true,
            })

            .range(desde, hasta),
      );

    responsabilidadesHistoricas.push(...registros);
  }

  // Recuperar trabajos realizados.

  const trabajosPorComponente = await contarTrabajosPorComponente(
    componentes.map((componente) => componente.id),
  );

  // Construir mapas de referencia.

  const mapaTarifas = new Map(
    tarifasHistoricas.map((tarifa) => [tarifa.id, tarifa]),
  );

  const mapaResponsabilidades = new Map(
    responsabilidadesHistoricas.map((responsabilidad) => [
      responsabilidad.id,

      responsabilidad,
    ]),
  );

  const detalles: ComponenteCursoDetalle[] = [];

  for (const componente of componentes) {
    const tarifa = mapaTarifas.get(componente.tarifa_id);

    if (!tarifa) {
      throw new Error(
        "No se encontró la tarifa histórica " +
          `del componente ${componente.id}.`,
      );
    }

    const responsabilidad = mapaResponsabilidades.get(
      tarifa.responsabilidad_id,
    );

    if (!responsabilidad) {
      throw new Error(
        "No se encontró la responsabilidad " +
          `del componente ${componente.id}.`,
      );
    }

    const cantidadTrabajos = trabajosPorComponente.get(componente.id) ?? 0;

    const cantidad = validarCantidadComponente(componente.cantidad);

    // Utilizar el precio historico almacenado
    // en el componente, no un precio nuevo.

    const montoUnitario = normalizarMontoUnitarioCosto(
      componente.monto_unitario,
    );

    const subtotal = calcularSubtotalComponenteCosto(
      montoUnitario,

      cantidad,
    );

    detalles.push({
      id: componente.id,

      curso_semestre_id: componente.curso_semestre_id,

      tarifa_id: componente.tarifa_id,

      responsabilidad_id: responsabilidad.id,

      responsabilidad_nombre: responsabilidad.secundaria,

      tramo: tarifa.tramo,

      cantidad,

      cantidad_referencia: tarifa.cantidad_referencia,

      monto_unitario: montoUnitario,

      subtotal,

      tiene_trabajos_realizados: cantidadTrabajos > 0,

      cantidad_trabajos_realizados: cantidadTrabajos,

      protegido: cantidadTrabajos > 0,

      created_at: componente.created_at,

      updated_at: componente.updated_at,
    });
  }

  return detalles.sort((a, b) =>
    a.responsabilidad_nombre.localeCompare(
      b.responsabilidad_nombre,

      "es",

      {
        sensitivity: "base",
      },
    ),
  );
}

// ======================================================
// CONSULTAR DETALLE ECONOMICO COMPLETO DE UN CURSO
// ======================================================

export async function obtenerCostoCursoDetalle(
  cursoSemestreId: string,
): Promise<CostoCursoDetalle> {
  const id = validarUUIDCostoCurso(
    cursoSemestreId,

    "Curso por semestre",
  );

  // Identificar el semestre del curso.

  const {
    data: cursoSemestre,

    error: errorCurso,
  } = await supabase

    .from("cursos_semestre")

    .select("id, curso_id, semestre_id")

    .eq("id", id)

    .maybeSingle();

  if (errorCurso) {
    throw errorCurso;
  }

  if (!cursoSemestre) {
    throw new Error("No se encontró el curso por semestre.");
  }

  // Reutilizar la consulta de resumen
  // economico desarrollada anteriormente.

  const cursos = await listarCostosCursos({
    semestre_id: cursoSemestre.semestre_id,
  });

  const resumen = cursos.find((curso) => curso.curso_semestre_id === id);

  if (!resumen) {
    throw new Error("No se encontró la información " + "económica del curso.");
  }

  // Consultar componentes, tarifario y
  // materiales disponibles.

  const [componentes, tarifario, tarifasDisponibles] = await Promise.all([
    listarComponentesDetalleCostoCurso(id),

    resumen.tarifario_id
      ? obtenerTarifarioCostoCurso(resumen.tarifario_id)
      : Promise.resolve(null),

    resumen.tarifario_id && resumen.tramo
      ? listarTarifasDisponiblesCostoCurso(
          resumen.tarifario_id,

          resumen.tramo,
        )
      : Promise.resolve([] as TarifaDisponibleCostoCurso[]),
  ]);

  if (resumen.tarifario_id && !tarifario) {
    throw new Error("No se encontró el tarifario " + "asociado al semestre.");
  }

  // Calcular nuevamente el resumen a partir
  // de los componentes detallados.

  const cantidadProtegidos = componentes.filter(
    (componente) => componente.protegido,
  ).length;

  const costoReal = calcularCostoRealCurso(componentes);

  return {
    ...resumen,

    tarifario_nombre: tarifario?.nombre ?? null,

    tarifario_protegido: Boolean(tarifario?.bloqueado_at),

    estado_economico: componentes.length > 0 ? "configurado" : "sin_configurar",

    cantidad_componentes: componentes.length,

    cantidad_componentes_protegidos: cantidadProtegidos,

    costo_real: costoReal,

    tarifario,

    componentes,

    tarifas_disponibles: tarifasDisponibles,
  };
}

// ======================================================
// CONSULTAR COSTOS E INDICADORES CONSOLIDADOS
// ======================================================

export async function obtenerResumenEconomicoCursos(
  filtros: FiltrosCostosCursos = {},
): Promise<{
  cursos: CostoCursoResumen[];

  indicadores: IndicadoresCostosCursos;

  resumen_por_tramo: ResumenCostosPorTramo[];

  cursos_sin_tramo: CostoCursoResumen[];

  cursos_sin_tarifario: CostoCursoResumen[];

  cursos_pendientes: CostoCursoResumen[];
}> {
  // Consultar los cursos una sola vez.

  const cursos = await listarCostosCursos(filtros);

  // Todos los indicadores se calculan
  // sobre el mismo conjunto de resultados.

  return {
    cursos,

    indicadores: calcularIndicadoresCostosCursos(cursos),

    resumen_por_tramo: calcularResumenCostosPorTramo(cursos),

    cursos_sin_tramo: listarCursosSinTramoEconomico(cursos),

    cursos_sin_tarifario: listarCursosSinTarifarioEconomico(cursos),

    cursos_pendientes: listarCursosPendientesConfiguracion(cursos),
  };
}

// ======================================================
// MENSAJES DE ERROR DE LAS FUNCIONES ECONOMICAS
// ======================================================

const MENSAJES_ERROR_RPC_COSTOS: Readonly<Record<string, string>> = {
  CURSO_SEMESTRE_INVALIDO: "El identificador del curso no es válido.",

  CURSO_SEMESTRE_NO_ENCONTRADO: "No se encontró el curso seleccionado.",

  CURSO_NO_ENCONTRADO: "No se encontró la información académica del curso.",

  SEMESTRE_INVALIDO: "El semestre seleccionado no es válido.",

  SEMESTRE_NO_ENCONTRADO: "No se encontró el semestre académico.",

  SEMESTRE_SIN_TARIFARIO: "El semestre todavía no tiene un tarifario asociado.",

  TARIFARIO_ESPERADO_INVALIDO: "El identificador del tarifario no es válido.",

  TARIFARIO_SEMESTRE_MODIFICADO:
    "El tarifario asociado al semestre ha cambiado. " +
    "Actualiza la página antes de continuar.",

  TARIFARIO_NO_ENCONTRADO: "No se encontró el tarifario correspondiente.",

  TARIFARIO_INCOMPLETO:
    "El tarifario del semestre está incompleto. " +
    "Completa sus tarifas antes de configurar los cursos.",

  CATALOGO_MATERIALES_VACIO: "No existen materiales académicos disponibles.",

  CREDITOS_INVALIDOS: "Los créditos registrados para el curso no son válidos.",

  TRAMO_CREDITOS_NO_DEFINIDO:
    "Los créditos del curso no corresponden a un tramo tarifario válido.",

  COMPONENTES_INVALIDOS:
    "La configuración de componentes económicos no es válida.",

  COMPONENTE_INVALIDO: "Se encontró un componente económico inválido.",

  DEBE_SELECCIONAR_COMPONENTES:
    "Debes seleccionar al menos un material académico.",

  RESPONSABILIDAD_INVALIDA:
    "El identificador de un material académico no es válido.",

  RESPONSABILIDAD_DUPLICADA:
    "No puedes seleccionar el mismo material más de una vez.",

  RESPONSABILIDAD_NO_ECONOMICA:
    "La responsabilidad seleccionada no pertenece al catálogo económico.",

  CANTIDAD_INVALIDA: "Una de las cantidades seleccionadas no es válida.",

  TARIFA_MATERIAL_NO_ENCONTRADA:
    "No existe una tarifa para uno de los materiales seleccionados.",

  TARIFA_NO_PERTENECE_AL_SEMESTRE:
    "La tarifa seleccionada no pertenece al semestre del curso.",

  TRAMO_TARIFARIO_INCORRECTO:
    "La tarifa no corresponde al tramo de créditos del curso.",

  MONTO_UNITARIO_INCORRECTO:
    "El monto unitario no coincide con la tarifa oficial.",

  COMPONENTE_RESPONSABILIDAD_DUPLICADO:
    "El curso ya contiene un componente para esta responsabilidad.",

  COMPONENTE_CON_TRABAJOS_REALIZADOS:
    "No puedes modificar ni retirar un material " +
    "que tiene trabajos realizados asociados.",

  IDENTIDAD_COMPONENTE_NO_MODIFICABLE:
    "No se puede modificar la identidad de un componente económico.",

  TARIFARIO_PROTEGIDO:
    "No se pueden modificar las tarifas históricas utilizadas.",

  DEBE_SELECCIONAR_CURSOS: "Debes seleccionar al menos un curso.",

  LIMITE_CURSOS_MASIVO_EXCEDIDO:
    "La cantidad de cursos seleccionados supera " +
    "el límite permitido por operación.",

  CURSOS_SELECCION_INVALIDA:
    "La estructura de los cursos seleccionados no es válida.",

  CURSOS_DUPLICADOS: "La selección contiene cursos duplicados.",

  CURSO_NO_PERTENECE_AL_SEMESTRE:
    "Uno de los cursos seleccionados no pertenece al semestre.",

  MATERIALES_INVALIDOS: "La configuración masiva de materiales no es válida.",

  MATERIAL_INVALIDO: "Se encontró un material académico inválido.",
};

// ======================================================
// PROCESAR ERRORES DE SUPABASE
// ======================================================

function crearErrorRPCCostos(
  error: unknown,

  mensajePredeterminado: string,
): Error {
  let mensaje = "";

  let codigo = "";

  if (typeof error === "string") {
    mensaje = error;
  } else if (error !== null && typeof error === "object") {
    const datos = error as Record<string, unknown>;

    if (typeof datos.message === "string") {
      mensaje = datos.message;
    }

    if (typeof datos.code === "string") {
      codigo = datos.code;
    }
  }

  // Traducir errores funcionales conocidos.

  const mensajeNormalizado = mensaje.trim();

  if (
    Object.prototype.hasOwnProperty.call(
      MENSAJES_ERROR_RPC_COSTOS,

      mensajeNormalizado,
    )
  ) {
    return new Error(MENSAJES_ERROR_RPC_COSTOS[mensajeNormalizado]);
  }

  // Conflictos de concurrencia.

  if (codigo === "40001" || codigo === "40P01" || codigo === "55P03") {
    return new Error(
      "Se detectó una operación simultánea. " +
        "Actualiza la información e inténtalo nuevamente.",
    );
  }

  // Restricciones de permisos.

  if (codigo === "42501") {
    return new Error(
      "El servicio no tiene los permisos necesarios " +
        "para realizar esta operación.",
    );
  }

  // Registrar errores desconocidos solamente
  // en la consola del servidor.

  console.error(
    "[SIMRA - Costos económicos]",

    {
      codigo,
      mensaje,
    },
  );

  // No mostrar detalles internos de PostgreSQL
  // directamente en la interfaz.

  return new Error(mensajePredeterminado);
}

// ======================================================
// GUARDAR CONFIGURACION ECONOMICA INDIVIDUAL
// ======================================================

/**
 * Guarda la configuracion economica completa
 * de un curso mediante la RPC de la migracion 025.
 *
 * Los precios son determinados exclusivamente
 * por Supabase.
 */
export async function guardarCostoCurso(
  datos: unknown,
): Promise<ResultadoGuardarCostoCurso> {
  // 1. Validar datos recibidos.

  const configuracion = validarGuardarCostoCursoInput(datos);

  // 2. Ejecutar la funcion transaccional.
  //
  // No realizar escrituras independientes
  // sobre componentes_curso.

  const { data, error } = await supabase.rpc(
    "guardar_costos_curso_transaccional",

    {
      p_curso_semestre_id: configuracion.curso_semestre_id,

      p_tarifario_esperado_id: configuracion.tarifario_esperado_id,

      p_componentes: configuracion.componentes,
    },
  );

  // 3. Procesar errores de la base de datos.

  if (error) {
    throw crearErrorRPCCostos(
      error,

      "No se pudo confirmar el guardado económico. " +
        "Actualiza la información antes de volver a intentarlo.",
    );
  }

  // 4. Validar la respuesta.
  //
  // Si la respuesta fuera inconsistente, la
  // transaccion podria haberse confirmado.
  // No debemos afirmar que se ha revertido.

  try {
    const resultado = validarResultadoGuardarCostoCurso(data);

    // 5. Confirmar correspondencia del curso.

    if (resultado.curso_semestre_id !== configuracion.curso_semestre_id) {
      throw new Error(
        "El curso devuelto no coincide " + "con el curso solicitado.",
      );
    }

    // 6. Confirmar correspondencia del tarifario.

    if (resultado.tarifario_id !== configuracion.tarifario_esperado_id) {
      throw new Error(
        "El tarifario devuelto no coincide " + "con el tarifario solicitado.",
      );
    }

    // 7. Confirmar cantidad de componentes.

    if (resultado.total_componentes !== configuracion.componentes.length) {
      throw new Error(
        "La cantidad final de componentes " +
          "no coincide con la configuración solicitada.",
      );
    }

    return resultado;
  } catch (errorResultado) {
    console.error(
      "[SIMRA - Respuesta RPC individual]",

      errorResultado,
    );

    throw new Error(
      "La operación recibió una respuesta inesperada. " +
        "Es posible que los cambios se hayan guardado. " +
        "Actualiza la información antes de volver a intentarlo.",
    );
  }
}

// ======================================================
// VALIDAR TARIFARIO PARA CONFIGURACION MASIVA
// ======================================================

export async function listarMaterialesConfiguracionMasiva(
  tarifarioId: string,
): Promise<MaterialConfiguracionMasiva[]> {
  const id = validarUUIDCostoCurso(
    tarifarioId,

    "Tarifario",
  );

  // Recuperar el tarifario, las tarifas
  // y el catalogo oficial de materiales.

  const [tarifario, tarifas, catalogo] = await Promise.all([
    obtenerTarifarioCostoCurso(id),

    listarTarifasDetalle(id),

    listarMaterialesAcademicos(),
  ]);

  if (!tarifario) {
    throw new Error("No se encontró el tarifario seleccionado.");
  }

  if (catalogo.length === 0) {
    throw new Error("No existen materiales académicos disponibles.");
  }

  const materiales: MaterialConfiguracionMasiva[] = [];

  // Construir un material con sus tarifas
  // correspondientes a los tres tramos.

  for (const responsabilidad of catalogo) {
    const tarifasMaterial: MaterialConfiguracionMasiva["tarifas"] = {};

    for (const tramo of TRAMOS_CREDITOS) {
      const coincidencias = tarifas.filter(
        (tarifa) =>
          tarifa.tarifario_id === id &&
          tarifa.responsabilidad_id === responsabilidad.id &&
          tarifa.tramo === tramo,
      );

      // Cada material debe contar con
      // exactamente una tarifa por tramo.

      if (coincidencias.length !== 1) {
        throw new Error(
          `El tarifario está incompleto o contiene ` +
            `tarifas duplicadas para el material ` +
            `${responsabilidad.secundaria}, ` +
            `tramo ${tramo}.`,
        );
      }

      const tarifa = coincidencias[0];

      tarifasMaterial[tramo] = {
        tarifa_id: tarifa.id,

        tarifario_id: tarifa.tarifario_id,

        responsabilidad_id: tarifa.responsabilidad_id,

        responsabilidad_nombre: responsabilidad.secundaria,

        tramo: tarifa.tramo,

        cantidad_referencia: validarCantidadComponente(
          tarifa.cantidad_referencia,
        ),

        monto_unitario: normalizarMontoUnitarioCosto(tarifa.monto_unitario),
      };
    }

    materiales.push({
      responsabilidad_id: responsabilidad.id,

      responsabilidad_nombre: responsabilidad.secundaria,

      seleccionado: false,

      modo_cantidad: "referencial",

      cantidad_personalizada: null,

      tarifas: tarifasMaterial,
    });
  }

  return materiales.sort((a, b) =>
    a.responsabilidad_nombre.localeCompare(
      b.responsabilidad_nombre,

      "es",

      {
        sensitivity: "base",
      },
    ),
  );
}

// ======================================================
// CONSULTAR TARIFARIO ASOCIADO AL SEMESTRE
// ======================================================

export async function obtenerTarifarioSemestreCosto(
  semestreId: string,
): Promise<TarifarioCostoCurso | null> {
  const id = validarUUIDCostoCurso(
    semestreId,

    "Semestre",
  );

  const { data, error } = await supabase

    .from("semestres")

    .select("id, codigo, tarifario_id")

    .eq("id", id)

    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!data) {
    throw new Error("No se encontró el semestre seleccionado.");
  }

  if (!data.tarifario_id) {
    return null;
  }

  const tarifario = await obtenerTarifarioCostoCurso(data.tarifario_id);

  if (!tarifario) {
    throw new Error("No se encontró el tarifario asociado al semestre.");
  }

  return tarifario;
}

// ======================================================
// PREVISUALIZAR CONFIGURACION MASIVA DE COSTOS
// ======================================================

/**
 * Consulta y calcula el costo estimado de una
 * configuracion masiva sin modificar Supabase.
 */
export async function previsualizarConfiguracionMasiva(
  datos: unknown,
): Promise<PrevisualizacionConfiguracionMasiva> {
  // 1. Validar la solicitud recibida.

  const configuracion = validarConfigurarCostosCursosMasivoInput(datos);

  // 2. Recuperar el tarifario oficial
  // asociado al semestre.

  const tarifario = await obtenerTarifarioSemestreCosto(
    configuracion.semestre_id,
  );

  if (!tarifario) {
    throw new Error("El semestre todavía no tiene un tarifario asociado.");
  }

  if (tarifario.id !== configuracion.tarifario_esperado_id) {
    throw new Error(
      "El tarifario asociado al semestre ha cambiado. " +
        "Actualiza la información antes de continuar.",
    );
  }

  // 3. Recuperar cursos del semestre
  // y materiales oficiales del tarifario.

  const [cursosSemestre, materialesDisponibles] = await Promise.all([
    listarCostosCursos({
      semestre_id: configuracion.semestre_id,
    }),

    listarMaterialesConfiguracionMasiva(tarifario.id),
  ]);

  // 4. Verificar consistencia de los cursos.

  calcularIndicadoresCostosCursos(cursosSemestre);

  const mapaCursos = new Map(
    cursosSemestre.map((curso) => [curso.curso_semestre_id, curso]),
  );

  const mapaMateriales = new Map(
    materialesDisponibles.map((material) => [
      material.responsabilidad_id,

      material,
    ]),
  );

  // 5. Validar materiales solicitados
  // incluso cuando todos los cursos
  // puedan resultar omitidos.

  for (const material of configuracion.materiales) {
    if (!mapaMateriales.has(material.responsabilidad_id)) {
      throw new Error(
        "La selección contiene materiales " +
          "que no pertenecen al catálogo económico.",
      );
    }
  }

  const cursosPrevisualizados: CursoPrevisualizacionMasiva[] = [];

  const cursosOmitidos: CursoOmitidoConfiguracionMasiva[] = [];

  // 6. Procesar los cursos solicitados.

  for (const cursoSemestreId of configuracion.cursos_semestre_ids) {
    const curso = mapaCursos.get(cursoSemestreId);

    if (!curso) {
      throw new Error(
        "Uno de los cursos seleccionados " +
          "no existe o no pertenece al semestre.",
      );
    }

    if (
      curso.semestre_id !== configuracion.semestre_id ||
      curso.tarifario_id !== tarifario.id
    ) {
      throw new Error(
        `El curso ${curso.curso_nombre} ` +
          "no corresponde al semestre o tarifario seleccionado.",
      );
    }

    // Omitir cursos ya configurados.

    if (curso.estado_economico === "configurado") {
      cursosOmitidos.push({
        curso_semestre_id: curso.curso_semestre_id,

        motivo: "CURSO_YA_CONFIGURADO",
      });

      continue;
    }

    // Calcular costo estimado individual.

    const resultado = calcularCostoEstimadoCursoMasivo(
      curso,

      configuracion.materiales,

      materialesDisponibles,
    );

    cursosPrevisualizados.push(resultado);
  }

  // 7. Calcular resumen por tramo.

  const resumenPorTramo = calcularPrevisualizacionCostosPorTramo(
    cursosPrevisualizados,
  );

  // 8. Calcular componentes estimados.

  const totalComponentes = cursosPrevisualizados.reduce(
    (total, curso) => total + curso.cantidad_componentes,

    0,
  );

  // 9. Calcular costo total exacto.

  const costoTotalEstimado = sumarCostosEconomicos(
    cursosPrevisualizados.map((curso) => curso.costo_estimado),
  );

  // 10. Verificar consistencia de resultados.

  if (
    cursosPrevisualizados.length + cursosOmitidos.length !==
    configuracion.cursos_semestre_ids.length
  ) {
    throw new Error(
      "No se pudo completar la previsualización " +
        "de todos los cursos seleccionados.",
    );
  }

  // 11. Devolver la previsualizacion consolidada.

  return {
    semestre_id: configuracion.semestre_id,

    tarifario_id: tarifario.id,

    cursos_solicitados: configuracion.cursos_semestre_ids.length,

    cursos_por_configurar: cursosPrevisualizados.length,

    cursos_por_omitir: cursosOmitidos.length,

    total_componentes_estimados: totalComponentes,

    costo_total_estimado: costoTotalEstimado,

    cursos: cursosPrevisualizados,

    resumen_por_tramo: resumenPorTramo,

    omitidos: cursosOmitidos,
  };
}

// ======================================================
// GUARDAR CONFIGURACION MASIVA DE COSTOS
// ======================================================

/**
 * Configura economicamente varios cursos
 * pertenecientes al mismo semestre.
 *
 * Reutiliza la RPC de la migracion 026.
 *
 * Los cursos previamente configurados se omiten.
 * Los precios son determinados por Supabase.
 */
export async function configurarCostosCursosMasivo(
  datos: unknown,
): Promise<ResultadoConfigurarCostosCursosMasivo> {
  // ==================================================
  // 1. VALIDAR SOLICITUD
  // ==================================================

  const configuracion = validarConfigurarCostosCursosMasivoInput(datos);

  // ==================================================
  // 2. EJECUTAR RPC MASIVA
  // ==================================================

  const { data, error } = await supabase.rpc(
    "configurar_costos_cursos_masivo",

    {
      p_semestre_id: configuracion.semestre_id,

      p_tarifario_esperado_id: configuracion.tarifario_esperado_id,

      p_cursos_semestre_ids: configuracion.cursos_semestre_ids,

      p_materiales: configuracion.materiales,
    },
  );

  // ==================================================
  // 3. PROCESAR ERRORES DE SUPABASE
  // ==================================================

  if (error) {
    throw crearErrorRPCCostos(
      error,

      "No se pudo confirmar la configuración masiva. " +
        "Actualiza la información antes de volver a intentarlo.",
    );
  }

  // ==================================================
  // 4. VALIDAR RESPUESTA
  // ==================================================

  try {
    const resultado = validarResultadoConfigurarCostosCursosMasivo(data);

    // Verificar semestre.

    if (resultado.semestre_id !== configuracion.semestre_id) {
      throw new Error(
        "El semestre devuelto no coincide " + "con el semestre solicitado.",
      );
    }

    // Verificar tarifario.

    if (resultado.tarifario_id !== configuracion.tarifario_esperado_id) {
      throw new Error(
        "El tarifario devuelto no coincide " + "con el tarifario solicitado.",
      );
    }

    // Verificar cantidad de cursos.

    if (
      resultado.cursos_solicitados !== configuracion.cursos_semestre_ids.length
    ) {
      throw new Error(
        "La cantidad de cursos procesados " +
          "no coincide con la selección original.",
      );
    }

    // ==================================================
    // 5. VERIFICAR IDENTIDAD DE LOS CURSOS
    // ==================================================

    const cursosSolicitados = new Set(configuracion.cursos_semestre_ids);

    for (const detalle of resultado.detalles) {
      if (!cursosSolicitados.has(detalle.curso_semestre_id)) {
        throw new Error(
          "La operación configuró un curso " +
            "que no pertenece a la selección.",
        );
      }

      // Cada curso configurado debe contener
      // todos los materiales solicitados.

      if (detalle.total_componentes !== configuracion.materiales.length) {
        throw new Error(
          "La cantidad de componentes de un curso " +
            "no coincide con los materiales solicitados.",
        );
      }
    }

    for (const curso of resultado.omitidos) {
      if (!cursosSolicitados.has(curso.curso_semestre_id)) {
        throw new Error(
          "La operación devolvió un curso omitido " +
            "que no pertenece a la selección.",
        );
      }
    }

    // ==================================================
    // 6. VERIFICAR COMPONENTES CONSOLIDADOS
    // ==================================================

    const componentesEsperados =
      resultado.cursos_configurados * configuracion.materiales.length;

    if (
      !Number.isSafeInteger(componentesEsperados) ||
      resultado.total_componentes !== componentesEsperados
    ) {
      throw new Error(
        "El total de componentes registrados " +
          "no coincide con la configuración solicitada.",
      );
    }

    // ==================================================
    // 7. DEVOLVER RESULTADO DEFINITIVO
    // ==================================================

    return resultado;
  } catch (errorResultado) {
    // Una respuesta inesperada no garantiza
    // que la transaccion haya sido revertida.

    console.error(
      "[SIMRA - Respuesta RPC masiva]",

      errorResultado,
    );

    throw new Error(
      "La configuración masiva recibió una " +
        "respuesta inesperada. " +
        "Es posible que los cambios se hayan guardado. " +
        "Actualiza la información antes de volver a intentarlo.",
    );
  }
}

// ======================================================
// CONSULTA ECONOMICA DE SOLO LECTURA
// ======================================================

interface FilaAsignacionEconomica {
  id: string;
  curso_semestre_id: string;
  responsabilidad_id: string;
  docente_id: string;
  estado_informacion: string;
  cantidad_personalizada: number | null;
}

interface FilaDocenteEconomico {
  id: string;
  nombres: string;
  apellidos: string;
}

interface FilaResponsabilidadEconomica {
  id: string;
  principal: string;
  secundaria: string;
}

interface FilaTarifaEconomica {
  id: string;
  tarifario_id: string;
  responsabilidad_id: string;
  tramo: TramoCredito;
  cantidad_referencia: number;
  monto_unitario: number;
}

export async function listarCostosDesdeAsignaciones(
  cursoSemestreId?: string,
): Promise<CursoCostoConsulta[]> {
  const [
    semestres,
    facultades,
    escuelas,
    cursos,
    periodos,
    tarifarios,
    docentes,
    responsabilidades,
    tarifas,
  ] = await Promise.all([
    listarSemestresCosto(),
    listarFacultadesCosto(),
    listarEscuelasCosto(),
    listarCursosAcademicosCosto(),
    listarCursosSemestreCosto(),
    listarTarifariosCosto(),

    consultarPaginasCostos<FilaDocenteEconomico>((desde, hasta) =>
      supabase
        .from("docentes")
        .select("id,nombres,apellidos")
        .order("id")
        .range(desde, hasta),
    ),

    consultarPaginasCostos<FilaResponsabilidadEconomica>((desde, hasta) =>
      supabase
        .from("responsabilidades")
        .select("id,principal,secundaria")
        .order("id")
        .range(desde, hasta),
    ),

    consultarPaginasCostos<FilaTarifaEconomica>((desde, hasta) =>
      supabase
        .from("tarifas")
        .select(
          `
            id,
            tarifario_id,
            responsabilidad_id,
            tramo,
            cantidad_referencia,
            monto_unitario
          `,
        )
        .order("id")
        .range(desde, hasta),
    ),
  ]);

  const idSeleccionado = cursoSemestreId
    ? validarUUIDCostoCurso(cursoSemestreId, "Curso")
    : null;

  const periodosSeleccionados = periodos.filter(
    (periodo) => !idSeleccionado || periodo.id === idSeleccionado,
  );

  const ids = periodosSeleccionados.map((periodo) => periodo.id);

  const asignaciones: FilaAsignacionEconomica[] = [];

  const [componentes] = await Promise.all([
    listarComponentesCostosCursos(ids),

    (async () => {
      for (const lote of dividirIdsCostos(ids)) {
        const registros = await consultarPaginasCostos<FilaAsignacionEconomica>(
          (desde, hasta) =>
            supabase
              .from("asignaciones")
              .select(
                `
                  id,
                  curso_semestre_id,
                  responsabilidad_id,
                  docente_id,
                  estado_informacion,
                  cantidad_personalizada
                `,
              )
              .in("curso_semestre_id", lote)
              .order("id")
              .range(desde, hasta),
        );

        asignaciones.push(...registros);
      }
    })(),
  ]);

  const trabajosPorComponente = await contarTrabajosPorComponente(
    componentes.map((componente) => componente.id),
  );

  const mapaSemestres = new Map(semestres.map((item) => [item.id, item]));

  const mapaFacultades = new Map(facultades.map((item) => [item.id, item]));

  const mapaEscuelas = new Map(escuelas.map((item) => [item.id, item]));

  const mapaCursos = new Map(cursos.map((item) => [item.id, item]));

  const mapaTarifarios = new Map(tarifarios.map((item) => [item.id, item]));

  const mapaDocentes = new Map(docentes.map((item) => [item.id, item]));

  const mapaResponsabilidades = new Map(
    responsabilidades.map((item) => [item.id, item]),
  );

  const mapaTarifas = new Map(tarifas.map((item) => [item.id, item]));

  const mapaTarifasOficiales = new Map(
    tarifas.map((tarifa) => [
      [tarifa.tarifario_id, tarifa.responsabilidad_id, tarifa.tramo].join("|"),
      tarifa,
    ]),
  );

  const asignacionesPorCurso = new Map<string, FilaAsignacionEconomica[]>();

  for (const asignacion of asignaciones) {
    const responsabilidad = mapaResponsabilidades.get(
      asignacion.responsabilidad_id,
    );

    if (responsabilidad?.principal !== PRINCIPAL_MATERIALES_COSTOS) {
      continue;
    }

    const grupo = asignacionesPorCurso.get(asignacion.curso_semestre_id) ?? [];

    grupo.push(asignacion);

    asignacionesPorCurso.set(asignacion.curso_semestre_id, grupo);
  }

  const componentesPorCurso = new Map<string, ComponenteCurso[]>();

  for (const componente of componentes) {
    const grupo = componentesPorCurso.get(componente.curso_semestre_id) ?? [];

    grupo.push(componente);

    componentesPorCurso.set(componente.curso_semestre_id, grupo);
  }

  const resultado: CursoCostoConsulta[] = [];

  for (const periodo of periodosSeleccionados) {
    const curso = mapaCursos.get(periodo.curso_id);

    const semestre = mapaSemestres.get(periodo.semestre_id);

    const escuela = curso ? mapaEscuelas.get(curso.escuela_id) : undefined;

    const facultad = escuela
      ? mapaFacultades.get(escuela.facultad_id)
      : undefined;

    if (!curso || !semestre || !escuela || !facultad) {
      throw new Error("Información académica incompleta.");
    }

    const tarifario = semestre.tarifario_id
      ? mapaTarifarios.get(semestre.tarifario_id)
      : undefined;

    let tramo: TramoCredito | null = null;

    try {
      tramo = obtenerTramoCreditoCostoCurso(Number(curso.creditos));
    } catch {
      tramo = null;
    }

    const asignacionesCurso = asignacionesPorCurso.get(periodo.id) ?? [];

    const componentesCurso = componentesPorCurso.get(periodo.id) ?? [];

    const componentesUtilizados = new Set<string>();

    const materiales: MaterialCostoAsignado[] = [];

    let inconsistente = false;

    for (const asignacion of asignacionesCurso) {
      const responsabilidad = mapaResponsabilidades.get(
        asignacion.responsabilidad_id,
      );

      const docente = mapaDocentes.get(asignacion.docente_id);

      if (!docente || !responsabilidad) {
        inconsistente = true;
      }

      const tarifa =
        semestre.tarifario_id && tramo
          ? mapaTarifasOficiales.get(
              [
                semestre.tarifario_id,
                asignacion.responsabilidad_id,
                tramo,
              ].join("|"),
            )
          : undefined;

      const coincidencias = componentesCurso.filter(
        (componente) =>
          mapaTarifas.get(componente.tarifa_id)?.responsabilidad_id ===
          asignacion.responsabilidad_id,
      );

      const componente =
        coincidencias.length === 1 ? coincidencias[0] : undefined;

      const referencia = tarifa?.cantidad_referencia ?? null;

      const cantidadEsperada = asignacion.cantidad_personalizada ?? referencia;

      let componenteValido = false;

      if (semestre.tarifario_id) {
        componenteValido = Boolean(
          tarifa &&
          componente &&
          componente.tarifa_id === tarifa.id &&
          Number(componente.cantidad) === cantidadEsperada &&
          normalizarMontoUnitarioCosto(componente.monto_unitario) ===
            normalizarMontoUnitarioCosto(tarifa.monto_unitario),
        );

        if (!componenteValido) {
          inconsistente = true;
        }
      }

      if (componente && componenteValido) {
        componentesUtilizados.add(componente.id);
      }

      const montoUnitario =
        componente && componenteValido
          ? normalizarMontoUnitarioCosto(componente.monto_unitario)
          : null;

      const cantidadEfectiva =
        componente && componenteValido ? Number(componente.cantidad) : null;

      materiales.push({
        asignacion_id: asignacion.id,

        responsabilidad_id: asignacion.responsabilidad_id,

        responsabilidad_nombre:
          responsabilidad?.secundaria ?? "Material no identificado",

        docente_id: asignacion.docente_id,

        docente_nombre: docente
          ? `${docente.apellidos}, ${docente.nombres}`
          : "Docente no identificado",

        estado_informacion: asignacion.estado_informacion,

        cantidad_referencia: referencia,

        cantidad_personalizada: asignacion.cantidad_personalizada,

        cantidad_efectiva: cantidadEfectiva,

        monto_unitario: montoUnitario,

        subtotal:
          montoUnitario !== null && cantidadEfectiva !== null
            ? calcularSubtotalComponenteCosto(montoUnitario, cantidadEfectiva)
            : null,

        protegido: Boolean(
          componente && (trabajosPorComponente.get(componente.id) ?? 0) > 0,
        ),
      });
    }

    if (componentesUtilizados.size !== componentesCurso.length) {
      inconsistente = true;
    }

    let estado: EstadoValorizacionCurso;

    if (inconsistente) {
      estado = "inconsistente";
    } else if (materiales.length === 0) {
      estado = "sin_asignaciones";
    } else if (!semestre.tarifario_id) {
      estado = "pendiente_tarifario";
    } else {
      estado = "valorizado";
    }

    const costoReal =
      estado === "valorizado"
        ? sumarCostosEconomicos(
            materiales.map((material) => material.subtotal!),
          )
        : estado === "sin_asignaciones"
          ? "0.00"
          : null;

    resultado.push({
      curso_semestre_id: periodo.id,
      curso_id: curso.id,
      curso_nombre: curso.nombre,

      creditos: Number(curso.creditos),
      ciclo: curso.ciclo,

      semestre_id: semestre.id,
      semestre_codigo: semestre.codigo,

      facultad_id: facultad.id,
      facultad_nombre: facultad.nombre,

      escuela_id: escuela.id,
      escuela_nombre: escuela.nombre,

      tarifario_id: semestre.tarifario_id,
      tarifario_nombre: tarifario?.nombre ?? null,

      tramo,

      estado_valorizacion: estado,

      cantidad_docentes: new Set(
        materiales.map((material) => material.docente_id),
      ).size,

      cantidad_materiales: materiales.length,

      costo_real: costoReal,

      materiales: materiales.sort((a, b) =>
        a.responsabilidad_nombre.localeCompare(b.responsabilidad_nombre, "es"),
      ),
    });
  }

  return resultado.sort(
    (a, b) =>
      b.semestre_codigo.localeCompare(a.semestre_codigo) ||
      a.facultad_nombre.localeCompare(b.facultad_nombre, "es") ||
      a.escuela_nombre.localeCompare(b.escuela_nombre, "es") ||
      a.ciclo - b.ciclo ||
      a.curso_nombre.localeCompare(b.curso_nombre, "es"),
  );
}
