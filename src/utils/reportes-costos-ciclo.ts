import type {
  FuentesReporteCostosCiclo,
  CostoCursoReporte,
  CursoReporteCostos,
  ImporteNoDistribuidoReporte,
  ConceptoDisenoReporteCostos,
  FiltrosReporteCostosCiclo,
  CatalogosReporteCostosCiclo,
  IndicadoresReporteCostos,
  FilaReporteCostosCiclo,
  TotalesReporteCostosCiclo,
  SemestreReporteCostos,
  ResumenSemestralReporteCostos,
  AdvertenciaReporteCostos,
  ReporteCostosCiclo,
  AsesoriaReporteCostos,
} from "../types/reporte-costos-ciclo.ts";

import { solesACentimos, centimosASolesTexto } from "./moneda.ts";

import { calcularSubtotalComponenteCosto } from "./costos-curso.ts";

import {
  validarImporteDistribucion,
  distribuirImporteEntreCursos,
  obtenerMapaDistribucion,
} from "./distribucion-economica.ts";

// =============================================
// SIMRA
// REPORTE DE COSTOS POR CICLO
// CONSOLIDACION ECONOMICA POR CURSO
// =============================================

// =============================================
// ESTRUCTURAS INTERNAS
// =============================================

interface AcumuladoCurso {
  curso: CursoReporteCostos;

  cantidad_componentes: number;

  costo_materiales: bigint;

  cantidad_trabajos: number;

  cantidad_remuneraciones: number;

  remuneracion_base: bigint;

  descuentos_docentes: bigint;

  pago_docentes: bigint;

  desembolsado_docentes: bigint;

  equipo_extras: bigint | null;

  disenadores_externos: bigint | null;
}

export interface ResultadoConsolidacionCursos {
  cursos: CostoCursoReporte[];

  importes_no_distribuidos: ImporteNoDistribuidoReporte[];
}

// =============================================
// VALIDAR IDENTIFICADORES UNICOS
// =============================================

function crearMapaUnico<T extends { id: string }>(
  registros: readonly T[],
  codigoError: string,
): Map<string, T> {
  const mapa = new Map<string, T>();

  for (const registro of registros) {
    if (
      typeof registro.id !== "string" ||
      registro.id.trim().length === 0 ||
      mapa.has(registro.id)
    ) {
      throw new Error(codigoError);
    }

    mapa.set(registro.id, registro);
  }

  return mapa;
}

// =============================================
// VALIDAR IMPORTE ECONOMICO
// =============================================

function validarImporte(valor: unknown): bigint {
  return validarImporteDistribucion(valor);
}

// =============================================
// CALCULAR COSTO DE UN COMPONENTE
// =============================================

export function calcularCostoComponenteReporte(
  cantidad: string,
  montoUnitario: string,
): bigint {
  // Mantener las mismas reglas del modulo
  // Costos por curso.

  if (typeof cantidad !== "string" || !/^\d+(?:\.0+)?$/.test(cantidad)) {
    throw new Error("CANTIDAD_COMPONENTE_REPORTE_INVALIDA");
  }

  const cantidadNumerica = Number(cantidad);

  if (!Number.isSafeInteger(cantidadNumerica) || cantidadNumerica <= 0) {
    throw new Error("CANTIDAD_COMPONENTE_REPORTE_INVALIDA");
  }

  // Validar el importe antes de calcular.

  validarImporte(montoUnitario);

  // Reutilizar el calculo economico original.

  const subtotal = calcularSubtotalComponenteCosto(
    montoUnitario,
    cantidadNumerica,
  );

  return solesACentimos(subtotal);
}

// =============================================
// INICIALIZAR ACUMULADO POR CURSO
// =============================================

function crearAcumuladoCurso(curso: CursoReporteCostos): AcumuladoCurso {
  return {
    curso,

    cantidad_componentes: 0,

    costo_materiales: 0n,

    cantidad_trabajos: 0,

    cantidad_remuneraciones: 0,

    remuneracion_base: 0n,

    descuentos_docentes: 0n,

    pago_docentes: 0n,

    desembolsado_docentes: 0n,

    equipo_extras: null,

    disenadores_externos: null,
  };
}

// =============================================
// VALIDAR RELACIONES ACADEMICAS
// =============================================

function inicializarCursos(
  fuentes: FuentesReporteCostosCiclo,
): Map<string, AcumuladoCurso> {
  const semestres = crearMapaUnico(
    fuentes.semestres,
    "SEMESTRE_REPORTE_DUPLICADO",
  );

  const facultades = crearMapaUnico(
    fuentes.facultades,
    "FACULTAD_REPORTE_DUPLICADA",
  );

  const escuelas = crearMapaUnico(
    fuentes.escuelas,
    "ESCUELA_REPORTE_DUPLICADA",
  );

  const acumulados = new Map<string, AcumuladoCurso>();

  const cursosSemestre = new Set<string>();

  for (const escuela of escuelas.values()) {
    if (!facultades.has(escuela.facultad_id)) {
      throw new Error("ESCUELA_FACULTAD_INCONSISTENTE");
    }
  }

  for (const curso of fuentes.cursos) {
    if (acumulados.has(curso.curso_semestre_id)) {
      throw new Error("CURSO_SEMESTRE_REPORTE_DUPLICADO");
    }

    const clave = `${curso.semestre_id}:${curso.curso_id}`;

    if (cursosSemestre.has(clave)) {
      throw new Error("CURSO_SEMESTRE_REPORTE_DUPLICADO");
    }

    cursosSemestre.add(clave);

    if (!semestres.has(curso.semestre_id)) {
      throw new Error("CURSO_SEMESTRE_INCONSISTENTE");
    }

    const escuela = escuelas.get(curso.escuela_id);

    if (!escuela) {
      throw new Error("CURSO_ESCUELA_INCONSISTENTE");
    }

    if (
      escuela.facultad_id !== curso.facultad_id ||
      !facultades.has(curso.facultad_id)
    ) {
      throw new Error("CURSO_FACULTAD_INCONSISTENTE");
    }

    if (!Number.isSafeInteger(curso.ciclo) || curso.ciclo < 0) {
      throw new Error("CICLO_REPORTE_INVALIDO");
    }

    acumulados.set(
      curso.curso_semestre_id,

      crearAcumuladoCurso(curso),
    );
  }

  return acumulados;
}

// =============================================
// CONSOLIDAR COMPONENTES ECONOMICOS
// =============================================

