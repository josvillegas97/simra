import { supabase } from "../lib/supabase.server";

import type {
  MontoEquipoDiseno,
  HistorialMontoEquipoDiseno,
  EquiposDisenoSemestral,
  DetalleMontoEquipoDiseno,
  CrearMontoEquipoDisenoInput,
  ActualizarMontoEquipoDisenoInput,
  TipoOperacionMontoEquipoDiseno,
} from "../types/monto-equipo-diseno";

import {
  validarConceptoEquipoDiseno,
  normalizarMontoEquipoDiseno,
  validarObservacionEquipoDiseno,
  validarCrearMontoEquipoDisenoInput,
  validarActualizarMontoEquipoDisenoInput,
  calcularMontosEquiposDiseno,
  obtenerMontoEquipoPorConcepto,
} from "../utils/montos-equipos-diseno";

import {
  validarIdTrabajoRealizado,
  validarVersionTrabajo,
} from "../utils/trabajos-realizados";

// =============================================
// ESTRUCTURAS DE BASE DE DATOS
// =============================================

interface SemestreBD {
  id: string;
  codigo: string;
  inicio: string;
  fin: string;
}

interface MontoEquipoDisenoBD {
  id: string;
  semestre_id: string;
  concepto: string;
  monto_asignado: string | number;
  observacion: string;
  created_at: string;
  updated_at: string;
}

interface HistorialMontoEquipoDisenoBD {
  id: string;
  monto_equipo_id: string;
  tipo_operacion: string;
  monto_anterior: string | number | null;
  monto_nuevo: string | number;
  observacion: string;
  created_at: string;
}

// =============================================
// COLUMNAS DE CONSULTA
// =============================================

const COLUMNAS_MONTO = [
  "id",
  "semestre_id",
  "concepto",
  "monto_asignado",
  "observacion",
  "created_at",
  "updated_at",
].join(",");

const COLUMNAS_HISTORIAL = [
  "id",
  "monto_equipo_id",
  "tipo_operacion",
  "monto_anterior",
  "monto_nuevo",
  "observacion",
  "created_at",
].join(",");

const TAMANO_PAGINA = 500;

// =============================================
// CONSULTA PAGINADA
// =============================================

async function consultarTabla<T>(
  tabla: string,
  columnas: string,
): Promise<T[]> {
  const registros: T[] = [];

  let inicio = 0;

  while (true) {
    const { data, error } = await supabase
      .from(tabla)
      .select(columnas)
      .order("id", { ascending: true })
      .range(inicio, inicio + TAMANO_PAGINA - 1);

    if (error) {
      throw new Error(error.message);
    }

    const pagina = (data ?? []) as unknown as T[];

    registros.push(...pagina);

    if (pagina.length < TAMANO_PAGINA) {
      break;
    }

    inicio += TAMANO_PAGINA;
  }

  return registros;
}

// =============================================
// NORMALIZAR REGISTRO ECONOMICO
// =============================================

function normalizarRegistroMonto(
  registro: MontoEquipoDisenoBD,
): MontoEquipoDiseno {
  return {
    id: validarIdTrabajoRealizado(registro.id),

    semestre_id: validarIdTrabajoRealizado(registro.semestre_id),

    concepto: validarConceptoEquipoDiseno(registro.concepto),

    monto_asignado: normalizarMontoEquipoDiseno(registro.monto_asignado),

    observacion: validarObservacionEquipoDiseno(registro.observacion),

    created_at: validarVersionTrabajo(registro.created_at),

    updated_at: validarVersionTrabajo(registro.updated_at),
  };
}

// =============================================
// NORMALIZAR TIPO DE OPERACION
// =============================================

function validarTipoOperacionHistorial(
  valor: string,
): TipoOperacionMontoEquipoDiseno {
  if (valor !== "creacion" && valor !== "ajuste") {
    throw new Error("HISTORIAL_MONTO_EQUIPO_INCONSISTENTE");
  }

  return valor;
}

// =============================================
// NORMALIZAR HISTORIAL
// =============================================

function normalizarRegistroHistorial(
  registro: HistorialMontoEquipoDisenoBD,
): HistorialMontoEquipoDiseno {
  const tipo = validarTipoOperacionHistorial(registro.tipo_operacion);

  const anterior =
    registro.monto_anterior === null
      ? null
      : normalizarMontoEquipoDiseno(registro.monto_anterior);

  const nuevo = normalizarMontoEquipoDiseno(registro.monto_nuevo);

  if (
    (tipo === "creacion" && anterior !== null) ||
    (tipo === "ajuste" && (anterior === null || anterior === nuevo))
  ) {
    throw new Error("HISTORIAL_MONTO_EQUIPO_INCONSISTENTE");
  }

  return {
    id: validarIdTrabajoRealizado(registro.id),

    monto_equipo_id: validarIdTrabajoRealizado(registro.monto_equipo_id),

    tipo_operacion: tipo,

    monto_anterior: anterior,

    monto_nuevo: nuevo,

    observacion: validarObservacionEquipoDiseno(registro.observacion),

    created_at: validarVersionTrabajo(registro.created_at),
  };
}

