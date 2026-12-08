import { supabase } from "../lib/supabase.server";

import type {
  Presupuesto,
  PresupuestoHistorial,
  PresupuestoSemestral,
  PresupuestoAnual,
  PresupuestoDetalle,
  CrearPresupuestoInput,
  ActualizarPresupuestoInput,
} from "../types/presupuesto";

import {
  validarMontoPresupuesto,
  validarImportePresupuestario,
  validarCrearPresupuestoInput,
  validarActualizarPresupuestoInput,
  calcularPresupuesto,
  calcularPresupuestoAnual,
  obtenerAnioSemestre,
} from "../utils/presupuestos";

import { centimosASolesTexto } from "../utils/moneda";

import { validarIdTrabajoRealizado } from "../utils/trabajos-realizados";

import { listarMontosEquiposDiseno } from "./montos-equipos-diseno.server";

import { consolidarMontosEquiposDiseno } from "../utils/montos-equipos-diseno";

// =============================================
// CONFIGURACION
// =============================================

const TAMANO_PAGINA = 500;

const COLUMNAS_PRESUPUESTO = `
    id,
    semestre_id,
    monto_asignado,
    observacion,
    created_at,
    updated_at
`;

// =============================================
// TIPOS INTERNOS
// =============================================

interface PresupuestoBD {
  id: string;
  semestre_id: string;
  monto_asignado: string | number;
  observacion: string | null;
  created_at: string;
  updated_at: string;
}

interface PresupuestoHistorialBD {
  id: string;
  presupuesto_id: string;
  tipo_operacion: "creacion" | "ajuste";
  monto_anterior: string | number | null;
  monto_nuevo: string | number;
  observacion: string | null;
  created_at: string;
}

interface SemestreBD {
  id: string;
  codigo: string;
  inicio: string;
  fin: string;
}

interface CursoSemestreBD {
  id: string;
  semestre_id: string;
}

interface ComponenteCursoBD {
  id: string;
  curso_semestre_id: string;
  cantidad: string | number;
  monto_unitario: string | number;
}

interface TrabajoRealizadoBD {
  id: string;
  componente_id: string;
}

interface RemuneracionBD {
  id: string;
  trabajo_id: string;
  monto: string | number;
  monto_desembolsado: string | number;
}

interface PagoAsesorBD {
  id: string;
  semestre_id: string;
  monto_total: string | number;
  monto_desembolsado: string | number;
}

interface AcumuladoEconomico {
  costo_materiales: bigint;
  pago_docentes: bigint;
  desembolsado_docentes: bigint;
  pago_asesores: bigint;
  desembolsado_asesores: bigint;
}

// =============================================
// NORMALIZAR PRESUPUESTO
// =============================================

function normalizarPresupuesto(registro: PresupuestoBD): Presupuesto {
  return {
    id: registro.id,

    semestre_id: registro.semestre_id,

    monto_asignado: centimosASolesTexto(
      validarMontoPresupuesto(registro.monto_asignado),
    ),

    observacion: registro.observacion,

    created_at: registro.created_at,

    updated_at: registro.updated_at,
  };
}

// =============================================
// NORMALIZAR HISTORIAL
// =============================================

function normalizarHistorialPresupuesto(
  registro: PresupuestoHistorialBD,
): PresupuestoHistorial {
  return {
    id: registro.id,

    presupuesto_id: registro.presupuesto_id,

    tipo_operacion: registro.tipo_operacion,

    monto_anterior:
      registro.monto_anterior === null
        ? null
        : centimosASolesTexto(validarMontoPresupuesto(registro.monto_anterior)),

    monto_nuevo: centimosASolesTexto(
      validarMontoPresupuesto(registro.monto_nuevo),
    ),

    observacion: registro.observacion,

    created_at: registro.created_at,
  };
}

// =============================================
// CONSULTA PAGINADA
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
      throw new Error(error.message);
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
// OBTENER PRESUPUESTO POR ID
// =============================================

export async function obtenerPresupuestoPorId(
  presupuestoId: string,
): Promise<Presupuesto | null> {
  const id = validarIdTrabajoRealizado(presupuestoId);

  const { data, error } = await supabase

    .from("presupuestos")

    .select(COLUMNAS_PRESUPUESTO)

    .eq("id", id)

    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  if (!data) {
    return null;
  }

  return normalizarPresupuesto(data as PresupuestoBD);
}

// =============================================
// OBTENER PRESUPUESTO POR SEMESTRE
// =============================================

