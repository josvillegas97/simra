import { supabase } from "../lib/supabase.server";

import { listarCostosDesdeAsignaciones } from "./costos-cursos.server";

import type {
  TrabajoRealizado,
  TrabajoRealizadoDetalle,
  AsignacionTrabajoResumen,
  AsignacionTrabajoDetalle,
  CrearTrabajoRealizadoInput,
  ActualizarTrabajoRealizadoInput,
  EliminarTrabajoRealizadoInput,
} from "../types/trabajo-realizado";

import {
  validarIdTrabajoRealizado,
  validarCantidadTrabajo,
  validarHorasTrabajo,
  calcularRemuneracionBaseTrabajo,
  calcularResumenEconomicoTrabajo,
  validarDisponibilidadTrabajo,
  validarCrearTrabajoRealizado,
  validarActualizarTrabajoRealizado,
  validarEliminarTrabajoRealizado,
} from "../utils/trabajos-realizados";

// =============================================
// CONSTANTES INTERNAS
// =============================================

const TAMANO_PAGINA_TRABAJOS = 200;

const TAMANO_LOTE_TRABAJOS = 100;

const CAMPOS_TRABAJO = `
    id,
    asignacion_id,
    componente_id,
    cantidad,
    horas,
    observacion,
    created_at,
    updated_at
`;

// =============================================
// TIPOS INTERNOS
// =============================================

interface ComponenteTrabajoFila {
  id: string;

  curso_semestre_id: string;

  tarifa_id: string;
}

interface TarifaTrabajoFila {
  id: string;

  responsabilidad_id: string;
}

interface RemuneracionTrabajoFila {
  id: string;

  trabajo_id: string;
}

// =============================================
// DIVIDIR IDENTIFICADORES EN LOTES
// =============================================

function dividirIdsTrabajos(ids: string[]): string[][] {
  const unicos = [...new Set(ids)];

  const lotes: string[][] = [];

  for (let i = 0; i < unicos.length; i += TAMANO_LOTE_TRABAJOS) {
    lotes.push(unicos.slice(i, i + TAMANO_LOTE_TRABAJOS));
  }

  return lotes;
}

// =============================================
// CONSULTAR TRABAJOS POR ASIGNACIONES
// =============================================

async function listarTrabajosPorAsignaciones(
  asignacionesIds: string[],
): Promise<TrabajoRealizado[]> {
  const trabajos: TrabajoRealizado[] = [];

  for (const lote of dividirIdsTrabajos(asignacionesIds)) {
    let desde = 0;

    while (true) {
      const hasta = desde + TAMANO_PAGINA_TRABAJOS - 1;

      const { data, error } = await supabase

        .from("trabajos_realizados")

        .select(CAMPOS_TRABAJO)

        .in("asignacion_id", lote)

        .order("id", {
          ascending: true,
        })

        .range(desde, hasta);

      if (error) {
        throw error;
      }

      const registros = (data ?? []) as TrabajoRealizado[];

      trabajos.push(...registros);

      if (registros.length < TAMANO_PAGINA_TRABAJOS) {
        break;
      }

      desde += TAMANO_PAGINA_TRABAJOS;
    }
  }

  return trabajos;
}

// =============================================
// CONSULTAR COMPONENTES ECONOMICOS
// =============================================

async function listarComponentesParaTrabajos(
  cursosSemestreIds: string[],
): Promise<ComponenteTrabajoFila[]> {
  const componentes: ComponenteTrabajoFila[] = [];

  for (const lote of dividirIdsTrabajos(cursosSemestreIds)) {
    let desde = 0;

    while (true) {
      const hasta = desde + TAMANO_PAGINA_TRABAJOS - 1;

      const { data, error } = await supabase

        .from("componentes_curso")

        .select(
          `
                    id,
                    curso_semestre_id,
                    tarifa_id
                `,
        )

        .in("curso_semestre_id", lote)

        .order("id", {
          ascending: true,
        })

        .range(desde, hasta);

      if (error) {
        throw error;
      }

      const registros = (data ?? []) as ComponenteTrabajoFila[];

      componentes.push(...registros);

      if (registros.length < TAMANO_PAGINA_TRABAJOS) {
        break;
      }

      desde += TAMANO_PAGINA_TRABAJOS;
    }
  }

  return componentes;
}

