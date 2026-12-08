import { supabase } from "../lib/supabase.server";

import type {
  FuentesReporteCostosCiclo,
  ReporteCostosCiclo,
  SemestreReporteCostos,
  FacultadReporteCostos,
  EscuelaReporteCostos,
  CursoReporteCostos,
  AsignacionReporteCostos,
  TrabajoReporteCostos,
  ComponenteReporteCostos,
  RemuneracionReporteCostos,
  AsesoriaReporteCostos,
  MontoDisenoReporteCostos,
  PresupuestoReporteCostos,
  ConceptoDisenoReporteCostos,
} from "../types/reporte-costos-ciclo";

import { solesACentimos, centimosASolesTexto } from "../utils/moneda";

import {
  generarReporteCostosCiclo,
  FILTROS_REPORTE_COSTOS_INICIALES,
} from "../utils/reportes-costos-ciclo";

// =============================================
// SIMRA
// SERVICIO REPORTE DE COSTOS POR CICLO
//
// Servicio exclusivamente de lectura.
// No realiza operaciones de escritura.
// =============================================

// =============================================
// CONFIGURACION
// =============================================

const TAMANO_PAGINA = 500;

// =============================================
// TIPOS INTERNOS DE BASE DE DATOS
// =============================================

type ImporteBD = string | number;

interface CursoBD {
  id: string;

  escuela_id: string;

  nombre: string;

  ciclo: number;
}

interface CursoSemestreBD {
  id: string;

  curso_id: string;

  semestre_id: string;
}

interface ComponenteBD {
  id: string;

  curso_semestre_id: string;

  cantidad: string | number;

  monto_unitario: ImporteBD;
}

interface RemuneracionBD {
  id: string;

  trabajo_id: string;

  monto_base: ImporteBD;

  monto_descuento: ImporteBD | null;

  monto: ImporteBD;

  monto_desembolsado: ImporteBD;
}

interface AsesoriaBD {
  id: string;

  semestre_id: string;

  escuela_id: string;

  monto_total: ImporteBD | null;

  monto_desembolsado: ImporteBD;
}

interface MontoDisenoBD {
  id: string;

  semestre_id: string;

  concepto: ConceptoDisenoReporteCostos;

  monto_asignado: ImporteBD;
}

interface PresupuestoBD {
  id: string;

  semestre_id: string;

  monto_asignado: ImporteBD;
}

// =============================================
// CONSULTA PAGINADA DE SOLO LECTURA
// =============================================

async function consultarTabla<T>(
  tabla: string,

  columnas: string,
): Promise<T[]> {
  const resultado: T[] = [];

  let inicio = 0;

  while (true) {
    const { data, error } = await supabase
      .from(tabla)
      .select(columnas)
      .order("id", {
        ascending: true,
      })
      .range(inicio, inicio + TAMANO_PAGINA - 1);

    if (error) {
      throw new Error(`ERROR_CONSULTA_REPORTE:${tabla}:${error.message}`);
    }

    const registros = (data ?? []) as unknown as T[];

    resultado.push(...registros);

    if (registros.length < TAMANO_PAGINA) {
      break;
    }

    inicio += TAMANO_PAGINA;
  }

  return resultado;
}

// =============================================
// NORMALIZAR IMPORTE MONETARIO
// =============================================

function normalizarImporte(valor: unknown): string {
  if (typeof valor !== "string" && typeof valor !== "number") {
    throw new Error("IMPORTE_BD_REPORTE_INVALIDO");
  }

  const centimos = solesACentimos(valor);

  if (centimos < 0n) {
    throw new Error("IMPORTE_BD_REPORTE_NEGATIVO");
  }

  return centimosASolesTexto(centimos);
}

// =============================================
// NORMALIZAR IMPORTE OPCIONAL
// =============================================

function normalizarImporteOpcional(valor: unknown): string | null {
  if (valor === null) {
    return null;
  }

  return normalizarImporte(valor);
}

// =============================================
// NORMALIZAR CANTIDAD DE COMPONENTE
// =============================================

function normalizarCantidadComponente(valor: unknown): string {
  if (typeof valor !== "string" && typeof valor !== "number") {
    throw new Error("CANTIDAD_BD_REPORTE_INVALIDA");
  }

  const texto = String(valor);

  if (!/^\d+(?:\.0+)?$/.test(texto)) {
    throw new Error("CANTIDAD_BD_REPORTE_INVALIDA");
  }

  const cantidad = BigInt(texto.split(".")[0]);

  if (cantidad <= 0n || cantidad > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error("CANTIDAD_BD_REPORTE_INVALIDA");
  }

  return cantidad.toString();
}