export async function obtenerPresupuestoPorSemestre(
  semestreId: string,
): Promise<Presupuesto | null> {
  const id = validarIdTrabajoRealizado(semestreId);

  const { data, error } = await supabase

    .from("presupuestos")

    .select(COLUMNAS_PRESUPUESTO)

    .eq("semestre_id", id)

    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  if (!data) {
    return null;
  }

  return normalizarPresupuesto(data as PresupuestoBD);
}

// =============================================
// LISTAR HISTORIAL PRESUPUESTARIO
// =============================================

export async function listarHistorialPresupuesto(
  presupuestoId: string,
): Promise<PresupuestoHistorial[]> {
  const id = validarIdTrabajoRealizado(presupuestoId);

  const resultado: PresupuestoHistorial[] = [];

  let inicio = 0;

  while (true) {
    const { data, error } = await supabase

      .from("presupuestos_historial")

      .select(
        `
                id,
                presupuesto_id,
                tipo_operacion,
                monto_anterior,
                monto_nuevo,
                observacion,
                created_at
            `,
      )

      .eq("presupuesto_id", id)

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

    const registros = (data ?? []) as PresupuestoHistorialBD[];

    resultado.push(...registros.map(normalizarHistorialPresupuesto));

    if (registros.length < TAMANO_PAGINA) {
      break;
    }

    inicio += TAMANO_PAGINA;
  }

  return resultado;
}

// =============================================
// VALIDAR CANTIDAD DE COMPONENTES
// =============================================

function convertirCantidadComponente(valor: string | number): bigint {
  const texto = String(valor);

  if (!/^\d+(?:\.0+)?$/.test(texto)) {
    throw new Error("CANTIDAD_COMPONENTE_INCONSISTENTE");
  }

  const cantidad = BigInt(texto.split(".")[0]);

  if (cantidad <= 0n) {
    throw new Error("CANTIDAD_COMPONENTE_INCONSISTENTE");
  }

  return cantidad;
}

// =============================================
// LISTAR PRESUPUESTOS SEMESTRALES
// =============================================

export async function listarPresupuestosSemestrales(): Promise<
  PresupuestoSemestral[]
