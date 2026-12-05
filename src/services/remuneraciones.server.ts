import { supabase } from "../lib/supabase.server";

import {
  listarTrabajosRealizados,
  obtenerDetalleTrabajoAsignacion,
} from "./trabajos-realizados.server";

import type {
  AsignacionTrabajoDetalle,
  TrabajoRealizadoDetalle,
} from "../types/trabajo-realizado";

import type {
  Remuneracion,
  RemuneracionResumen,
  RemuneracionDetalle,
  HistorialRemuneracion,
  DatosHistorialRemuneracion,
  CrearRemuneracionInput,
  ActualizarRemuneracionInput,
  ActualizarEstadoRemuneracionInput,
} from "../types/remuneracion";

import { solesACentimos, centimosASolesTexto } from "../utils/moneda";

import {
  validarModalidadCalculo,
  validarEstadoAdministrativo,
  validarMontoBase,
  validarMontoRemuneracion,
  validarMontoDesembolsado,
  validarPorcentajeDescuento,
  calcularRemuneracion,
  calcularSaldoPendienteRemuneracion,
  obtenerEstadoPagoRemuneracion,
  validarCrearRemuneracionInput,
  validarActualizarRemuneracionInput,
  validarActualizarEstadoRemuneracionInput,
} from "../utils/remuneraciones";

import { validarIdTrabajoRealizado } from "../utils/trabajos-realizados";

// =============================================
// CONSTANTES
// =============================================

const TAMANO_PAGINA = 200;

const TAMANO_LOTE = 100;

const COLUMNAS_REMUNERACION = `
    id,
    trabajo_id,
    monto_base,
    monto,
    monto_descuento,
    monto_desembolsado,
    modalidad_calculo,
    porcentaje_descuento,
    justificacion_ajuste,
    estado_administrativo,
    observacion,
    created_at,
    updated_at
`;

// =============================================
// TIPOS INTERNOS
// =============================================

interface RemuneracionBD {
  id: string;
  trabajo_id: string;

  monto_base: string | number;
  monto: string | number;
  monto_descuento: string | number;
  monto_desembolsado: string | number;

  modalidad_calculo: string;
  porcentaje_descuento: string | number | null;
  justificacion_ajuste: string | null;

  estado_administrativo: string;
  observacion: string | null;

  created_at: string;
  updated_at: string;
}

interface DatosHistorialBD {
  monto_base: string | number;
  monto: string | number;
  monto_descuento: string | number;

  modalidad_calculo: string;
  porcentaje_descuento: string | number | null;
  justificacion_ajuste: string | null;
}

interface HistorialRemuneracionBD {
  id: string;
  remuneracion_id: string;

  tipo_operacion: "creacion" | "ajuste";

  datos_anteriores: DatosHistorialBD | null;

  datos_nuevos: DatosHistorialBD;

  created_at: string;
}

// =============================================
// MANEJO DE ERRORES
// =============================================

function lanzarErrorSupabase(error: { message: string; code?: string }): never {
  if (error.code === "23505") {
    throw new Error("REMUNERACION_YA_REGISTRADA");
  }

  throw new Error(error.message);
}

// =============================================
// NORMALIZAR IMPORTES
// =============================================

function normalizarImporte(importe: string | number): string {
  return centimosASolesTexto(solesACentimos(importe));
}

function normalizarPorcentaje(
  porcentaje: string | number | null,
): number | null {
  if (porcentaje === null) {
    return null;
  }

  return validarPorcentajeDescuento(Number(porcentaje));
}

// =============================================
// NORMALIZAR REMUNERACION
// =============================================