function consolidarComponentes(
  fuentes: FuentesReporteCostosCiclo,

  acumulados: Map<string, AcumuladoCurso>,
): void {
  const componentes = crearMapaUnico(
    fuentes.componentes,
    "COMPONENTE_REPORTE_DUPLICADO",
  );

  for (const componente of componentes.values()) {
    const acumulado = acumulados.get(componente.curso_semestre_id);

    if (!acumulado) {
      throw new Error("COMPONENTE_CURSO_INCONSISTENTE");
    }

    const costo = calcularCostoComponenteReporte(
      componente.cantidad,

      componente.monto_unitario,
    );

    acumulado.cantidad_componentes += 1;

    acumulado.costo_materiales += costo;
  }
}

// =============================================
// CONSOLIDAR TRABAJOS REALIZADOS
// =============================================

function consolidarTrabajos(
  fuentes: FuentesReporteCostosCiclo,

  acumulados: Map<string, AcumuladoCurso>,
): Map<string, string> {
  const asignaciones = crearMapaUnico(
    fuentes.asignaciones,
    "ASIGNACION_REPORTE_DUPLICADA",
  );

  const componentes = crearMapaUnico(
    fuentes.componentes,
    "COMPONENTE_REPORTE_DUPLICADO",
  );

  const trabajos = crearMapaUnico(
    fuentes.trabajos,
    "TRABAJO_REPORTE_DUPLICADO",
  );

  const cursoPorTrabajo = new Map<string, string>();

  // Verificar asignaciones.

  for (const asignacion of asignaciones.values()) {
    if (!acumulados.has(asignacion.curso_semestre_id)) {
      throw new Error("ASIGNACION_CURSO_INCONSISTENTE");
    }
  }

  // Relacionar trabajos con cursos.

  for (const trabajo of trabajos.values()) {
    const asignacion = asignaciones.get(trabajo.asignacion_id);

    const componente = componentes.get(trabajo.componente_id);

    if (!asignacion) {
      throw new Error("TRABAJO_ASIGNACION_INCONSISTENTE");
    }

    if (!componente) {
      throw new Error("TRABAJO_COMPONENTE_INCONSISTENTE");
    }

    if (asignacion.curso_semestre_id !== componente.curso_semestre_id) {
      throw new Error("TRABAJO_CURSO_COMPONENTE_INCOMPATIBLE");
    }

    const cursoSemestreId = asignacion.curso_semestre_id;

    const acumulado = acumulados.get(cursoSemestreId);

    if (!acumulado) {
      throw new Error("TRABAJO_CURSO_INCONSISTENTE");
    }

    acumulado.cantidad_trabajos += 1;

    cursoPorTrabajo.set(
      trabajo.id,

      cursoSemestreId,
    );
  }

  return cursoPorTrabajo;
}

// =============================================
// CONSOLIDAR REMUNERACIONES DOCENTES
// =============================================

function consolidarRemuneraciones(
  fuentes: FuentesReporteCostosCiclo,

  acumulados: Map<string, AcumuladoCurso>,

  cursoPorTrabajo: Map<string, string>,
): void {
  const remuneraciones = crearMapaUnico(
    fuentes.remuneraciones,
    "REMUNERACION_REPORTE_DUPLICADA",
  );

  const trabajosRemunerados = new Set<string>();

  for (const remuneracion of remuneraciones.values()) {
    if (trabajosRemunerados.has(remuneracion.trabajo_id)) {
      throw new Error("TRABAJO_CON_REMUNERACION_DUPLICADA");
    }

    trabajosRemunerados.add(remuneracion.trabajo_id);

    const cursoSemestreId = cursoPorTrabajo.get(remuneracion.trabajo_id);

    if (!cursoSemestreId) {
      throw new Error("REMUNERACION_TRABAJO_INCONSISTENTE");
    }

    const acumulado = acumulados.get(cursoSemestreId);

    if (!acumulado) {
      throw new Error("REMUNERACION_CURSO_INCONSISTENTE");
    }

    const montoBase = validarImporte(remuneracion.monto_base);

    const montoFinal = validarImporte(remuneracion.monto);

    const desembolsado = validarImporte(remuneracion.monto_desembolsado);

    if (montoFinal > montoBase) {
      throw new Error("REMUNERACION_MONTO_BASE_INCONSISTENTE");
    }

    // Obtener el descuento economico efectivo.

    const descuento = montoBase - montoFinal;

    // Verificar el descuento registrado
    // cuando exista un valor explicito.

    if (
      remuneracion.monto_descuento !== null &&
      validarImporte(remuneracion.monto_descuento) !== descuento
    ) {
      throw new Error("REMUNERACION_DESCUENTO_INCONSISTENTE");
    }

    if (desembolsado > montoFinal) {
      throw new Error("REMUNERACION_CON_EXCESO_DE_PAGO");
    }

    acumulado.cantidad_remuneraciones += 1;

    acumulado.remuneracion_base += montoBase;

    acumulado.descuentos_docentes += descuento;

    acumulado.pago_docentes += montoFinal;

    acumulado.desembolsado_docentes += desembolsado;
  }
}

// =============================================
// DISTRIBUIR MONTOS DE EQUIPOS DE DISENO
// =============================================

function distribuirMontosDiseno(
  fuentes: FuentesReporteCostosCiclo,

  acumulados: Map<string, AcumuladoCurso>,
): ImporteNoDistribuidoReporte[] {
  const noDistribuidos: ImporteNoDistribuidoReporte[] = [];

  const registros = crearMapaUnico(
    fuentes.montos_diseno,
    "MONTO_DISENO_REPORTE_DUPLICADO",
  );

  const semestres = new Set(fuentes.semestres.map((semestre) => semestre.id));

  const conceptosRegistrados = new Set<string>();

  const cursosPorSemestre = new Map<string, string[]>();

  // Agrupar el universo completo de cursos.

  for (const acumulado of acumulados.values()) {
    const semestreId = acumulado.curso.semestre_id;

    const cursos = cursosPorSemestre.get(semestreId) ?? [];

    cursos.push(acumulado.curso.curso_semestre_id);

    cursosPorSemestre.set(semestreId, cursos);
  }

  // Distribuir cada concepto independientemente.

  for (const registro of registros.values()) {
    if (!semestres.has(registro.semestre_id)) {
      throw new Error("MONTO_DISENO_SEMESTRE_INCONSISTENTE");
    }

    const concepto: ConceptoDisenoReporteCostos = registro.concepto;

    if (concepto !== "equipo_extras" && concepto !== "disenadores_externos") {
      throw new Error("CONCEPTO_DISENO_REPORTE_INVALIDO");
    }

    const clave = `${registro.semestre_id}:${concepto}`;

    if (conceptosRegistrados.has(clave)) {
      throw new Error("CONCEPTO_DISENO_SEMESTRE_DUPLICADO");
    }

    conceptosRegistrados.add(clave);

    const cursos = cursosPorSemestre.get(registro.semestre_id) ?? [];

    const distribucion = distribuirImporteEntreCursos(
      registro.monto_asignado,

      cursos,
    );

    if (!distribucion.distribucion_completa) {
      noDistribuidos.push({
        semestre_id: registro.semestre_id,

        escuela_id: null,

        concepto,

        monto: distribucion.monto_no_distribuido,

        motivo: "semestre_sin_cursos",
      });
    }

    const mapa = obtenerMapaDistribucion(distribucion);

    for (const [cursoId, monto] of mapa) {
      const acumulado = acumulados.get(cursoId);

      if (!acumulado) {
        throw new Error("DISTRIBUCION_CURSO_INCONSISTENTE");
      }

      const centimos = validarImporte(monto);

      if (concepto === "equipo_extras") {
        acumulado.equipo_extras = centimos;
      } else {
        acumulado.disenadores_externos = centimos;
      }
    }
  }

  return noDistribuidos;
}