// =============================================
// CONSULTAR RESPONSABILIDADES DE TARIFAS
// =============================================

async function listarTarifasParaTrabajos(
  tarifasIds: string[],
): Promise<TarifaTrabajoFila[]> {
  const tarifas: TarifaTrabajoFila[] = [];

  for (const lote of dividirIdsTrabajos(tarifasIds)) {
    const { data, error } = await supabase

      .from("tarifas")

      .select(
        `
                id,
                responsabilidad_id
            `,
      )

      .in("id", lote);

    if (error) {
      throw error;
    }

    tarifas.push(...((data ?? []) as TarifaTrabajoFila[]));
  }

  return tarifas;
}

// =============================================
// CONSULTAR REMUNERACIONES VINCULADAS
// =============================================

async function listarRemuneracionesDeTrabajos(
  trabajosIds: string[],
): Promise<RemuneracionTrabajoFila[]> {
  const remuneraciones: RemuneracionTrabajoFila[] = [];

  for (const lote of dividirIdsTrabajos(trabajosIds)) {
    const { data, error } = await supabase

      .from("remuneraciones")

      .select(
        `
                id,
                trabajo_id
            `,
      )

      .in("trabajo_id", lote);

    if (error) {
      throw error;
    }

    remuneraciones.push(...((data ?? []) as RemuneracionTrabajoFila[]));
  }

  return remuneraciones;
}

// =============================================
// CONSTRUIR DETALLES DE TRABAJOS
// =============================================