function normalizarRemuneracion(registro: RemuneracionBD): Remuneracion {
  const montoBase = validarMontoBase(registro.monto_base);

  const montoFinal = validarMontoRemuneracion(registro.monto);

  const montoDesembolsado = validarMontoDesembolsado(
    registro.monto_desembolsado,
  );

  const montoDescuento = solesACentimos(registro.monto_descuento);

  const modalidad = validarModalidadCalculo(registro.modalidad_calculo);

  const porcentaje = normalizarPorcentaje(registro.porcentaje_descuento);

  if (
    montoFinal > montoBase ||
    montoDescuento < 0n ||
    montoBase - montoFinal !== montoDescuento ||
    montoDesembolsado > montoFinal
  ) {
    throw new Error("IMPORTES_REMUNERACION_INCONSISTENTES");
  }

  const resultado = calcularRemuneracion({
    monto_base: centimosASolesTexto(montoBase),

    modalidad_calculo: modalidad,

    porcentaje_descuento: porcentaje,

    monto_personalizado:
      modalidad === "personalizado" ? centimosASolesTexto(montoFinal) : null,

    justificacion_ajuste: registro.justificacion_ajuste,

    monto_desembolsado: centimosASolesTexto(montoDesembolsado),
  });

  if (
    solesACentimos(resultado.monto_final) !== montoFinal ||
    solesACentimos(resultado.monto_descuento) !== montoDescuento ||
    resultado.porcentaje_descuento !== porcentaje
  ) {
    throw new Error("CALCULO_REMUNERACION_INCONSISTENTE");
  }

  return {
    id: registro.id,

    trabajo_id: registro.trabajo_id,

    monto_base: centimosASolesTexto(montoBase),

    monto: centimosASolesTexto(montoFinal),

    monto_descuento: centimosASolesTexto(montoDescuento),

    monto_desembolsado: centimosASolesTexto(montoDesembolsado),

    modalidad_calculo: modalidad,

    porcentaje_descuento: porcentaje,

    justificacion_ajuste: registro.justificacion_ajuste,

    estado_administrativo: validarEstadoAdministrativo(
      registro.estado_administrativo,
    ),

    observacion: registro.observacion,

    created_at: registro.created_at,

    updated_at: registro.updated_at,
  };
}

// =============================================
// NORMALIZAR HISTORIAL
// =============================================

function normalizarDatosHistorial(
  datos: DatosHistorialBD,
): DatosHistorialRemuneracion {
  return {
    monto_base: normalizarImporte(datos.monto_base),

    monto: normalizarImporte(datos.monto),

    monto_descuento: normalizarImporte(datos.monto_descuento),

    modalidad_calculo: validarModalidadCalculo(datos.modalidad_calculo),

    porcentaje_descuento: normalizarPorcentaje(datos.porcentaje_descuento),

    justificacion_ajuste: datos.justificacion_ajuste,
  };
}

function normalizarHistorial(
  registro: HistorialRemuneracionBD,
): HistorialRemuneracion {
  return {
    id: registro.id,

    remuneracion_id: registro.remuneracion_id,

    tipo_operacion: registro.tipo_operacion,

    datos_anteriores: registro.datos_anteriores
      ? normalizarDatosHistorial(registro.datos_anteriores)
      : null,

    datos_nuevos: normalizarDatosHistorial(registro.datos_nuevos),

    created_at: registro.created_at,
  };
}

// =============================================
// OBTENER REMUNERACIONES POR LOTES
// =============================================

async function obtenerRemuneracionesPorTrabajos(
  trabajoIds: string[],
): Promise<Map<string, Remuneracion>> {
  const idsUnicos = [...new Set(trabajoIds)];

  const resultado = new Map<string, Remuneracion>();

  for (let inicio = 0; inicio < idsUnicos.length; inicio += TAMANO_LOTE) {
    const lote = idsUnicos.slice(inicio, inicio + TAMANO_LOTE);

    const { data, error } = await supabase

      .from("remuneraciones")

      .select(COLUMNAS_REMUNERACION)

      .in("trabajo_id", lote);

    if (error) {
      lanzarErrorSupabase(error);
    }

    for (const registro of (data ?? []) as RemuneracionBD[]) {
      const remuneracion = normalizarRemuneracion(registro);

      if (resultado.has(remuneracion.trabajo_id)) {
        throw new Error("REMUNERACION_DUPLICADA");
      }

      resultado.set(
        remuneracion.trabajo_id,

        remuneracion,
      );
    }
  }

  return resultado;
}