// =============================================
// FORMATEAR IMPORTE OPCIONAL
// =============================================

function importeOpcional(valor: bigint | null): string | null {
  return valor === null ? null : centimosASolesTexto(valor);
}

// =============================================
// CONSTRUIR RESULTADO ECONOMICO POR CURSO
// =============================================

function construirCostoCurso(acumulado: AcumuladoCurso): CostoCursoReporte {
  const valorizado = acumulado.cantidad_componentes > 0;

  const costoMateriales = valorizado ? acumulado.costo_materiales : null;

  const pendienteDocentes =
    acumulado.pago_docentes - acumulado.desembolsado_docentes;

  const saldoAFavor =
    costoMateriales === null ? null : costoMateriales - acumulado.pago_docentes;

  const totalDiseno =
    acumulado.equipo_extras !== null && acumulado.disenadores_externos !== null
      ? acumulado.equipo_extras + acumulado.disenadores_externos
      : null;

  return {
    ...acumulado.curso,

    cantidad_componentes: acumulado.cantidad_componentes,

    estado_valorizacion: valorizado ? "valorizado" : "sin_valorizar",

    costo_materiales: importeOpcional(costoMateriales),

    cantidad_trabajos: acumulado.cantidad_trabajos,

    cantidad_remuneraciones: acumulado.cantidad_remuneraciones,

    remuneracion_base: centimosASolesTexto(acumulado.remuneracion_base),

    descuentos_docentes: centimosASolesTexto(acumulado.descuentos_docentes),

    pago_docentes: centimosASolesTexto(acumulado.pago_docentes),

    desembolsado_docentes: centimosASolesTexto(acumulado.desembolsado_docentes),

    pendiente_docentes: centimosASolesTexto(pendienteDocentes),

    saldo_a_favor: importeOpcional(saldoAFavor),

    equipo_extras: importeOpcional(acumulado.equipo_extras),

    disenadores_externos: importeOpcional(acumulado.disenadores_externos),

    total_diseno: importeOpcional(totalDiseno),
  };
}

// =============================================
// FUNCION PRINCIPAL
// CONSOLIDACION ECONOMICA POR CURSO
// =============================================

export function consolidarCostosPorCurso(
  fuentes: FuentesReporteCostosCiclo,
): ResultadoConsolidacionCursos {
  // 1. Inicializar todos los cursos.

  const acumulados = inicializarCursos(fuentes);

  // 2. Consolidar componentes economicos.

  consolidarComponentes(
    fuentes,

    acumulados,
  );

  // 3. Relacionar trabajos con cursos.

  const cursoPorTrabajo = consolidarTrabajos(
    fuentes,

    acumulados,
  );

  // 4. Consolidar remuneraciones.

  consolidarRemuneraciones(
    fuentes,

    acumulados,

    cursoPorTrabajo,
  );

  // 5. Distribuir montos de diseno.

  const noDistribuidos = distribuirMontosDiseno(
    fuentes,

    acumulados,
  );

  // 6. Construir resultados.

  const cursos = Array.from(
    acumulados.values(),

    construirCostoCurso,
  );

  // 7. Ordenar resultados.

  cursos.sort((a, b) => {
    const semestre = a.semestre_id.localeCompare(b.semestre_id);

    if (semestre !== 0) {
      return semestre;
    }

    if (a.ciclo !== b.ciclo) {
      return a.ciclo - b.ciclo;
    }

    const nombre = a.nombre.localeCompare(b.nombre, "es");

    if (nombre !== 0) {
      return nombre;
    }

    return a.curso_semestre_id.localeCompare(b.curso_semestre_id);
  });

  return {
    cursos,

    importes_no_distribuidos: noDistribuidos,
  };
}

// =============================================
// FILTROS Y AGRUPACION ECONOMICA
// =============================================

// =============================================
// FILTROS PREDETERMINADOS
// =============================================

export const FILTROS_REPORTE_COSTOS_INICIALES: Readonly<FiltrosReporteCostosCiclo> =
  {
    anio: null,

    semestre_id: null,

    facultad_id: null,

    escuela_id: null,

    ciclo: null,
  };

// =============================================
// OBTENER ANIO ACADEMICO DEL SEMESTRE
// =============================================

export function obtenerAnioSemestreReporte(
  semestre: SemestreReporteCostos,
): number {
  const coincidencia = /^(\d{4})-\d+$/.exec(semestre.codigo);

  if (!coincidencia) {
    throw new Error("CODIGO_SEMESTRE_REPORTE_INVALIDO");
  }

  const anio = Number(coincidencia[1]);

  if (!Number.isSafeInteger(anio) || anio < 1) {
    throw new Error("ANIO_SEMESTRE_REPORTE_INVALIDO");
  }

  return anio;
}

// =============================================
// CONSTRUIR CATALOGOS DEL REPORTE
// =============================================

