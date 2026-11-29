import { supabase } from "../lib/supabase.server";

import type { Escuela, EscuelaInput } from "../types/escuela";

export async function listarEscuelas(): Promise<Escuela[]> {
  const { data, error } = await supabase
    .from("escuelas")
    .select("*")
    .order("nombre", { ascending: true });

  if (error) {
    throw error;
  }

  return data as Escuela[];
}

export async function crearEscuela(escuela: EscuelaInput): Promise<Escuela> {
  const { data, error } = await supabase
    .from("escuelas")
    .insert(escuela)
    .select()
    .single();

  if (error) {
    throw error;
  }

  return data as Escuela;
}

export async function actualizarEscuela(
  id: string,
  escuela: EscuelaInput,
): Promise<Escuela> {
  const { data, error } = await supabase
    .from("escuelas")
    .update(escuela)
    .eq("id", id)
    .select()
    .single();

  if (error) {
    throw error;
  }

  return data as Escuela;
}