// =============================================
// LISTAR MONTOS REGISTRADOS
// =============================================

export async function listarMontosEquiposDiseno(): Promise<
  MontoEquipoDiseno[]
> {
  const registros = await consultarTabla<MontoEquipoDisenoBD>(
    "montos_equipos_diseno",
    COLUMNAS_MONTO,
  );

  return registros.map(normalizarRegistroMonto);
}

// =============================================
// OBTENER MONTO POR IDENTIFICADOR
// =============================================

export async function obtenerMontoEquipoDisenoPorId(
  montoEquipoId: string,
): Promise<MontoEquipoDiseno | null> {
  const id = validarIdTrabajoRealizado(montoEquipoId);

  const { data, error } = await supabase
    .from("montos_equipos_diseno")
    .select(COLUMNAS_MONTO)
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  if (!data) {
    return null;
  }

  return normalizarRegistroMonto(data as unknown as MontoEquipoDisenoBD);
}

// =============================================
// OBTENER SEMESTRE
// =============================================

async function obtenerSemestrePorId(
  semestreId: string,
): Promise<SemestreBD | null> {
  const { data, error } = await supabase
    .from("semestres")
    .select("id,codigo,inicio,fin")
    .eq("id", semestreId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return data as SemestreBD | null;
}

// =============================================
// CONSTRUIR RESUMEN SEMESTRAL
// =============================================

function construirResumenSemestral(
  semestre: SemestreBD,
  registros: readonly MontoEquipoDiseno[],
): EquiposDisenoSemestral {
  const extras = obtenerMontoEquipoPorConcepto(
    registros,
    semestre.id,
    "equipo_extras",
  );

  const externos = obtenerMontoEquipoPorConcepto(
    registros,
    semestre.id,
    "disenadores_externos",
  );

  const resultado = calcularMontosEquiposDiseno({
    equipo_extras: extras?.monto_asignado ?? null,

    disenadores_externos: externos?.monto_asignado ?? null,
  });

  return {
    semestre_id: semestre.id,

    semestre_codigo: semestre.codigo,

    inicio: semestre.inicio,

    fin: semestre.fin,

    ...resultado,

    registro_equipo_extras: extras,

    registro_disenadores_externos: externos,
  };
}

// =============================================
// LISTAR RESUMENES SEMESTRALES
// =============================================

export async function listarEquiposDisenoSemestrales(): Promise<
  EquiposDisenoSemestral[]
> {
  const [semestres, registros] = await Promise.all([
    consultarTabla<SemestreBD>("semestres", "id,codigo,inicio,fin"),

    listarMontosEquiposDiseno(),
  ]);

  const semestresIds = new Set(semestres.map((semestre) => semestre.id));

  for (const registro of registros) {
    if (!semestresIds.has(registro.semestre_id)) {
      throw new Error("MONTO_EQUIPO_DISENO_SEMESTRE_INCONSISTENTE");
    }
  }

  return semestres
    .map((semestre) => construirResumenSemestral(semestre, registros))
    .sort((a, b) => {
      const fecha = b.inicio.localeCompare(a.inicio);

      if (fecha !== 0) {
        return fecha;
      }

      return b.semestre_codigo.localeCompare(a.semestre_codigo);
    });
}

// =============================================
// CONSULTAR HISTORIAL ECONOMICO
// =============================================

export async function listarHistorialMontoEquipoDiseno(
  montoEquipoId: string,
): Promise<HistorialMontoEquipoDiseno[]> {
  const id = validarIdTrabajoRealizado(montoEquipoId);

  const registros: HistorialMontoEquipoDiseno[] = [];

  let inicio = 0;

  while (true) {
    const { data, error } = await supabase
      .from("montos_equipos_diseno_historial")
      .select(COLUMNAS_HISTORIAL)
      .eq("monto_equipo_id", id)
      .order("created_at", {
        ascending: true,
      })
      .order("id", {
        ascending: true,
      })
      .range(inicio, inicio + TAMANO_PAGINA - 1);

    if (error) {
      throw new Error(error.message);
    }

    const pagina = (data ?? []) as unknown as HistorialMontoEquipoDisenoBD[];

    registros.push(...pagina.map(normalizarRegistroHistorial));

    if (pagina.length < TAMANO_PAGINA) {
      break;
    }

    inicio += TAMANO_PAGINA;
  }

  return registros;
}

// =============================================
// VERIFICAR INTEGRIDAD DEL HISTORIAL
// =============================================

function verificarHistorialMontoEquipo(
  monto: MontoEquipoDiseno,
  historial: readonly HistorialMontoEquipoDiseno[],
): void {
  if (historial.length === 0) {
    throw new Error("HISTORIAL_MONTO_EQUIPO_INCONSISTENTE");
  }

  let importeAnterior: string | null = null;

  for (let i = 0; i < historial.length; i++) {
    const registro = historial[i];

    const tipoEsperado = i === 0 ? "creacion" : "ajuste";

    if (
      registro.monto_equipo_id !== monto.id ||
      registro.tipo_operacion !== tipoEsperado ||
      registro.monto_anterior !== importeAnterior
    ) {
      throw new Error("HISTORIAL_MONTO_EQUIPO_INCONSISTENTE");
    }

    importeAnterior = registro.monto_nuevo;
  }

  if (importeAnterior !== monto.monto_asignado) {
    throw new Error("HISTORIAL_MONTO_EQUIPO_INCONSISTENTE");
  }

  const ultimo = historial[historial.length - 1];

  if (ultimo.observacion !== monto.observacion) {
    throw new Error("HISTORIAL_MONTO_EQUIPO_INCONSISTENTE");
  }
}

// =============================================
// OBTENER DETALLE ECONOMICO
// =============================================

export async function obtenerDetalleMontoEquipoDiseno(
  montoEquipoId: string,
): Promise<DetalleMontoEquipoDiseno | null> {
  const monto = await obtenerMontoEquipoDisenoPorId(montoEquipoId);

  if (!monto) {
    return null;
  }

  const [semestre, historial] = await Promise.all([
    obtenerSemestrePorId(monto.semestre_id),

    listarHistorialMontoEquipoDiseno(monto.id),
  ]);

  if (!semestre) {
    throw new Error("SEMESTRE_NO_ENCONTRADO");
  }

  // Comprobar si el registro cambio durante
  // las consultas independientes.

  const montoActual = await obtenerMontoEquipoDisenoPorId(monto.id);

  if (!montoActual || montoActual.updated_at !== monto.updated_at) {
    throw new Error("DETALLE_MONTO_EQUIPO_DESACTUALIZADO");
  }

  verificarHistorialMontoEquipo(montoActual, historial);

  return {
    ...montoActual,

    semestre_codigo: semestre.codigo,

    historial: [...historial].reverse(),
  };
}

// =============================================
// CREAR MONTO ASIGNADO
// =============================================

export async function crearMontoEquipoDiseno(
  entrada: CrearMontoEquipoDisenoInput,
): Promise<MontoEquipoDiseno> {
  const datos = validarCrearMontoEquipoDisenoInput(entrada);

  const { data, error } = await supabase.rpc(
    "crear_monto_equipo_diseno_transaccional",
    {
      p_semestre_id: datos.semestre_id,

      p_concepto: datos.concepto,

      p_monto_asignado: datos.monto_asignado,

      p_observacion: datos.observacion,
    },
  );

  if (error) {
    throw new Error(error.message);
  }

  const id = validarIdTrabajoRealizado(data);

  const monto = await obtenerMontoEquipoDisenoPorId(id);

  if (!monto) {
    throw new Error("REGISTRO_MONTO_EQUIPO_NO_CONFIRMADO");
  }

  return monto;
}

// =============================================
// ACTUALIZAR MONTO ASIGNADO
// =============================================

export async function actualizarMontoEquipoDiseno(
  entrada: ActualizarMontoEquipoDisenoInput,
): Promise<MontoEquipoDiseno> {
  const datos = validarActualizarMontoEquipoDisenoInput(entrada);

  const { data, error } = await supabase.rpc(
    "actualizar_monto_equipo_diseno_transaccional",
    {
      p_monto_equipo_id: datos.monto_equipo_id,

      p_updated_at_esperado: datos.updated_at_esperado,

      p_monto_asignado: datos.monto_asignado,

      p_observacion: datos.observacion,
    },
  );

  if (error) {
    throw new Error(error.message);
  }

  const id = validarIdTrabajoRealizado(data);

  if (id !== datos.monto_equipo_id) {
    throw new Error("REGISTRO_MONTO_EQUIPO_NO_CONFIRMADO");
  }

  const monto = await obtenerMontoEquipoDisenoPorId(id);

  if (!monto) {
    throw new Error("REGISTRO_MONTO_EQUIPO_NO_CONFIRMADO");
  }

  return monto;
}