export function construirCatalogosReporteCostos(
  fuentes: FuentesReporteCostosCiclo,
): CatalogosReporteCostosCiclo {
  const anios = Array.from(
    new Set(fuentes.semestres.map(obtenerAnioSemestreReporte)),
  ).sort((a, b) => b - a);

  const semestres = [...fuentes.semestres].sort((a, b) => {
    const diferencia =
      obtenerAnioSemestreReporte(b) - obtenerAnioSemestreReporte(a);

    if (diferencia !== 0) {
      return diferencia;
    }

    return b.codigo.localeCompare(a.codigo, "es", { numeric: true });
  });

  const facultades = [...fuentes.facultades].sort((a, b) =>
    a.nombre.localeCompare(b.nombre, "es"),
  );

  const escuelas = [...fuentes.escuelas].sort((a, b) =>
    a.nombre.localeCompare(b.nombre, "es"),
  );

  const ciclos = Array.from(
    new Set(fuentes.cursos.map((curso) => curso.ciclo)),
  ).sort((a, b) => a - b);

  return {
    anios,

    semestres,

    facultades,

    escuelas,

    ciclos,
  };
}

// =============================================
// VALIDAR IDENTIFICADOR OPCIONAL
// =============================================

function validarFiltroId(valor: unknown): string | null {
  if (valor === null) {
    return null;
  }

  if (
    typeof valor !== "string" ||
    valor.trim().length === 0 ||
    valor !== valor.trim()
  ) {
    throw new Error("FILTRO_REPORTE_INVALIDO");
  }

  return valor;
}

// =============================================
// VALIDAR NUMERO OPCIONAL
// =============================================

function validarFiltroNumero(valor: unknown, minimo: number): number | null {
  if (valor === null) {
    return null;
  }

  if (
    typeof valor !== "number" ||
    !Number.isSafeInteger(valor) ||
    valor < minimo
  ) {
    throw new Error("FILTRO_REPORTE_INVALIDO");
  }

  return valor;
}

// =============================================
// VALIDAR FILTROS DEL REPORTE
// =============================================

export function validarFiltrosReporteCostos(
  entrada: unknown,

  catalogos: CatalogosReporteCostosCiclo,
): FiltrosReporteCostosCiclo {
  if (
    typeof entrada !== "object" ||
    entrada === null ||
    Array.isArray(entrada)
  ) {
    throw new Error("FILTROS_REPORTE_INVALIDOS");
  }

  const datos = entrada as Record<string, unknown>;

  const filtros: FiltrosReporteCostosCiclo = {
    anio: validarFiltroNumero(datos.anio ?? null, 1),

    semestre_id: validarFiltroId(datos.semestre_id ?? null),

    facultad_id: validarFiltroId(datos.facultad_id ?? null),

    escuela_id: validarFiltroId(datos.escuela_id ?? null),

    ciclo: validarFiltroNumero(datos.ciclo ?? null, 0),
  };

  // VALIDAR ANIO.

  if (filtros.anio !== null && !catalogos.anios.includes(filtros.anio)) {
    throw new Error("ANIO_REPORTE_NO_DISPONIBLE");
  }

  // VALIDAR SEMESTRE.

  if (filtros.semestre_id !== null) {
    const semestre = catalogos.semestres.find(
      (registro) => registro.id === filtros.semestre_id,
    );

    if (!semestre) {
      throw new Error("SEMESTRE_REPORTE_NO_DISPONIBLE");
    }

    if (
      filtros.anio !== null &&
      obtenerAnioSemestreReporte(semestre) !== filtros.anio
    ) {
      throw new Error("SEMESTRE_ANIO_REPORTE_INCOMPATIBLE");
    }
  }

  // VALIDAR FACULTAD.

  if (
    filtros.facultad_id !== null &&
    !catalogos.facultades.some(
      (facultad) => facultad.id === filtros.facultad_id,
    )
  ) {
    throw new Error("FACULTAD_REPORTE_NO_DISPONIBLE");
  }

  // VALIDAR ESCUELA.

  if (filtros.escuela_id !== null) {
    const escuela = catalogos.escuelas.find(
      (registro) => registro.id === filtros.escuela_id,
    );

    if (!escuela) {
      throw new Error("ESCUELA_REPORTE_NO_DISPONIBLE");
    }

    if (
      filtros.facultad_id !== null &&
      escuela.facultad_id !== filtros.facultad_id
    ) {
      throw new Error("ESCUELA_FACULTAD_REPORTE_INCOMPATIBLE");
    }
  }

  // VALIDAR CICLO.

  if (filtros.ciclo !== null && !catalogos.ciclos.includes(filtros.ciclo)) {
    throw new Error("CICLO_REPORTE_NO_DISPONIBLE");
  }

  return filtros;
}

// =============================================
// OBTENER SEMESTRES DEL PERIODO
// =============================================

export function obtenerSemestresReporte(
  semestres: readonly SemestreReporteCostos[],

  filtros: FiltrosReporteCostosCiclo,
): SemestreReporteCostos[] {
  return semestres.filter((semestre) => {
    if (
      filtros.anio !== null &&
      obtenerAnioSemestreReporte(semestre) !== filtros.anio
    ) {
      return false;
    }

    if (filtros.semestre_id !== null && semestre.id !== filtros.semestre_id) {
      return false;
    }

    return true;
  });
}

// =============================================
// FILTRAR CURSOS CONSOLIDADOS
// =============================================

export function filtrarCostosPorCurso(
  cursos: readonly CostoCursoReporte[],

  semestres: readonly SemestreReporteCostos[],

  filtros: FiltrosReporteCostosCiclo,
): CostoCursoReporte[] {
  const semestresPermitidos = new Set(
    obtenerSemestresReporte(semestres, filtros).map((semestre) => semestre.id),
  );

  return cursos.filter((curso) => {
    if (!semestresPermitidos.has(curso.semestre_id)) {
      return false;
    }

    if (
      filtros.facultad_id !== null &&
      curso.facultad_id !== filtros.facultad_id
    ) {
      return false;
    }

    if (
      filtros.escuela_id !== null &&
      curso.escuela_id !== filtros.escuela_id
    ) {
      return false;
    }

    if (filtros.ciclo !== null && curso.ciclo !== filtros.ciclo) {
      return false;
    }

    return true;
  });
}

// =============================================
// SUMAR IMPORTES MONETARIOS
// =============================================

function sumarImportesReporte(importes: readonly string[]): string {
  const total = importes.reduce(
    (acumulado, importe) => acumulado + validarImporte(importe),

    0n,
  );

  return centimosASolesTexto(total);
}

// =============================================
// SUMAR IMPORTES OPCIONALES
// =============================================

function sumarImportesOpcionalesReporte(
  importes: readonly (string | null)[],
): string | null {
  if (importes.length === 0) {
    return null;
  }

  let total = 0n;

  for (const importe of importes) {
    if (importe === null) {
      return null;
    }

    total += validarImporte(importe);
  }

  return centimosASolesTexto(total);
}

