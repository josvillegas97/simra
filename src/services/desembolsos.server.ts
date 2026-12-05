import { supabase } from "../lib/supabase.server";

import {
  obtenerRemuneracionPorId,
  obtenerDetalleRemuneracion,
} from "./remuneraciones.server";

import type {
  Desembolso,
  DetalleDesembolsos,
  RegistrarDesembolsoInput,
} from "../types/desembolso";

import {
  validarRegistrarDesembolsoInput,
  validarMontoDesembolso,
  verificarHistorialDesembolsos,
} from "../utils/desembolsos";

import { centimosASolesTexto } from "../utils/moneda";

import { validarIdTrabajoRealizado } from "../utils/trabajos-realizados";

// =============================================
// CONFIGURACION
// =============================================

const TAMANO_PAGINA = 200;

const COLUMNAS_DESEMBOLSO = `
    id,
    remuneracion_id,
    operacion_id,
    fecha,
    monto,
    referencia,
    observacion,
    created_at,
    updated_at
`;

// =============================================
// TIPOS INTERNOS
// =============================================

interface DesembolsoBD {
  id: string;
  remuneracion_id: string;
  operacion_id: string;

  fecha: string;
  monto: string | number;

  referencia: string | null;
  observacion: string | null;

  created_at: string;
  updated_at: string;
}

// =============================================
// NORMALIZAR REGISTRO
// =============================================

function normalizarDesembolso(registro: DesembolsoBD): Desembolso {
  return {
    id: registro.id,

    remuneracion_id: registro.remuneracion_id,

    operacion_id: registro.operacion_id,

    fecha: registro.fecha,

    monto: centimosASolesTexto(validarMontoDesembolso(registro.monto)),

    referencia: registro.referencia,

    observacion: registro.observacion,

    created_at: registro.created_at,

    updated_at: registro.updated_at,
  };
}

// =============================================
// CONSULTAR DESEMBOLSO POR ID
// =============================================

export async function obtenerDesembolsoPorId(
  desembolsoId: string,
): Promise<Desembolso | null> {
  const id = validarIdTrabajoRealizado(desembolsoId);

  const { data, error } = await supabase

    .from("desembolsos")

    .select(COLUMNAS_DESEMBOLSO)

    .eq("id", id)

    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  if (!data) {
    return null;
  }

  return normalizarDesembolso(data as DesembolsoBD);
}

// =============================================
// CONSULTAR DESEMBOLSO POR OPERACION
// =============================================

export async function obtenerDesembolsoPorOperacion(
  operacionId: string,
): Promise<Desembolso | null> {
  const id = validarIdTrabajoRealizado(operacionId);

  const { data, error } = await supabase

    .from("desembolsos")

    .select(COLUMNAS_DESEMBOLSO)

    .eq("operacion_id", id)

    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  if (!data) {
    return null;
  }

  return normalizarDesembolso(data as DesembolsoBD);
}

// =============================================
// LISTAR HISTORIAL DE DESEMBOLSOS
// =============================================

export async function listarDesembolsos(
  remuneracionId: string,
): Promise<Desembolso[]> {
  const id = validarIdTrabajoRealizado(remuneracionId);

  const resultado: Desembolso[] = [];

  let inicio = 0;

  while (true) {
    const { data, error } = await supabase

      .from("desembolsos")

      .select(COLUMNAS_DESEMBOLSO)

      .eq("remuneracion_id", id)

      .order("fecha", {
        ascending: false,
      })

      .order("created_at", {
        ascending: false,
      })

      .order("id", {
        ascending: false,
      })

      .range(inicio, inicio + TAMANO_PAGINA - 1);

    if (error) {
      throw new Error(error.message);
    }

    const registros = (data ?? []) as DesembolsoBD[];

    for (const registro of registros) {
      resultado.push(normalizarDesembolso(registro));
    }

    if (registros.length < TAMANO_PAGINA) {
      break;
    }

    inicio += TAMANO_PAGINA;
  }

  return resultado;
}

// =============================================
// CONSULTAR DETALLE ECONOMICO Y PAGOS
// =============================================

export async function obtenerDetalleDesembolsos(
  remuneracionId: string,
): Promise<DetalleDesembolsos | null> {
  const id = validarIdTrabajoRealizado(remuneracionId);

  // Repetir la lectura una vez si hubo
  // modificaciones durante la consulta.

  for (let intento = 0; intento < 2; intento++) {
    const remuneracionInicial = await obtenerRemuneracionPorId(id);

    if (!remuneracionInicial) {
      return null;
    }

    const detalle = await obtenerDetalleRemuneracion(
      remuneracionInicial.trabajo_id,
    );

    if (!detalle || !detalle.remuneracion || detalle.remuneracion.id !== id) {
      throw new Error("REMUNERACION_NO_ENCONTRADA");
    }

    const desembolsos = await listarDesembolsos(id);

    // Comprobar si la remuneracion cambio
    // durante la lectura del historial.

    const remuneracionActual = await obtenerRemuneracionPorId(id);

    if (!remuneracionActual) {
      return null;
    }

    if (
      remuneracionInicial.updated_at !== remuneracionActual.updated_at ||
      detalle.remuneracion.updated_at !== remuneracionActual.updated_at
    ) {
      continue;
    }

    // Verificar consistencia financiera.

    verificarHistorialDesembolsos(
      desembolsos,

      remuneracionActual.monto_desembolsado,
    );

    // No enviar el historial de ajustes
    // economicos al modal de pagos.

    const {
      historial: _historial,

      ...resumen
    } = detalle;

    return {
      ...resumen,

      remuneracion: remuneracionActual,

      desembolsos,

      total_desembolsos: desembolsos.length,
    };
  }

  throw new Error("DETALLE_DESEMBOLSOS_DESACTUALIZADO");
}

// =============================================
// REGISTRAR DESEMBOLSO
// =============================================

export async function registrarDesembolso(
  entrada: RegistrarDesembolsoInput,
): Promise<Desembolso> {
  const datos = validarRegistrarDesembolsoInput(entrada);

  // Supabase valida el saldo, la version
  // y la identidad de la operacion.

  const { data, error } = await supabase.rpc(
    "registrar_desembolso_transaccional",

    {
      p_remuneracion_id: datos.remuneracion_id,

      p_updated_at_esperado: datos.updated_at_esperado,

      p_operacion_id: datos.operacion_id,

      p_fecha: datos.fecha,

      p_monto: datos.monto,

      p_referencia: datos.referencia,

      p_observacion: datos.observacion,
    },
  );

  if (error) {
    throw new Error(error.message);
  }

  const id = validarIdTrabajoRealizado(data);

  const desembolso = await obtenerDesembolsoPorId(id);

  if (!desembolso) {
    throw new Error("DESEMBOLSO_REGISTRADO_NO_ENCONTRADO");
  }

  return desembolso;
}