> {
  // Obtener solamente las columnas necesarias.

  const [
    semestres,
    presupuestosBD,
    cursosSemestre,
    componentes,
    trabajos,
    remuneraciones,
    pagosAsesores,
    montosEquiposDiseno,
  ] = await Promise.all([
    consultarTabla<SemestreBD>("semestres", "id,codigo,inicio,fin"),

    consultarTabla<PresupuestoBD>("presupuestos", COLUMNAS_PRESUPUESTO),

    consultarTabla<CursoSemestreBD>("cursos_semestre", "id,semestre_id"),

    consultarTabla<ComponenteCursoBD>(
      "componentes_curso",
      "id,curso_semestre_id,cantidad,monto_unitario",
    ),

    consultarTabla<TrabajoRealizadoBD>(
      "trabajos_realizados",
      "id,componente_id",
    ),

    consultarTabla<RemuneracionBD>(
      "remuneraciones",
      "id,trabajo_id,monto,monto_desembolsado",
    ),

    consultarTabla<PagoAsesorBD>(
      "pagos_asesores",
      "id,semestre_id,monto_total,monto_desembolsado",
    ),

    listarMontosEquiposDiseno(),
  ]);

  // =========================================
  // MAPAS DE RELACIONES
  // =========================================

  const presupuestos = new Map<string, Presupuesto>();

  for (const registro of presupuestosBD) {
    const presupuesto = normalizarPresupuesto(registro);

    presupuestos.set(presupuesto.semestre_id, presupuesto);
  }

  const semestrePorCurso = new Map(
    cursosSemestre.map((curso) => [curso.id, curso.semestre_id]),
  );

  const semestrePorComponente = new Map<string, string>();

  const semestrePorTrabajo = new Map<string, string>();

  // =========================================
  // INICIALIZAR ACUMULADOS
  // =========================================

  const acumulados = new Map<string, AcumuladoEconomico>();

  for (const semestre of semestres) {
    acumulados.set(semestre.id, {
      costo_materiales: 0n,
      pago_docentes: 0n,
      desembolsado_docentes: 0n,
      pago_asesores: 0n,
      desembolsado_asesores: 0n,
    });
  }

  // =========================================
  // COSTO DE MATERIALES ACADEMICOS
  // =========================================

  for (const componente of componentes) {
    const semestreId = semestrePorCurso.get(componente.curso_semestre_id);

    const acumulado = semestreId ? acumulados.get(semestreId) : undefined;

    if (!semestreId || !acumulado) {
      throw new Error("SEMESTRE_COMPONENTE_INCONSISTENTE");
    }

    semestrePorComponente.set(
      componente.id,

      semestreId,
    );

    const cantidad = convertirCantidadComponente(componente.cantidad);

    const montoUnitario = validarImportePresupuestario(
      componente.monto_unitario,
    );

    acumulado.costo_materiales += cantidad * montoUnitario;
  }

  // =========================================
  // IDENTIFICAR SEMESTRE DE CADA TRABAJO
  // =========================================

  for (const trabajo of trabajos) {
    const semestreId = semestrePorComponente.get(trabajo.componente_id);

    if (!semestreId) {
      throw new Error("SEMESTRE_TRABAJO_INCONSISTENTE");
    }

    semestrePorTrabajo.set(
      trabajo.id,

      semestreId,
    );
  }

  // =========================================
  // REMUNERACIONES Y DESEMBOLSOS DOCENTES
  // =========================================

  for (const remuneracion of remuneraciones) {
    const semestreId = semestrePorTrabajo.get(remuneracion.trabajo_id);

    const acumulado = semestreId ? acumulados.get(semestreId) : undefined;

    if (!acumulado) {
      throw new Error("SEMESTRE_REMUNERACION_INCONSISTENTE");
    }

    const monto = validarImportePresupuestario(remuneracion.monto);

    const desembolsado = validarImportePresupuestario(
      remuneracion.monto_desembolsado,
    );

    if (desembolsado > monto) {
      throw new Error("SALDO_DOCENTE_INCONSISTENTE");
    }

    acumulado.pago_docentes += monto;

    acumulado.desembolsado_docentes += desembolsado;
  }

  // =========================================
  // SERVICIOS Y DESEMBOLSOS DE ASESORES
  // =========================================

  for (const pago of pagosAsesores) {
    const acumulado = acumulados.get(pago.semestre_id);

    if (!acumulado) {
      throw new Error("SEMESTRE_PAGO_ASESOR_INCONSISTENTE");
    }

    const reconocido = validarImportePresupuestario(pago.monto_total);

    const desembolsado = validarImportePresupuestario(pago.monto_desembolsado);

    if (desembolsado > reconocido) {
      throw new Error("SALDO_ASESOR_INCONSISTENTE");
    }

    acumulado.pago_asesores += reconocido;

    acumulado.desembolsado_asesores += desembolsado;
  }

  // VALIDAR MONTOS ASIGNADOS A EQUIPOS DE DISENO

  for (const registro of montosEquiposDiseno) {
    if (!acumulados.has(registro.semestre_id)) {
      throw new Error("MONTO_EQUIPO_DISENO_SEMESTRE_INCONSISTENTE");
    }
  }

  // =========================================
  // CONSTRUIR RESUMEN SEMESTRAL
  // =========================================

  const resultado: PresupuestoSemestral[] = semestres.map((semestre) => {
    const presupuesto = presupuestos.get(semestre.id) ?? null;

    const acumulado = acumulados.get(semestre.id)!;

    const pagoDocentes = centimosASolesTexto(acumulado.pago_docentes);

    const pagoAsesores = centimosASolesTexto(acumulado.pago_asesores);

    const desembolsadoAsesores = centimosASolesTexto(
      acumulado.desembolsado_asesores,
    );

    const pendienteAsesores = centimosASolesTexto(
      acumulado.pago_asesores - acumulado.desembolsado_asesores,
    );

    // GASTOS RECONOCIDOS
    //
    // La valorizacion real de trabajos extras
    // y disenadores sigue pendiente.

    const componentesGasto = {
      pago_docentes: pagoDocentes,
      pago_asesores: pagoAsesores,
      trabajos_extras: null,
      disenadores_externos: null,
    };

    // MONTOS ASIGNADOS A EQUIPOS DE DISENO

    const montosDiseno = consolidarMontosEquiposDiseno(
      montosEquiposDiseno,
      semestre.id,
    );

    // CALCULO ECONOMICO Y PROYECCION

    const calculo = calcularPresupuesto({
      monto_asignado: presupuesto?.monto_asignado ?? null,

      ...componentesGasto,

      monto_equipo_extras: montosDiseno.equipo_extras,

      monto_disenadores_externos: montosDiseno.disenadores_externos,
    });

    return {
      ...calculo,

      ...componentesGasto,

      semestre_id: semestre.id,

      semestre_codigo: semestre.codigo,

      anio: obtenerAnioSemestre(semestre.codigo),

      inicio: semestre.inicio,

      fin: semestre.fin,

      presupuesto_id: presupuesto?.id ?? null,

      presupuesto_updated_at: presupuesto?.updated_at ?? null,

      observacion: presupuesto?.observacion ?? null,

      costo_materiales: centimosASolesTexto(acumulado.costo_materiales),

      desembolsado_docentes: centimosASolesTexto(
        acumulado.desembolsado_docentes,
      ),

      pendiente_docentes: centimosASolesTexto(
        acumulado.pago_docentes - acumulado.desembolsado_docentes,
      ),

      desembolsado_asesores: desembolsadoAsesores,

      pendiente_asesores: pendienteAsesores,
    };
  });

  return resultado.sort((a, b) =>
    b.semestre_codigo.localeCompare(a.semestre_codigo),
  );
}