// =============================================
// CREAR MAPA DE REGISTROS UNICOS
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
// CONSTRUIR CURSOS NORMALIZADOS
// =============================================

function construirCursosReporte(
  cursosBD: readonly CursoBD[],

  cursosSemestreBD: readonly CursoSemestreBD[],

  escuelas: readonly EscuelaReporteCostos[],

  facultades: readonly FacultadReporteCostos[],
): CursoReporteCostos[] {
  const mapaCursos = crearMapaUnico(
    cursosBD,

    "CURSO_BD_REPORTE_DUPLICADO",
  );

  const mapaEscuelas = crearMapaUnico(
    escuelas,

    "ESCUELA_BD_REPORTE_DUPLICADA",
  );

  const mapaFacultades = crearMapaUnico(
    facultades,

    "FACULTAD_BD_REPORTE_DUPLICADA",
  );

  const mapaCursosSemestre = crearMapaUnico(
    cursosSemestreBD,

    "CURSO_SEMESTRE_BD_REPORTE_DUPLICADO",
  );

  const resultado: CursoReporteCostos[] = [];

  for (const registro of mapaCursosSemestre.values()) {
    const curso = mapaCursos.get(registro.curso_id);

    if (!curso) {
      throw new Error("CURSO_SEMESTRE_CURSO_INCONSISTENTE");
    }

    const escuela = mapaEscuelas.get(curso.escuela_id);

    if (!escuela) {
      throw new Error("CURSO_ESCUELA_BD_INCONSISTENTE");
    }

    const facultad = mapaFacultades.get(escuela.facultad_id);

    if (!facultad) {
      throw new Error("ESCUELA_FACULTAD_BD_INCONSISTENTE");
    }

    resultado.push({
      curso_semestre_id: registro.id,

      curso_id: curso.id,

      semestre_id: registro.semestre_id,

      facultad_id: facultad.id,

      escuela_id: escuela.id,

      nombre: curso.nombre,

      ciclo: curso.ciclo,
    });
  }

  return resultado;
}

// =============================================
// NORMALIZAR COMPONENTES ECONOMICOS
// =============================================

function normalizarComponentes(
  registros: readonly ComponenteBD[],
): ComponenteReporteCostos[] {
  return registros.map((registro) => ({
    id: registro.id,

    curso_semestre_id: registro.curso_semestre_id,

    cantidad: normalizarCantidadComponente(registro.cantidad),

    monto_unitario: normalizarImporte(registro.monto_unitario),
  }));
}

// =============================================
// NORMALIZAR REMUNERACIONES
// =============================================

function normalizarRemuneraciones(
  registros: readonly RemuneracionBD[],
): RemuneracionReporteCostos[] {
  return registros.map((registro) => ({
    id: registro.id,

    trabajo_id: registro.trabajo_id,

    monto_base: normalizarImporte(registro.monto_base),

    monto_descuento: normalizarImporteOpcional(registro.monto_descuento),

    monto: normalizarImporte(registro.monto),

    monto_desembolsado: normalizarImporte(registro.monto_desembolsado),
  }));
}

// =============================================
// NORMALIZAR ASESORIAS
// =============================================

function normalizarAsesorias(
  registros: readonly AsesoriaBD[],
): AsesoriaReporteCostos[] {
  return registros.map((registro) => ({
    id: registro.id,

    semestre_id: registro.semestre_id,

    escuela_id: registro.escuela_id,

    monto_total: normalizarImporteOpcional(registro.monto_total),

    monto_desembolsado: normalizarImporte(registro.monto_desembolsado),
  }));
}

// =============================================
// NORMALIZAR MONTOS DE DISENO
// =============================================

function normalizarMontosDiseno(
  registros: readonly MontoDisenoBD[],
): MontoDisenoReporteCostos[] {
  return registros.map((registro) => ({
    id: registro.id,

    semestre_id: registro.semestre_id,

    concepto: registro.concepto,

    monto_asignado: normalizarImporte(registro.monto_asignado),
  }));
}

// =============================================
// NORMALIZAR PRESUPUESTOS
// =============================================

