import { supabase } from "../lib/supabase.server";

import type {
  Asignacion,
  AsignacionInput,
  Responsabilidad,
  EstadoInformacion,
} from "../types/asignacion";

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
        estado_informacion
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
      estado_informacion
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
