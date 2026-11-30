import { supabase } from "../lib/supabase.server";
import type {
  Curso,
  CursoInput,
  CursoSemestre,
  CursoSemestreInput,
  EstadoCurso,
} from "../types/curso";
export async function listarCursos(): Promise<Curso[]> {
  const resultado: Curso[] = [];
  const limite = 200;

  for (let offset = 0; ; offset += limite) {
    const { data, error } = await supabase
      .from("cursos")
      .select("id,escuela_id,nombre,ciclo,creditos,ht,hp")
      .order("nombre")
      .order("id")
      .range(offset, offset + limite - 1);

    if (error) throw error;

    resultado.push(...(data as Curso[]));

    if (data.length < limite) break;
  }

  return resultado;
}
export async function listarCursosSemestre(): Promise<CursoSemestre[]> {
  const resultado: CursoSemestre[] = [];
  const limite = 200;

  for (let offset = 0; ; offset += limite) {
    const { data, error } = await supabase
      .from("cursos_semestre")
      .select(
        `
        id,
        curso_id,
        semestre_id,
        estado_id,
        carpeta_url,
        observacion
      `,
      )
      .order("id")
      .range(offset, offset + limite - 1);

    if (error) throw error;

    resultado.push(...(data as CursoSemestre[]));

    if (data.length < limite) break;
  }

  return resultado;
}
export async function listarEstadosCurso(): Promise<EstadoCurso[]> {
  const { data, error } = await supabase
    .from("estados_curso")
    .select("id,nombre")
    .order("nombre");
  if (error) throw error;
  return data as EstadoCurso[];
}
export async function guardarCurso(id: string, datos: CursoInput) {
  const q = supabase.from("cursos");
  const { error } = await (id ? q.update(datos).eq("id", id) : q.insert(datos))
    .select("id")
    .single();
  if (error) throw error;
}
export async function guardarCursoSemestre(
  id: string,
  datos: CursoSemestreInput,
) {
  const q = supabase.from("cursos_semestre");
  const { error } = await (
    id
      ? q
          .update({
            estado_id: datos.estado_id,
            carpeta_url: datos.carpeta_url,
            observacion: datos.observacion,
          })
          .eq("id", id)
      : q.insert(datos)
  )
    .select("id")
    .single();
  if (error) throw error;
}
export async function crearEstadoCurso(nombre: string) {
  const { error } = await supabase.from("estados_curso").insert({ nombre });
  if (error) throw error;
}

export async function eliminarCurso(id: string): Promise<void> {
  const { error } = await supabase
    .from("cursos")
    .delete()
    .eq("id", id)
    .select("id")
    .single();

  if (error) throw error;
}

export async function eliminarCursoSemestre(id: string): Promise<void> {
  const { error } = await supabase
    .from("cursos_semestre")
    .delete()
    .eq("id", id)
    .select("id")
    .single();

  if (error) throw error;
}