function normalizarPresupuestos(
  registros: readonly PresupuestoBD[],
): PresupuestoReporteCostos[] {
  return registros.map((registro) => ({
    id: registro.id,

    semestre_id: registro.semestre_id,

    monto_asignado: normalizarImporte(registro.monto_asignado),
  }));
}

// =============================================
// OBTENER FUENTES DEL REPORTE
// =============================================

export async function obtenerFuentesReporteCostosCiclo(): Promise<FuentesReporteCostosCiclo> {
  // Consultar exclusivamente las columnas
  // necesarias para el reporte.

  const [
    semestres,

    facultades,

    escuelas,

    cursosBD,

    cursosSemestreBD,

    componentesBD,

    asignaciones,

    trabajos,

    remuneracionesBD,

    asesoriasBD,

    montosDisenoBD,

    presupuestosBD,
  ] = await Promise.all([
    // 1. SEMESTRES

    consultarTabla<SemestreReporteCostos>(
      "semestres",

      "id,codigo,inicio,fin",
    ),

    // 2. FACULTADES

    consultarTabla<FacultadReporteCostos>(
      "facultades",

      "id,nombre",
    ),

    // 3. ESCUELAS

    consultarTabla<EscuelaReporteCostos>(
      "escuelas",

      "id,facultad_id,nombre",
    ),

    // 4. CURSOS

    consultarTabla<CursoBD>(
      "cursos",

      "id,escuela_id,nombre,ciclo",
    ),

    // 5. CURSOS POR SEMESTRE

    consultarTabla<CursoSemestreBD>(
      "cursos_semestre",

      "id,curso_id,semestre_id",
    ),

    // 6. COMPONENTES ECONOMICOS

    consultarTabla<ComponenteBD>(
      "componentes_curso",

      "id,curso_semestre_id,cantidad,monto_unitario",
    ),

    // 7. ASIGNACIONES

    consultarTabla<AsignacionReporteCostos>(
      "asignaciones",

      "id,curso_semestre_id",
    ),

    // 8. TRABAJOS REALIZADOS

    consultarTabla<TrabajoReporteCostos>(
      "trabajos_realizados",

      "id,asignacion_id,componente_id",
    ),

    // 9. REMUNERACIONES
    //
    // Los importes se solicitan como texto
    // para conservar la precision de PostgreSQL.

    consultarTabla<RemuneracionBD>(
      "remuneraciones",

      `
        id,
        trabajo_id,
        monto_base::text,
        monto_descuento::text,
        monto::text,
        monto_desembolsado::text
      `,
    ),

    // 10. ASESORIAS

    consultarTabla<AsesoriaBD>(
      "pagos_asesores",

      `
        id,
        semestre_id,
        escuela_id,
        monto_total::text,
        monto_desembolsado::text
      `,
    ),

    // 11. MONTOS DE DISENO

    consultarTabla<MontoDisenoBD>(
      "montos_equipos_diseno",

      `
        id,
        semestre_id,
        concepto,
        monto_asignado::text
      `,
    ),

    // 12. PRESUPUESTOS

    consultarTabla<PresupuestoBD>(
      "presupuestos",

      "id,semestre_id,monto_asignado::text",
    ),
  ]);

  // ===========================================
  // CONSTRUIR CURSOS CON JERARQUIA ACADEMICA
  // ===========================================

  const cursos = construirCursosReporte(
    cursosBD,

    cursosSemestreBD,

    escuelas,

    facultades,
  );

  // ===========================================
  // CONSTRUIR FUENTES NORMALIZADAS
  // ===========================================

  return {
    semestres,

    facultades,

    escuelas,

    cursos,

    componentes: normalizarComponentes(componentesBD),

    asignaciones,

    trabajos,

    remuneraciones: normalizarRemuneraciones(remuneracionesBD),

    asesorias: normalizarAsesorias(asesoriasBD),

    montos_diseno: normalizarMontosDiseno(montosDisenoBD),

    presupuestos: normalizarPresupuestos(presupuestosBD),
  };
}

// =============================================
// OBTENER REPORTE DE COSTOS POR CICLO
// =============================================

export async function obtenerReporteCostosCiclo(
  filtros: unknown = FILTROS_REPORTE_COSTOS_INICIALES,
): Promise<ReporteCostosCiclo> {
  const fuentes = await obtenerFuentesReporteCostosCiclo();

  return generarReporteCostosCiclo(
    fuentes,

    filtros,
  );
}
