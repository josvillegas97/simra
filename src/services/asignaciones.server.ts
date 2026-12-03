import { supabase } from "../lib/supabase.server";

import type {
  Asignacion,
  AsignacionInput,
  Responsabilidad,
  EstadoInformacion,
  ActualizarCantidadAsignacionInput,
  DetalleCantidadAsignacion,
} from "../types/asignacion";

import { validarCantidadPersonalizadaAsignacion } from "../utils/cantidades-asignacion";

import { obtenerTramoCreditoCostoCurso } from "../utils/costos-curso";

export async function listarResponsabilidades(): Promise<Responsabilidad[]> {
  const { data, error } = await supabase
    .from("responsabilidades")
    .select("id,principal,secundaria")
    .order("principal")
    .order("secundaria");

  if (error) throw error;

  return data as Responsabilidad[];
}

export async function listarAsignaciones(): Promise<Asignacion[]> {
  const resultado: Asignacion[] = [];
  const limite = 200;

  for (let offset = 0; ; offset += limite) {
    const { data, error } = await supabase
      .from("asignaciones")
      .select(
        `
        id,
        curso_semestre_id,
        docente_id,
        responsabilidad_id,
        contrato_id,
        estado_informacion,
        cantidad_personalizada
      `,
      )
      .order("id")
      .range(offset, offset + limite - 1);

    if (error) throw error;

    resultado.push(...(data as Asignacion[]));

    if (data.length < limite) break;
  }

  return resultado;
}

export async function crearAsignacion(
  datos: AsignacionInput | AsignacionInput[],
): Promise<Asignacion[]> {
  const { data, error } = await supabase
    .from("asignaciones")
    .insert(Array.isArray(datos) ? datos : [datos])
    .select(
      `
      id,
      curso_semestre_id,
      docente_id,
      responsabilidad_id,
      contrato_id,
      estado_informacion,
      cantidad_personalizada
      `,
    );

  if (error) throw error;

  return data as Asignacion[];
}

export async function actualizarEstadoAsignacion(
  id: string,
  estado: EstadoInformacion,
): Promise<void> {
  const { error } = await supabase
    .from("asignaciones")
    .update({
      estado_informacion: estado,
    })
    .eq("id", id)
    .select("id")
    .single();

  if (error) throw error;
}

export async function eliminarAsignacion(id: string): Promise<void> {
  const { error } = await supabase
    .from("asignaciones")
    .delete()
    .eq("id", id)
    .select("id")
    .single();

  if (error) throw error;
}

// =============================================
// ACTUALIZAR CANTIDAD PERSONALIZADA
// =============================================

export async function actualizarCantidadAsignacion(
  datos: ActualizarCantidadAsignacionInput,
): Promise<Asignacion> {
  const patronUUID =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  if (typeof datos.id !== "string" || !patronUUID.test(datos.id)) {
    throw new Error("El identificador de la asignación no es válido.");
  }

  const cantidad = validarCantidadPersonalizadaAsignacion(
    datos.cantidad_personalizada,
  );

  const { data, error } = await supabase
    .from("asignaciones")
    .update({
      cantidad_personalizada: cantidad,
    })
    .eq("id", datos.id)
    .select(
      `
      id,
      curso_semestre_id,
      docente_id,
      responsabilidad_id,
      contrato_id,
      estado_informacion,
      cantidad_personalizada
      `,
    )
    .single();

  if (error) throw error;

  return data as Asignacion;
}

// =============================================
// CONSULTAR DETALLE DE CANTIDAD DE ASIGNACION
// =============================================