// =============================================
// CALCULAR DIFERENCIA MONETARIA
// =============================================

function restarImportesReporte(primero: string, segundo: string): string {
  return centimosASolesTexto(solesACentimos(primero) - solesACentimos(segundo));
}

// =============================================
// CALCULAR INDICADORES DE UN GRUPO
// =============================================

export function calcularIndicadoresCursosReporte(
  cursos: readonly CostoCursoReporte[],
): IndicadoresReporteCostos {
  const identificadores = new Set<string>();

  for (const curso of cursos) {
    if (identificadores.has(curso.curso_semestre_id)) {
      throw new Error("CURSO_AGRUPACION_REPORTE_DUPLICADO");
    }

    identificadores.add(curso.curso_semestre_id);
  }

  const cantidadCursos = cursos.length;

  const cursosValorizados = cursos.filter(
    (curso) => curso.estado_valorizacion === "valorizado",
  ).length;

  const cursosSinValorizar = cantidadCursos - cursosValorizados;

  const valorizacionCompleta = cantidadCursos > 0 && cursosSinValorizar === 0;

  // COSTOS DE MATERIALES.

  const costoMaterialesConocido = sumarImportesReporte(
    cursos
      .map((curso) => curso.costo_materiales)
      .filter((importe): importe is string => importe !== null),
  );

  const costoMateriales = valorizacionCompleta
    ? sumarImportesOpcionalesReporte(
        cursos.map((curso) => curso.costo_materiales),
      )
    : null;

  // REMUNERACIONES DOCENTES.

  const remuneracionBase = sumarImportesReporte(
    cursos.map((curso) => curso.remuneracion_base),
  );

  const descuentosDocentes = sumarImportesReporte(
    cursos.map((curso) => curso.descuentos_docentes),
  );

  const pagoDocentes = sumarImportesReporte(
    cursos.map((curso) => curso.pago_docentes),
  );

  const desembolsadoDocentes = sumarImportesReporte(
    cursos.map((curso) => curso.desembolsado_docentes),
  );

  const pendienteDocentes = restarImportesReporte(
    pagoDocentes,
    desembolsadoDocentes,
  );

  // SALDO A FAVOR.

  const saldoAFavor =
    costoMateriales === null
      ? null
      : restarImportesReporte(costoMateriales, pagoDocentes);

  // MONTOS REFERENCIALES DE DISENO.

  const equipoExtras = sumarImportesOpcionalesReporte(
    cursos.map((curso) => curso.equipo_extras),
  );

  const disenadoresExternos = sumarImportesOpcionalesReporte(
    cursos.map((curso) => curso.disenadores_externos),
  );

  const totalDiseno =
    equipoExtras !== null && disenadoresExternos !== null
      ? sumarImportesReporte([equipoExtras, disenadoresExternos])
      : null;

  // RESULTADO DEL GRUPO.

  return {
    cantidad_cursos: cantidadCursos,

    cursos_valorizados: cursosValorizados,

    cursos_sin_valorizar: cursosSinValorizar,

    cantidad_componentes: cursos.reduce(
      (total, curso) => total + curso.cantidad_componentes,
      0,
    ),

    cantidad_trabajos: cursos.reduce(
      (total, curso) => total + curso.cantidad_trabajos,
      0,
    ),

    cantidad_remuneraciones: cursos.reduce(
      (total, curso) => total + curso.cantidad_remuneraciones,
      0,
    ),

    costo_materiales_conocido: costoMaterialesConocido,

    costo_materiales: costoMateriales,

    valorizacion_completa: valorizacionCompleta && costoMateriales !== null,

    remuneracion_base: remuneracionBase,

    descuentos_docentes: descuentosDocentes,

    pago_docentes: pagoDocentes,

    desembolsado_docentes: desembolsadoDocentes,

    pendiente_docentes: pendienteDocentes,

    saldo_a_favor: saldoAFavor,

    // Las asesorias se integraran
    // en la siguiente etapa.

    pago_asesores: null,

    desembolsado_asesores: null,

    pendiente_asesores: null,

    metodo_distribucion_asesores: "sin_distribuir",

    equipo_extras: equipoExtras,

    disenadores_externos: disenadoresExternos,

    total_diseno: totalDiseno,

    metodo_distribucion_diseno:
      equipoExtras !== null || disenadoresExternos !== null
        ? "proporcional_cursos"
        : "sin_distribuir",

    // Resultados pendientes de incorporar
    // las asesorias y el alcance del periodo.

    gasto_conocido: null,

    gasto_proyectado: null,

    saldo_final_proyectado: null,

    proyeccion_completa: false,
  };
}

// =============================================
// OBTENER ETIQUETA DEL CICLO
// =============================================

export function obtenerEtiquetaCicloReporte(ciclo: number): string {
  return ciclo === 0 ? "Sin ciclo" : `Ciclo ${ciclo}`;
}

// =============================================
// AGRUPAR CURSOS POR CICLO
// =============================================

export function agruparCostosPorCiclo(
  cursos: readonly CostoCursoReporte[],
): FilaReporteCostosCiclo[] {
  const grupos = new Map<number, CostoCursoReporte[]>();

  const identificadores = new Set<string>();

  for (const curso of cursos) {
    if (identificadores.has(curso.curso_semestre_id)) {
      throw new Error("CURSO_AGRUPACION_REPORTE_DUPLICADO");
    }

    identificadores.add(curso.curso_semestre_id);

    const grupo = grupos.get(curso.ciclo) ?? [];

    grupo.push(curso);

    grupos.set(curso.ciclo, grupo);
  }

  return Array.from(grupos.entries())
    .sort(([cicloA], [cicloB]) => {
      // Mostrar cursos sin ciclo al final.

      if (cicloA === 0) {
        return cicloB === 0 ? 0 : 1;
      }

      if (cicloB === 0) {
        return -1;
      }

      return cicloA - cicloB;
    })
    .map(([ciclo, registros]) => ({
      ciclo,

      etiqueta_ciclo: obtenerEtiquetaCicloReporte(ciclo),

      ...calcularIndicadoresCursosReporte(registros),
    }));
}

// =============================================
// CALCULAR TOTALES ACADEMICOS Y ECONOMICOS
// =============================================