async function construirDetallesTrabajos(
  cursoSemestreId?: string,
  asignacionId?: string,
): Promise<AsignacionTrabajoDetalle[]> {
  // Reutilizar los costos economicos existentes.

  const cursos = await listarCostosDesdeAsignaciones(cursoSemestreId);

  // Considerar exclusivamente cursos valorizados.

  const cursosValorizados = cursos.filter(
    (curso) => curso.estado_valorizacion === "valorizado",
  );

  // Obtener asignaciones economicas disponibles.

  const asignacionesIds = cursosValorizados

    .flatMap((curso) => curso.materiales)

    .filter(
      (material) => !asignacionId || material.asignacion_id === asignacionId,
    )

    .map((material) => material.asignacion_id);

  if (asignacionesIds.length === 0) {
    return [];
  }

  // Consultar trabajos y componentes en paralelo.

  const [trabajos, componentes] = await Promise.all([
    listarTrabajosPorAsignaciones(asignacionesIds),

    listarComponentesParaTrabajos(
      cursosValorizados.map((curso) => curso.curso_semestre_id),
    ),
  ]);

  // Recuperar responsabilidades y remuneraciones.

  const [tarifas, remuneraciones] = await Promise.all([
    listarTarifasParaTrabajos(
      componentes.map((componente) => componente.tarifa_id),
    ),

    listarRemuneracionesDeTrabajos(trabajos.map((trabajo) => trabajo.id)),
  ]);

  // Organizar tarifas por identificador.

  const tarifasMap = new Map(tarifas.map((tarifa) => [tarifa.id, tarifa]));

  // Organizar componentes por curso y material.

  const componentesMap = new Map<string, ComponenteTrabajoFila>();

  for (const componente of componentes) {
    const tarifa = tarifasMap.get(componente.tarifa_id);

    if (!tarifa) {
      throw new Error("No se encontró la tarifa de un componente económico.");
    }

    const clave = `${componente.curso_semestre_id}:${tarifa.responsabilidad_id}`;

    if (componentesMap.has(clave)) {
      throw new Error("Se encontraron componentes económicos duplicados.");
    }

    componentesMap.set(clave, componente);
  }

  // Organizar remuneraciones por trabajo.

  const remuneracionesMap = new Map(
    remuneraciones.map((remuneracion) => [
      remuneracion.trabajo_id,
      remuneracion.id,
    ]),
  );

  // Organizar trabajos por asignacion.

  const trabajosMap = new Map<string, TrabajoRealizado[]>();

  for (const trabajo of trabajos) {
    const registros = trabajosMap.get(trabajo.asignacion_id) ?? [];

    registros.push(trabajo);

    trabajosMap.set(trabajo.asignacion_id, registros);
  }

  // Construir respuesta consolidada.

  const resultado: AsignacionTrabajoDetalle[] = [];

  for (const curso of cursosValorizados) {
    for (const material of curso.materiales) {
      if (asignacionId && material.asignacion_id !== asignacionId) {
        continue;
      }

      // Validar datos economicos disponibles.

      if (
        material.cantidad_efectiva === null ||
        material.monto_unitario === null ||
        curso.tarifario_id === null ||
        curso.tarifario_nombre === null
      ) {
        throw new Error(
          "La asignación no dispone de una valorización económica completa.",
        );
      }

      const clave = `${curso.curso_semestre_id}:${material.responsabilidad_id}`;

      const componente = componentesMap.get(clave);

      if (!componente) {
        throw new Error(
          "No se encontró el componente económico de la asignación.",
        );
      }

      const trabajosAsignacion = trabajosMap.get(material.asignacion_id) ?? [];

      const detalleTrabajos: TrabajoRealizadoDetalle[] = [];

      let cantidadRealizada = 0;

      let horasCentesimas = 0n;

      let trabajosProtegidos = 0;

      for (const trabajo of trabajosAsignacion) {
        if (trabajo.componente_id !== componente.id) {
          throw new Error(
            "Se encontró un trabajo con un componente incompatible.",
          );
        }

        const cantidad = validarCantidadTrabajo(Number(trabajo.cantidad));

        const horas = validarHorasTrabajo(Number(trabajo.horas));

        const remuneracionId = remuneracionesMap.get(trabajo.id) ?? null;

        const protegido = remuneracionId !== null;

        cantidadRealizada += cantidad;

        horasCentesimas += BigInt(Math.round(horas * 100));

        if (protegido) {
          trabajosProtegidos++;
        }

        detalleTrabajos.push({
          ...trabajo,

          cantidad,

          horas,

          monto_unitario: material.monto_unitario,

          remuneracion_base: calcularRemuneracionBaseTrabajo(
            material.monto_unitario,
            cantidad,
          ),

          tiene_remuneracion: protegido,

          remuneracion_id: remuneracionId,

          protegido,
        });
      }

      const resumenEconomico = calcularResumenEconomicoTrabajo(
        material.cantidad_efectiva,

        cantidadRealizada,

        material.monto_unitario,
      );

      const horasRegistradas = Number(horasCentesimas) / 100;

      resultado.push({
        asignacion_id: material.asignacion_id,

        componente_id: componente.id,

        semestre_id: curso.semestre_id,

        semestre_codigo: curso.semestre_codigo,

        facultad_id: curso.facultad_id,

        facultad_nombre: curso.facultad_nombre,

        escuela_id: curso.escuela_id,

        escuela_nombre: curso.escuela_nombre,

        curso_id: curso.curso_id,

        curso_semestre_id: curso.curso_semestre_id,

        curso_nombre: curso.curso_nombre,

        ciclo: curso.ciclo,

        creditos: curso.creditos,

        docente_id: material.docente_id,

        docente_nombre: material.docente_nombre,

        responsabilidad_id: material.responsabilidad_id,

        responsabilidad_nombre: material.responsabilidad_nombre,

        tarifario_id: curso.tarifario_id,

        tarifario_nombre: curso.tarifario_nombre,

        ...resumenEconomico,

        horas_registradas: horasRegistradas,

        total_trabajos: detalleTrabajos.length,

        total_trabajos_protegidos: trabajosProtegidos,

        trabajos: detalleTrabajos.sort(
          (a, b) =>
            a.created_at.localeCompare(b.created_at) ||
            a.id.localeCompare(b.id),
        ),
      });
    }
  }

  return resultado.sort(
    (a, b) =>
      a.semestre_codigo.localeCompare(b.semestre_codigo) ||
      a.facultad_nombre.localeCompare(b.facultad_nombre, "es") ||
      a.escuela_nombre.localeCompare(b.escuela_nombre, "es") ||
      a.curso_nombre.localeCompare(b.curso_nombre, "es") ||
      a.docente_nombre.localeCompare(b.docente_nombre, "es") ||
      a.responsabilidad_nombre.localeCompare(b.responsabilidad_nombre, "es"),
  );
}

