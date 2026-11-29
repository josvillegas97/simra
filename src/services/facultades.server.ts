import { supabase } from "../lib/supabase.server";

import type { Facultad, FacultadInput } from "../types/facultad";

export async function listarFacultades(): Promise<Facultad[]> {
  const { data, error } = await supabase
    .from("facultades")
    .select("*")
    .order("nombre", { ascending: true });

  if (error) {
    throw error;
  }

  return data as Facultad[];
}

export async function crearFacultad(
  facultad: FacultadInput,
): Promise<Facultad> {
  const { data, error } = await supabase
    .from("facultades")
    .insert(facultad)
    .select()
    .single();

  if (error) {
    throw error;
  }

  return data as Facultad;
}

export async function actualizarFacultad(
  id: string,
  facultad: FacultadInput,
): Promise<Facultad> {
  const { data, error } = await supabase
    .from("facultades")
    .update(facultad)
    .eq("id", id)
    .select()
    .single();

  if (error) {
    throw error;
  }

  return data as Facultad;
}