export function calcularTotalesCursosReporte(
  cursos: readonly CostoCursoReporte[],
): TotalesReporteCostosCiclo {
  return {
    ...calcularIndicadoresCursosReporte(cursos),

    cantidad_semestres: new Set(cursos.map((curso) => curso.semestre_id)).size,

    cantidad_facultades: new Set(cursos.map((curso) => curso.facultad_id)).size,

    cantidad_escuelas: new Set(cursos.map((curso) => curso.escuela_id)).size,

    cantidad_ciclos: new Set(cursos.map((curso) => curso.ciclo)).size,
  };
}

// =============================================
// INTEGRACION ECONOMICA FINAL DEL REPORTE
// =============================================

// =============================================
// VALIDAR FUENTES COMPLEMENTARIAS
// =============================================

function validarFuentesComplementariasReporte(
  fuentes: FuentesReporteCostosCiclo,
): void {
  const semestres = new Set(fuentes.semestres.map((s) => s.id));

  const escuelas = new Set(fuentes.escuelas.map((e) => e.id));

  const asesorias = crearMapaUnico(
    fuentes.asesorias,
    "ASESORIA_REPORTE_DUPLICADA",
  );

  for (const asesoria of asesorias.values()) {
    if (!semestres.has(asesoria.semestre_id)) {
      throw new Error("ASESORIA_SEMESTRE_INCONSISTENTE");
    }

    if (!escuelas.has(asesoria.escuela_id)) {
      throw new Error("ASESORIA_ESCUELA_INCONSISTENTE");
    }

    const desembolsado = validarImporte(asesoria.monto_desembolsado);

    if (asesoria.monto_total !== null) {
      const reconocido = validarImporte(asesoria.monto_total);

      if (desembolsado > reconocido) {
        throw new Error("ASESORIA_CON_EXCESO_DE_PAGO");
      }
    }
  }

  const presupuestos = crearMapaUnico(
    fuentes.presupuestos,
    "PRESUPUESTO_REPORTE_DUPLICADO",
  );

  const semestresPresupuestados = new Set<string>();

  for (const presupuesto of presupuestos.values()) {
    if (!semestres.has(presupuesto.semestre_id)) {
      throw new Error("PRESUPUESTO_SEMESTRE_INCONSISTENTE");
    }

    if (semestresPresupuestados.has(presupuesto.semestre_id)) {
      throw new Error("PRESUPUESTO_SEMESTRE_DUPLICADO");
    }

    semestresPresupuestados.add(presupuesto.semestre_id);

    validarImporte(presupuesto.monto_asignado);
  }
}

// =============================================
// IDENTIFICAR ALCANCE ACADEMICO
// =============================================

function esConsultaGlobalReporte(filtros: FiltrosReporteCostosCiclo): boolean {
  return (
    filtros.facultad_id === null &&
    filtros.escuela_id === null &&
    filtros.ciclo === null
  );
}

// =============================================
// FILTRAR ASESORIAS POR AMBITO ACADEMICO
// =============================================

export function filtrarAsesoriasReporte(
  fuentes: FuentesReporteCostosCiclo,

  filtros: FiltrosReporteCostosCiclo,
): AsesoriaReporteCostos[] {
  const semestres = new Set(
    obtenerSemestresReporte(fuentes.semestres, filtros).map((s) => s.id),
  );

  const escuelas = new Set(
    fuentes.escuelas
      .filter((escuela) => {
        if (
          filtros.facultad_id !== null &&
          escuela.facultad_id !== filtros.facultad_id
        ) {
          return false;
        }

        if (filtros.escuela_id !== null && escuela.id !== filtros.escuela_id) {
          return false;
        }

        return true;
      })
      .map((escuela) => escuela.id),
  );

  // No se aplica el ciclo porque las asesorias
  // no tienen una relacion directa con este.

  return fuentes.asesorias.filter(
    (asesoria) =>
      semestres.has(asesoria.semestre_id) && escuelas.has(asesoria.escuela_id),
  );
}

// =============================================
// CONSOLIDAR IMPORTES DE ASESORIAS
// =============================================

export function calcularAsesoriasReporte(
  asesorias: readonly AsesoriaReporteCostos[],

  consultaPorCiclo = false,
): Pick<
  IndicadoresReporteCostos,
  | "pago_asesores"
  | "desembolsado_asesores"
  | "pendiente_asesores"
  | "metodo_distribucion_asesores"
> {
  const registros = crearMapaUnico(asesorias, "ASESORIA_REPORTE_DUPLICADA");

  let reconocido = 0n;

  let desembolsado = 0n;

  let importeCompleto = true;

  for (const asesoria of registros.values()) {
    const pagado = validarImporte(asesoria.monto_desembolsado);

    desembolsado += pagado;

    if (asesoria.monto_total === null) {
      importeCompleto = false;

      continue;
    }

    const monto = validarImporte(asesoria.monto_total);

    if (pagado > monto) {
      throw new Error("ASESORIA_CON_EXCESO_DE_PAGO");
    }

    reconocido += monto;
  }

  // Si existen asesorias en el ambito consultado,
  // no podemos atribuirlas a un ciclo especifico.

  if (consultaPorCiclo && registros.size > 0) {
    return {
      pago_asesores: null,

      desembolsado_asesores: null,

      pendiente_asesores: null,

      metodo_distribucion_asesores: "sin_distribuir",
    };
  }

  return {
    pago_asesores: importeCompleto ? centimosASolesTexto(reconocido) : null,

    desembolsado_asesores: centimosASolesTexto(desembolsado),

    pendiente_asesores: importeCompleto
      ? centimosASolesTexto(reconocido - desembolsado)
      : null,

    metodo_distribucion_asesores: "directo",
  };
}

// =============================================
// OBTENER MONTOS DIRECTOS DE DISENO
// =============================================

function obtenerMontosDirectosDisenoReporte(
  fuentes: FuentesReporteCostosCiclo,

  semestres: readonly SemestreReporteCostos[],
): Pick<
  IndicadoresReporteCostos,
  | "equipo_extras"
  | "disenadores_externos"
  | "total_diseno"
  | "metodo_distribucion_diseno"
> {
  function obtenerConcepto(
    concepto: ConceptoDisenoReporteCostos,
  ): string | null {
    if (semestres.length === 0) {
      return null;
    }

    const importes = semestres.map((semestre) => {
      const registro = fuentes.montos_diseno.find(
        (monto) =>
          monto.semestre_id === semestre.id && monto.concepto === concepto,
      );

      return registro?.monto_asignado ?? null;
    });

    return sumarImportesOpcionalesReporte(importes);
  }

  const extras = obtenerConcepto("equipo_extras");

  const externos = obtenerConcepto("disenadores_externos");

  const total =
    extras !== null && externos !== null
      ? sumarImportesReporte([extras, externos])
      : null;

  return {
    equipo_extras: extras,

    disenadores_externos: externos,

    total_diseno: total,

    metodo_distribucion_diseno:
      extras !== null || externos !== null ? "directo" : "sin_distribuir",
  };
}