// =============================================
// OBTENER REMUNERACION POR ID
// =============================================

export async function obtenerRemuneracionPorId(
  id: string,
): Promise<Remuneracion | null> {
  const remuneracionId = validarIdTrabajoRealizado(id);

  const { data, error } = await supabase

    .from("remuneraciones")

    .select(COLUMNAS_REMUNERACION)

    .eq("id", remuneracionId)

    .maybeSingle();

  if (error) {
    lanzarErrorSupabase(error);
  }

  if (!data) {
    return null;
  }

  return normalizarRemuneracion(data as RemuneracionBD);
}

// =============================================
// OBTENER REMUNERACION POR TRABAJO
// =============================================

export async function obtenerRemuneracionPorTrabajo(
  trabajoId: string,
): Promise<Remuneracion | null> {
  const id = validarIdTrabajoRealizado(trabajoId);

  const remuneraciones = await obtenerRemuneracionesPorTrabajos([id]);

  return remuneraciones.get(id) ?? null;
}

// =============================================
// CONSULTAR HISTORIAL
// =============================================

export async function listarHistorialRemuneracion(
  remuneracionId: string,
): Promise<HistorialRemuneracion[]> {
  const id = validarIdTrabajoRealizado(remuneracionId);

  const resultado: HistorialRemuneracion[] = [];

  let inicio = 0;

  while (true) {
    const { data, error } = await supabase

      .from("remuneraciones_historial")

      .select(
        `
                id,
                remuneracion_id,
                tipo_operacion,
                datos_anteriores,
                datos_nuevos,
                created_at
            `,
      )

      .eq("remuneracion_id", id)

      .order("created_at", {
        ascending: false,
      })

      .order("id", {
        ascending: false,
      })

      .range(inicio, inicio + TAMANO_PAGINA - 1);

    if (error) {
      lanzarErrorSupabase(error);
    }

    const registros = (data ?? []) as HistorialRemuneracionBD[];

    for (const registro of registros) {
      resultado.push(normalizarHistorial(registro));
    }

    if (registros.length < TAMANO_PAGINA) {
      break;
    }

    inicio += TAMANO_PAGINA;
  }

  return resultado;
}

// =============================================
// CONSTRUIR RESUMEN POR TRABAJO
// =============================================

function construirResumenRemuneracion(
  asignacion: AsignacionTrabajoDetalle,

  trabajo: TrabajoRealizadoDetalle,

  remuneracion: Remuneracion | null,
): RemuneracionResumen {
  const baseTrabajo = normalizarImporte(trabajo.remuneracion_base);

  if (
    remuneracion &&
    solesACentimos(remuneracion.monto_base) !== solesACentimos(baseTrabajo)
  ) {
    throw new Error("MONTO_BASE_HISTORICO_INCONSISTENTE");
  }

  return {
    trabajo_id: trabajo.id,

    trabajo_updated_at: trabajo.updated_at,

    asignacion_id: asignacion.asignacion_id,

    componente_id: trabajo.componente_id,

    semestre_id: asignacion.semestre_id,

    semestre_codigo: asignacion.semestre_codigo,

    facultad_id: asignacion.facultad_id,

    facultad_nombre: asignacion.facultad_nombre,

    escuela_id: asignacion.escuela_id,

    escuela_nombre: asignacion.escuela_nombre,

    curso_id: asignacion.curso_id,

    curso_semestre_id: asignacion.curso_semestre_id,

    curso_nombre: asignacion.curso_nombre,

    ciclo: asignacion.ciclo,

    creditos: asignacion.creditos,

    docente_id: asignacion.docente_id,

    docente_nombre: asignacion.docente_nombre,

    responsabilidad_id: asignacion.responsabilidad_id,

    responsabilidad_nombre: asignacion.responsabilidad_nombre,

    cantidad_realizada: trabajo.cantidad,

    horas_registradas: trabajo.horas,

    monto_unitario: normalizarImporte(trabajo.monto_unitario),

    monto_base: remuneracion?.monto_base ?? baseTrabajo,

    remuneracion_id: remuneracion?.id ?? null,

    monto_descuento: remuneracion?.monto_descuento ?? null,

    monto_final: remuneracion?.monto ?? null,

    monto_desembolsado: remuneracion?.monto_desembolsado ?? "0.00",

    saldo_pendiente: remuneracion
      ? calcularSaldoPendienteRemuneracion(
          remuneracion.monto,

          remuneracion.monto_desembolsado,
        )
      : null,

    modalidad_calculo: remuneracion?.modalidad_calculo ?? null,

    estado_administrativo: remuneracion?.estado_administrativo ?? null,

    estado_registro: remuneracion ? "registrada" : "sin_remuneracion",

    estado_pago: remuneracion
      ? obtenerEstadoPagoRemuneracion(
          remuneracion.monto,

          remuneracion.monto_desembolsado,
        )
      : null,
  };
}