export async function obtenerDetalleCantidadAsignacion(
  id: string,
): Promise<DetalleCantidadAsignacion | null> {
  const patronUUID =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  if (!patronUUID.test(id)) {
    throw new Error("El identificador de la asignación no es válido.");
  }

  // 1. Consultar asignación.

  const { data: asignacion, error: errorAsignacion } = await supabase
    .from("asignaciones")
    .select(
      `
        id,
        curso_semestre_id,
        responsabilidad_id,
        cantidad_personalizada
      `,
    )
    .eq("id", id)
    .maybeSingle();

  if (errorAsignacion) throw errorAsignacion;

  if (!asignacion) return null;

  // 2. Consultar responsabilidad.

  const { data: responsabilidad, error: errorResponsabilidad } = await supabase
    .from("responsabilidades")
    .select("id,principal")
    .eq("id", asignacion.responsabilidad_id)
    .single();

  if (errorResponsabilidad) throw errorResponsabilidad;

  if (responsabilidad.principal !== "Elaboracion de materiales academicos") {
    throw new Error("RESPONSABILIDAD_NO_ECONOMICA");
  }

  // 3. Consultar curso por semestre.

  const { data: periodo, error: errorPeriodo } = await supabase
    .from("cursos_semestre")
    .select("id,curso_id,semestre_id")
    .eq("id", asignacion.curso_semestre_id)
    .single();

  if (errorPeriodo) throw errorPeriodo;

  // 4. Consultar semestre, curso y trabajos realizados.

  const [respuestaSemestre, respuestaCurso, respuestaTrabajos] =
    await Promise.all([
      supabase
        .from("semestres")
        .select("id,tarifario_id")
        .eq("id", periodo.semestre_id)
        .single(),

      supabase
        .from("cursos")
        .select("id,creditos")
        .eq("id", periodo.curso_id)
        .single(),

      supabase
        .from("trabajos_realizados")
        .select("id")
        .eq("asignacion_id", asignacion.id)
        .limit(1),
    ]);

  if (respuestaSemestre.error) {
    throw respuestaSemestre.error;
  }

  if (respuestaCurso.error) {
    throw respuestaCurso.error;
  }

  if (respuestaTrabajos.error) {
    throw respuestaTrabajos.error;
  }

  const semestre = respuestaSemestre.data;
  const curso = respuestaCurso.data;

  const tieneTrabajos = respuestaTrabajos.data.length > 0;

  const cantidadPersonalizada = validarCantidadPersonalizadaAsignacion(
    asignacion.cantidad_personalizada,
  );

  // 5. Preparar resultado inicial.

  const detalle: DetalleCantidadAsignacion = {
    id: asignacion.id,
    curso_semestre_id: asignacion.curso_semestre_id,
    responsabilidad_id: asignacion.responsabilidad_id,
    cantidad_referencia: null,
    cantidad_personalizada: cantidadPersonalizada,
    cantidad_efectiva: cantidadPersonalizada,
    tiene_tarifario: !!semestre.tarifario_id,
    tiene_trabajos: tieneTrabajos,
    protegido: tieneTrabajos,
  };

  // 6. Permitir asignaciones sin tarifario.

  if (!semestre.tarifario_id) {
    return detalle;
  }

  // 7. Determinar tramo de créditos.

  const tramo = obtenerTramoCreditoCostoCurso(Number(curso.creditos));

  // 8. Consultar tarifa correspondiente.

  const { data: tarifa, error: errorTarifa } = await supabase
    .from("tarifas")
    .select("id,cantidad_referencia")
    .eq("tarifario_id", semestre.tarifario_id)
    .eq("responsabilidad_id", asignacion.responsabilidad_id)
    .eq("tramo", tramo)
    .maybeSingle();

  if (errorTarifa) throw errorTarifa;

  if (!tarifa) {
    throw new Error("TARIFA_MATERIAL_NO_ENCONTRADA");
  }

  const cantidadReferencia = validarCantidadPersonalizadaAsignacion(
    tarifa.cantidad_referencia,
  );

  if (cantidadReferencia === null) {
    throw new Error("CANTIDAD_REFERENCIA_INVALIDA");
  }

  detalle.cantidad_referencia = cantidadReferencia;

  // 9. Consultar componente económico sincronizado.

  const { data: componente, error: errorComponente } = await supabase
    .from("componentes_curso")
    .select("id,cantidad")
    .eq("curso_semestre_id", asignacion.curso_semestre_id)
    .eq("tarifa_id", tarifa.id)
    .maybeSingle();

  if (errorComponente) throw errorComponente;

  if (!componente) {
    throw new Error("COMPONENTE_ECONOMICO_NO_ENCONTRADO");
  }

  // 10. Verificar cantidad económica efectiva.

  const cantidadEfectiva = validarCantidadPersonalizadaAsignacion(
    Number(componente.cantidad),
  );

  const cantidadEsperada = cantidadPersonalizada ?? cantidadReferencia;

  if (cantidadEfectiva !== cantidadEsperada) {
    throw new Error("CANTIDAD_ECONOMICA_INCONSISTENTE");
  }

  detalle.cantidad_efectiva = cantidadEfectiva;

  return detalle;
}