// =============================================
// CALCULAR RESULTADOS ECONOMICOS FINALES
// =============================================

export function completarIndicadoresEconomicos(
  indicadores: IndicadoresReporteCostos,
): IndicadoresReporteCostos {
  const gastoConocido =
    indicadores.pago_asesores === null
      ? null
      : sumarImportesReporte([
          indicadores.pago_docentes,
          indicadores.pago_asesores,
        ]);

  const gastoProyectado =
    gastoConocido !== null && indicadores.total_diseno !== null
      ? sumarImportesReporte([gastoConocido, indicadores.total_diseno])
      : null;

  const saldoFinal =
    indicadores.costo_materiales !== null && gastoProyectado !== null
      ? restarImportesReporte(indicadores.costo_materiales, gastoProyectado)
      : null;

  return {
    ...indicadores,

    gasto_conocido: gastoConocido,

    gasto_proyectado: gastoProyectado,

    saldo_final_proyectado: saldoFinal,

    proyeccion_completa: saldoFinal !== null,
  };
}

// =============================================
// OBTENER PRESUPUESTO DEL PERIODO
// =============================================

export function obtenerPresupuestoPeriodoReporte(
  fuentes: FuentesReporteCostosCiclo,

  filtros: FiltrosReporteCostosCiclo,
): string | null {
  if (!esConsultaGlobalReporte(filtros)) {
    return null;
  }

  const semestres = obtenerSemestresReporte(fuentes.semestres, filtros);

  const importes = semestres.map(
    (semestre) =>
      fuentes.presupuestos.find(
        (presupuesto) => presupuesto.semestre_id === semestre.id,
      )?.monto_asignado ?? null,
  );

  return sumarImportesOpcionalesReporte(importes);
}

// =============================================
// CALCULAR INDICADORES SEGUN EL ALCANCE
// =============================================

function calcularIndicadoresPeriodoReporte(
  fuentes: FuentesReporteCostosCiclo,

  cursos: readonly CostoCursoReporte[],

  filtros: FiltrosReporteCostosCiclo,
): IndicadoresReporteCostos {
  const indicadores = calcularIndicadoresCursosReporte(cursos);

  const asesorias = filtrarAsesoriasReporte(fuentes, filtros);

  const importesAsesores = calcularAsesoriasReporte(
    asesorias,
    filtros.ciclo !== null,
  );

  // Para consultas globales se recuperan los
  // montos originales, incluso sin cursos.

  const montosDiseno = esConsultaGlobalReporte(filtros)
    ? obtenerMontosDirectosDisenoReporte(
        fuentes,
        obtenerSemestresReporte(fuentes.semestres, filtros),
      )
    : {
        equipo_extras: indicadores.equipo_extras,

        disenadores_externos: indicadores.disenadores_externos,

        total_diseno: indicadores.total_diseno,

        metodo_distribucion_diseno: indicadores.metodo_distribucion_diseno,
      };

  return completarIndicadoresEconomicos({
    ...indicadores,

    ...importesAsesores,

    ...montosDiseno,
  });
}

// =============================================
// CONSTRUIR FILAS ECONOMICAS POR CICLO
// =============================================

function construirFilasEconomicasReporte(
  fuentes: FuentesReporteCostosCiclo,

  cursos: readonly CostoCursoReporte[],

  filtros: FiltrosReporteCostosCiclo,
): FilaReporteCostosCiclo[] {
  const filas = agruparCostosPorCiclo(cursos);

  return filas.map((fila) => {
    const filtrosCiclo = {
      ...filtros,

      ciclo: fila.ciclo,
    };

    const cursosCiclo = cursos.filter((curso) => curso.ciclo === fila.ciclo);

    return {
      ciclo: fila.ciclo,

      etiqueta_ciclo: fila.etiqueta_ciclo,

      ...calcularIndicadoresPeriodoReporte(fuentes, cursosCiclo, filtrosCiclo),
    };
  });
}

// =============================================
// CONSOLIDAR IMPORTES NO DISTRIBUIDOS
// =============================================

function construirImportesNoDistribuidosReporte(
  fuentes: FuentesReporteCostosCiclo,

  importesDiseno: readonly ImporteNoDistribuidoReporte[],

  filtros: FiltrosReporteCostosCiclo,
): ImporteNoDistribuidoReporte[] {
  const semestres = new Set(
    obtenerSemestresReporte(fuentes.semestres, filtros).map((s) => s.id),
  );

  const resultado = importesDiseno.filter(
    (importe) =>
      semestres.has(importe.semestre_id) && esConsultaGlobalReporte(filtros),
  );

  const asesorias = filtrarAsesoriasReporte(fuentes, filtros);

  const grupos = new Map<string, ImporteNoDistribuidoReporte>();

  for (const asesoria of asesorias) {
    // Los importes desconocidos se informan
    // mediante advertencias, no como cero.

    if (asesoria.monto_total === null) {
      continue;
    }

    const clave = `${asesoria.semestre_id}:${asesoria.escuela_id}`;

    const anterior = grupos.get(clave);

    const monto = sumarImportesReporte([
      anterior?.monto ?? "0.00",

      asesoria.monto_total,
    ]);

    const tieneCursos = fuentes.cursos.some(
      (curso) =>
        curso.semestre_id === asesoria.semestre_id &&
        curso.escuela_id === asesoria.escuela_id,
    );

    grupos.set(clave, {
      semestre_id: asesoria.semestre_id,

      escuela_id: asesoria.escuela_id,

      concepto: "asesores",

      monto,

      motivo: tieneCursos ? "asesoria_sin_ciclo" : "escuela_sin_cursos",
    });
  }

  resultado.push(...grupos.values());

  return resultado;
}

// =============================================
// CONSTRUIR RESUMENES SEMESTRALES
// =============================================