// =============================================
// LISTAR TODAS LAS REMUNERACIONES
// =============================================

export async function listarRemuneraciones(): Promise<RemuneracionResumen[]> {
  const asignaciones = await listarTrabajosRealizados();

  // Solo consultar asignaciones que tienen
  // trabajos efectivamente registrados.

  const asignacionesConTrabajos = asignaciones.filter(
    (asignacion) => asignacion.total_trabajos > 0,
  );

  const detalles: AsignacionTrabajoDetalle[] = [];

  // Consultar detalles en grupos reducidos
  // para evitar solicitudes simultaneas excesivas.

  const tamanoGrupo = 5;

  for (
    let inicio = 0;
    inicio < asignacionesConTrabajos.length;
    inicio += tamanoGrupo
  ) {
    const grupo = asignacionesConTrabajos.slice(
      inicio,

      inicio + tamanoGrupo,
    );

    const resultados = await Promise.all(
      grupo.map((asignacion) =>
        obtenerDetalleTrabajoAsignacion(asignacion.asignacion_id),
      ),
    );

    for (const detalle of resultados) {
      if (!detalle) {
        throw new Error("DETALLE_TRABAJO_NO_ENCONTRADO");
      }

      detalles.push(detalle);
    }
  }

  // Obtener identificadores de trabajos.

  const trabajoIds = detalles.flatMap((detalle) =>
    detalle.trabajos.map((trabajo) => trabajo.id),
  );

  // Consultar remuneraciones existentes.

  const remuneraciones = await obtenerRemuneracionesPorTrabajos(trabajoIds);

  // Consolidar informacion academica
  // y economica.

  const resultado: RemuneracionResumen[] = [];

  for (const asignacion of detalles) {
    for (const trabajo of asignacion.trabajos) {
      const remuneracion = remuneraciones.get(trabajo.id) ?? null;

      resultado.push(
        construirResumenRemuneracion(
          asignacion,

          trabajo,

          remuneracion,
        ),
      );
    }
  }

  return resultado;
}

// =============================================
// CONSULTAR DETALLE POR TRABAJO
// =============================================