// =============================================
// LISTAR RESUMENES DE TRABAJOS REALIZADOS
// =============================================

export async function listarTrabajosRealizados(): Promise<
  AsignacionTrabajoResumen[]
> {
  const detalles = await construirDetallesTrabajos();

  return detalles.map(({ trabajos, ...resumen }) => resumen);
}

// =============================================
// OBTENER DETALLE POR ASIGNACION
// =============================================

export async function obtenerDetalleTrabajoAsignacion(
  asignacionId: string,
): Promise<AsignacionTrabajoDetalle | null> {
  const id = validarIdTrabajoRealizado(asignacionId, "Asignación");

  const { data, error } = await supabase

    .from("asignaciones")

    .select(
      `
            id,
            curso_semestre_id
        `,
    )

    .eq("id", id)

    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!data) {
    return null;
  }

  const detalles = await construirDetallesTrabajos(data.curso_semestre_id, id);

  return detalles.find((detalle) => detalle.asignacion_id === id) ?? null;
}

// =============================================
// OBTENER TRABAJO POR IDENTIFICADOR
// =============================================

export async function obtenerTrabajoRealizado(
  trabajoId: string,
): Promise<TrabajoRealizado | null> {
  const id = validarIdTrabajoRealizado(trabajoId, "Trabajo realizado");

  const { data, error } = await supabase

    .from("trabajos_realizados")

    .select(CAMPOS_TRABAJO)

    .eq("id", id)

    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!data) {
    return null;
  }

  return data as TrabajoRealizado;
}

// =============================================
// VERIFICAR PROTECCION POR REMUNERACION
// =============================================

export async function trabajoTieneRemuneracion(
  trabajoId: string,
): Promise<boolean> {
  const id = validarIdTrabajoRealizado(trabajoId, "Trabajo realizado");

  const { data, error } = await supabase

    .from("remuneraciones")

    .select("id")

    .eq("trabajo_id", id)

    .maybeSingle();

  if (error) {
    throw error;
  }

  return data !== null;
}

// =============================================
// CREAR TRABAJO REALIZADO
// =============================================

export async function crearTrabajoRealizado(
  datos: CrearTrabajoRealizadoInput,
): Promise<TrabajoRealizado> {
  // 1. Validar datos de entrada.

  const entrada = validarCrearTrabajoRealizado(datos);

  // 2. Consultar la asignacion valorizada.

  const detalle = await obtenerDetalleTrabajoAsignacion(entrada.asignacion_id);

  if (!detalle) {
    throw new Error("ASIGNACION_SIN_VALORIZACION");
  }

  // 3. Validar componente economico.

  if (detalle.componente_id !== entrada.componente_id) {
    throw new Error("ASIGNACION_COMPONENTE_INCOMPATIBLES");
  }

  // 4. Verificar cantidad disponible.

  validarDisponibilidadTrabajo(
    detalle.cantidad_requerida,

    detalle.cantidad_realizada,

    entrada.cantidad,
  );

  // 5. Registrar trabajo realizado.

  const { data, error } = await supabase

    .from("trabajos_realizados")

    .insert({
      asignacion_id: entrada.asignacion_id,

      componente_id: entrada.componente_id,

      cantidad: entrada.cantidad,

      horas: entrada.horas,

      observacion: entrada.observacion,
    })

    .select(CAMPOS_TRABAJO)

    .single();

  if (error) {
    throw error;
  }

  if (!data) {
    throw new Error("TRABAJO_NO_REGISTRADO");
  }

  return data as TrabajoRealizado;
}