// =============================================
// LISTAR PRESUPUESTOS ANUALES
// =============================================

export async function listarPresupuestosAnuales(): Promise<PresupuestoAnual[]> {
  const semestres = await listarPresupuestosSemestrales();

  const anios = [...new Set(semestres.map((semestre) => semestre.anio))].sort(
    (a, b) => b - a,
  );

  return anios.map((anio) =>
    calcularPresupuestoAnual(
      anio,

      semestres,
    ),
  );
}

// =============================================
// OBTENER DETALLE PRESUPUESTARIO
// =============================================

export async function obtenerDetallePresupuesto(
  semestreId: string,
): Promise<PresupuestoDetalle | null> {
  const id = validarIdTrabajoRealizado(semestreId);

  for (let intento = 0; intento < 2; intento++) {
    const registros = await listarPresupuestosSemestrales();

    const resumen = registros.find((registro) => registro.semestre_id === id);

    if (!resumen) {
      return null;
    }

    const presupuesto = await obtenerPresupuestoPorSemestre(id);

    if (
      (presupuesto?.id ?? null) !== resumen.presupuesto_id ||
      (presupuesto?.updated_at ?? null) !== resumen.presupuesto_updated_at
    ) {
      continue;
    }

    const historial = presupuesto
      ? await listarHistorialPresupuesto(presupuesto.id)
      : [];

    const presupuestoActual = await obtenerPresupuestoPorSemestre(id);

    if (
      (presupuestoActual?.id ?? null) !== (presupuesto?.id ?? null) ||
      (presupuestoActual?.updated_at ?? null) !==
        (presupuesto?.updated_at ?? null)
    ) {
      continue;
    }

    if (presupuesto) {
      if (
        historial.length === 0 ||
        historial[0].monto_nuevo !== presupuesto.monto_asignado
      ) {
        throw new Error("HISTORIAL_PRESUPUESTO_INCONSISTENTE");
      }
    }

    return {
      ...resumen,

      presupuesto,

      historial,
    };
  }

  throw new Error("DETALLE_PRESUPUESTO_DESACTUALIZADO");
}

// =============================================
// CREAR PRESUPUESTO
// =============================================

export async function crearPresupuesto(
  entrada: CrearPresupuestoInput,
): Promise<Presupuesto> {
  const datos = validarCrearPresupuestoInput(entrada);

  const { data, error } = await supabase.rpc(
    "crear_presupuesto_transaccional",

    {
      p_semestre_id: datos.semestre_id,

      p_monto_asignado: datos.monto_asignado,

      p_observacion: datos.observacion,
    },
  );

  if (error) {
    throw new Error(error.message);
  }

  const id = validarIdTrabajoRealizado(data);

  const presupuesto = await obtenerPresupuestoPorId(id);

  if (!presupuesto) {
    throw new Error("PRESUPUESTO_REGISTRADO_NO_ENCONTRADO");
  }

  return presupuesto;
}

// =============================================
// ACTUALIZAR PRESUPUESTO
// =============================================

export async function actualizarPresupuesto(
  entrada: ActualizarPresupuestoInput,
): Promise<Presupuesto> {
  const datos = validarActualizarPresupuestoInput(entrada);

  const { data, error } = await supabase.rpc(
    "actualizar_presupuesto_transaccional",

    {
      p_presupuesto_id: datos.id,

      p_updated_at_esperado: datos.updated_at_esperado,

      p_monto_asignado: datos.monto_asignado,

      p_observacion: datos.observacion,
    },
  );

  if (error) {
    throw new Error(error.message);
  }

  const id = validarIdTrabajoRealizado(data);

  const presupuesto = await obtenerPresupuestoPorId(id);

  if (!presupuesto) {
    throw new Error("PRESUPUESTO_REGISTRADO_NO_ENCONTRADO");
  }

  return presupuesto;
}