export async function obtenerDetalleRemuneracion(
  trabajoId: string,
): Promise<RemuneracionDetalle | null> {
  const id = validarIdTrabajoRealizado(trabajoId);

  const { data, error } = await supabase

    .from("trabajos_realizados")

    .select("id, asignacion_id")

    .eq("id", id)

    .maybeSingle();

  if (error) {
    lanzarErrorSupabase(error);
  }

  if (!data) {
    return null;
  }

  const asignacion = await obtenerDetalleTrabajoAsignacion(data.asignacion_id);

  if (!asignacion) {
    throw new Error("ASIGNACION_TRABAJO_NO_ENCONTRADA");
  }

  const trabajo = asignacion.trabajos.find((registro) => registro.id === id);

  if (!trabajo) {
    throw new Error("TRABAJO_NO_ENCONTRADO");
  }

  const remuneracion = await obtenerRemuneracionPorTrabajo(id);

  const historial = remuneracion
    ? await listarHistorialRemuneracion(remuneracion.id)
    : [];

  return {
    ...construirResumenRemuneracion(
      asignacion,

      trabajo,

      remuneracion,
    ),

    remuneracion,

    historial,
  };
}

// =============================================
// REGISTRAR REMUNERACION
// =============================================

export async function crearRemuneracion(
  entrada: CrearRemuneracionInput,
): Promise<Remuneracion> {
  const datos = validarCrearRemuneracionInput(entrada);

  const { data, error } = await supabase.rpc(
    "crear_remuneracion_transaccional",

    {
      p_trabajo_id: datos.trabajo_id,

      p_trabajo_updated_at_esperado: datos.trabajo_updated_at_esperado,

      p_modalidad_calculo: datos.modalidad_calculo,

      p_porcentaje_descuento: datos.porcentaje_descuento,

      p_monto_personalizado: datos.monto_personalizado,

      p_justificacion_ajuste: datos.justificacion_ajuste,

      p_observacion: datos.observacion,
    },
  );

  if (error) {
    lanzarErrorSupabase(error);
  }

  const id = validarIdTrabajoRealizado(data);

  const remuneracion = await obtenerRemuneracionPorId(id);

  if (!remuneracion) {
    throw new Error("REMUNERACION_REGISTRADA_NO_ENCONTRADA");
  }

  return remuneracion;
}

// =============================================
// ACTUALIZAR AJUSTE ECONOMICO
// =============================================

export async function actualizarRemuneracion(
  entrada: ActualizarRemuneracionInput,
): Promise<Remuneracion> {
  const datos = validarActualizarRemuneracionInput(entrada);

  const { data, error } = await supabase.rpc(
    "actualizar_remuneracion_transaccional",

    {
      p_remuneracion_id: datos.id,

      p_updated_at_esperado: datos.updated_at_esperado,

      p_modalidad_calculo: datos.modalidad_calculo,

      p_porcentaje_descuento: datos.porcentaje_descuento,

      p_monto_personalizado: datos.monto_personalizado,

      p_justificacion_ajuste: datos.justificacion_ajuste,

      p_observacion: datos.observacion,
    },
  );

  if (error) {
    lanzarErrorSupabase(error);
  }

  const id = validarIdTrabajoRealizado(data);

  const remuneracion = await obtenerRemuneracionPorId(id);

  if (!remuneracion) {
    throw new Error("REMUNERACION_ACTUALIZADA_NO_ENCONTRADA");
  }

  return remuneracion;
}

// =============================================
// ACTUALIZAR ESTADO ADMINISTRATIVO
// =============================================

export async function actualizarEstadoRemuneracion(
  entrada: ActualizarEstadoRemuneracionInput,
): Promise<Remuneracion> {
  const datos = validarActualizarEstadoRemuneracionInput(entrada);

  const { data, error } = await supabase.rpc(
    "actualizar_estado_remuneracion_transaccional",

    {
      p_remuneracion_id: datos.id,

      p_updated_at_esperado: datos.updated_at_esperado,

      p_estado_administrativo: datos.estado_administrativo,
    },
  );

  if (error) {
    lanzarErrorSupabase(error);
  }

  const id = validarIdTrabajoRealizado(data);

  const remuneracion = await obtenerRemuneracionPorId(id);

  if (!remuneracion) {
    throw new Error("REMUNERACION_ACTUALIZADA_NO_ENCONTRADA");
  }

  return remuneracion;
}