// =============================================
// ACTUALIZAR TRABAJO REALIZADO
// =============================================

export async function actualizarTrabajoRealizado(
  datos: ActualizarTrabajoRealizadoInput,
): Promise<TrabajoRealizado> {
  // 1. Validar datos de entrada.

  const entrada = validarActualizarTrabajoRealizado(datos);

  // 2. Consultar registro existente.

  const trabajo = await obtenerTrabajoRealizado(entrada.id);

  if (!trabajo) {
    throw new Error("TRABAJO_NO_ENCONTRADO");
  }

  // Verificar la version original del formulario.

  if (trabajo.updated_at !== entrada.updated_at_esperado) {
    throw new Error("TRABAJO_MODIFICADO_CONCURRENTEMENTE");
  }

  // 3. Verificar proteccion economica.

  if (await trabajoTieneRemuneracion(trabajo.id)) {
    throw new Error("TRABAJO_CON_REMUNERACION");
  }

  // 4. Consultar asignacion valorizada.

  const detalle = await obtenerDetalleTrabajoAsignacion(trabajo.asignacion_id);

  if (!detalle) {
    throw new Error("ASIGNACION_SIN_VALORIZACION");
  }

  // 5. Validar componente original.

  if (detalle.componente_id !== trabajo.componente_id) {
    throw new Error("ASIGNACION_COMPONENTE_INCOMPATIBLES");
  }

  // 6. Localizar trabajo dentro del detalle.

  const trabajoActual = detalle.trabajos.find(
    (registro) => registro.id === trabajo.id,
  );

  if (!trabajoActual || trabajoActual.updated_at !== trabajo.updated_at) {
    throw new Error("TRABAJO_MODIFICADO_CONCURRENTEMENTE");
  }

  if (trabajoActual.protegido) {
    throw new Error("TRABAJO_CON_REMUNERACION");
  }

  // 7. Excluir cantidad anterior.

  const cantidadRealizadaOtrosTrabajos =
    detalle.cantidad_realizada - trabajoActual.cantidad;

  // 8. Validar nueva cantidad disponible.

  validarDisponibilidadTrabajo(
    detalle.cantidad_requerida,

    cantidadRealizadaOtrosTrabajos,

    entrada.cantidad,
  );

  // 9. Actualizar exclusivamente campos permitidos.

  const { data, error } = await supabase

    .from("trabajos_realizados")

    .update({
      cantidad: entrada.cantidad,

      horas: entrada.horas,

      observacion: entrada.observacion,
    })

    .eq("id", entrada.id)

    .eq("updated_at", entrada.updated_at_esperado)

    .select(CAMPOS_TRABAJO)

    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!data) {
    throw new Error("TRABAJO_MODIFICADO_CONCURRENTEMENTE");
  }

  return data as TrabajoRealizado;
}

// =============================================
// ELIMINAR TRABAJO REALIZADO
// =============================================

export async function eliminarTrabajoRealizado(
  datos: EliminarTrabajoRealizadoInput,
): Promise<void> {
  // 1. Validar identificador.

  const entrada = validarEliminarTrabajoRealizado(datos);

  // 2. Consultar registro existente.

  const trabajo = await obtenerTrabajoRealizado(entrada.id);

  if (!trabajo) {
    throw new Error("TRABAJO_NO_ENCONTRADO");
  }

  if (trabajo.updated_at !== entrada.updated_at_esperado) {
    throw new Error("TRABAJO_MODIFICADO_CONCURRENTEMENTE");
  }

  // 3. Verificar proteccion por remuneracion.

  if (await trabajoTieneRemuneracion(trabajo.id)) {
    throw new Error("TRABAJO_CON_REMUNERACION");
  }

  // 4. Eliminar trabajo sin remuneracion.

  const { data, error } = await supabase

    .from("trabajos_realizados")

    .delete()

    .eq("id", entrada.id)

    .eq("updated_at", entrada.updated_at_esperado)

    .select("id")

    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!data) {
    throw new Error("TRABAJO_MODIFICADO_CONCURRENTEMENTE");
  }
}
