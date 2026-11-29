import { supabase } from "../lib/supabase.server";

import type { Semestre, SemestreInput } from "../types/semestre";

export async function listarSemestres(): Promise<Semestre[]> {
  const { data, error } = await supabase
    .from("semestres")
    .select("*")
    .order("codigo", { ascending: false });

  if (error) {
    throw error;
  }

  return data as Semestre[];
}

export async function crearSemestre(
  semestre: SemestreInput,
): Promise<Semestre> {
  const { data, error } = await supabase
    .from("semestres")
    .insert(semestre)
    .select()
    .single();

  if (error) {
    throw error;
  }

  return data as Semestre;
}

export async function actualizarSemestre(
  id: string,
  semestre: SemestreInput,
): Promise<Semestre> {
  const { data, error } = await supabase
    .from("semestres")
    .update(semestre)
    .eq("id", id)
    .select()
    .single();

  if (error) {
    throw error;
  }

  return data as Semestre;
}