function construirResumenesSemestralesReporte(
  fuentes: FuentesReporteCostosCiclo,

  cursos: readonly CostoCursoReporte[],

  filtros: FiltrosReporteCostosCiclo,
): ResumenSemestralReporteCostos[] {
  const semestres = obtenerSemestresReporte(fuentes.semestres, filtros);

  return semestres.map((semestre) => {
    const filtrosSemestre = {
      ...filtros,

      semestre_id: semestre.id,
    };

    const cursosSemestre = cursos.filter(
      (curso) => curso.semestre_id === semestre.id,
    );

    const indicadores = calcularIndicadoresPeriodoReporte(
      fuentes,
      cursosSemestre,
      filtrosSemestre,
    );

    const presupuesto = obtenerPresupuestoPeriodoReporte(
      fuentes,
      filtrosSemestre,
    );

    const saldoPresupuestario =
      presupuesto !== null && indicadores.gasto_proyectado !== null
        ? restarImportesReporte(presupuesto, indicadores.gasto_proyectado)
        : null;

    return {
      semestre_id: semestre.id,

      semestre_codigo: semestre.codigo,

      ...indicadores,

      presupuesto_asignado: presupuesto,

      saldo_presupuestario_proyectado: saldoPresupuestario,

      filas: construirFilasEconomicasReporte(
        fuentes,
        cursosSemestre,
        filtrosSemestre,
      ),
    };
  });
}

// =============================================
// GENERAR ADVERTENCIAS
// =============================================

function construirAdvertenciasReporte(
  fuentes: FuentesReporteCostosCiclo,

  totales: TotalesReporteCostosCiclo,

  filtros: FiltrosReporteCostosCiclo,

  semestres: readonly ResumenSemestralReporteCostos[],
): AdvertenciaReporteCostos[] {
  const advertencias: AdvertenciaReporteCostos[] = [];

  if (totales.cantidad_cursos === 0) {
    advertencias.push({
      codigo: "SIN_RESULTADOS",

      mensaje: "No existen cursos para los filtros seleccionados.",
    });
  }

  if (totales.cursos_sin_valorizar > 0) {
    advertencias.push({
      codigo: "CURSOS_SIN_VALORIZAR",

      mensaje: "Existen cursos sin componentes economicos registrados.",

      cantidad: totales.cursos_sin_valorizar,
    });
  }

  const asesorias = filtrarAsesoriasReporte(fuentes, filtros);

  if (asesorias.length > 0) {
    advertencias.push({
      codigo: "ASESORIAS_SIN_DISTRIBUCION_CICLO",

      mensaje:
        "Las asesorias se consolidan por escuela y semestre. No se atribuyen automaticamente a los ciclos.",
    });
  }

  const asesoriasDesconocidas = asesorias.filter(
    (asesoria) => asesoria.monto_total === null,
  ).length;

  if (asesoriasDesconocidas > 0) {
    advertencias.push({
      codigo: "ASESORIAS_CON_IMPORTE_DESCONOCIDO",

      mensaje: "Existen asesorias cuyo importe reconocido no esta disponible.",

      cantidad: asesoriasDesconocidas,
    });
  }

  if (totales.equipo_extras === null || totales.disenadores_externos === null) {
    advertencias.push({
      codigo: "DISENO_SIN_CONFIGURAR",

      mensaje:
        "No se dispone de una distribucion completa de los montos asignados a diseno para la seleccion.",
    });
  }

  if (
    totales.cantidad_cursos > 0 &&
    (totales.equipo_extras !== null || totales.disenadores_externos !== null)
  ) {
    advertencias.push({
      codigo: "DISTRIBUCION_DISENO_REFERENCIAL",

      mensaje:
        "Los importes de diseno por ciclo se distribuyen proporcionalmente entre los cursos del semestre.",
    });
  }

  for (const semestre of semestres) {
    const tieneCursos = fuentes.cursos.some(
      (curso) => curso.semestre_id === semestre.semestre_id,
    );

    if (!tieneCursos) {
      advertencias.push({
        codigo: "SEMESTRE_SIN_CURSOS",

        mensaje: "El semestre no tiene cursos registrados.",

        semestre_id: semestre.semestre_id,
      });
    }

    if (
      esConsultaGlobalReporte(filtros) &&
      semestre.presupuesto_asignado === null
    ) {
      advertencias.push({
        codigo: "PRESUPUESTO_SIN_REGISTRAR",

        mensaje: "El semestre no tiene presupuesto asignado.",

        semestre_id: semestre.semestre_id,
      });
    }
  }

  if (!totales.proyeccion_completa) {
    advertencias.push({
      codigo: "PROYECCION_INCOMPLETA",

      mensaje:
        "El saldo final proyectado requiere informacion economica completa para el ambito seleccionado.",
    });
  }

  return advertencias;
}

// =============================================
// FUNCION PRINCIPAL DEL REPORTE
// =============================================

export function generarReporteCostosCiclo(
  fuentes: FuentesReporteCostosCiclo,

  entradaFiltros: unknown = FILTROS_REPORTE_COSTOS_INICIALES,
): ReporteCostosCiclo {
  // 1. Validar fuentes complementarias.

  validarFuentesComplementariasReporte(fuentes);

  // 2. Consolidar el universo completo.

  const consolidacion = consolidarCostosPorCurso(fuentes);

  // 3. Construir catalogos.

  const catalogos = construirCatalogosReporteCostos(fuentes);

  // 4. Validar filtros.

  const filtros = validarFiltrosReporteCostos(entradaFiltros, catalogos);

  // 5. Aplicar filtros academicos.

  const cursos = filtrarCostosPorCurso(
    consolidacion.cursos,
    fuentes.semestres,
    filtros,
  );

  // 6. Construir filas por ciclo.

  const filas = construirFilasEconomicasReporte(fuentes, cursos, filtros);

  // 7. Calcular totales del periodo.

  const totales: TotalesReporteCostosCiclo = {
    ...calcularTotalesCursosReporte(cursos),

    ...calcularIndicadoresPeriodoReporte(fuentes, cursos, filtros),

    cantidad_semestres: obtenerSemestresReporte(fuentes.semestres, filtros)
      .length,
  };

  // 8. Construir resumenes semestrales.

  const semestres = construirResumenesSemestralesReporte(
    fuentes,
    cursos,
    filtros,
  );

  // 9. Identificar importes no distribuidos.

  const importesNoDistribuidos = construirImportesNoDistribuidosReporte(
    fuentes,
    consolidacion.importes_no_distribuidos,
    filtros,
  );

  // 10. Generar advertencias.

  const advertencias = construirAdvertenciasReporte(
    fuentes,
    totales,
    filtros,
    semestres,
  );

  // 11. Devolver el reporte completo.

  return {
    filtros,

    catalogos,

    filas,

    totales,

    semestres,

    importes_no_distribuidos: importesNoDistribuidos,

    advertencias,

    generado_en: new Date().toISOString(),
  };
}
