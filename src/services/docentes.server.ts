import { supabase } from "../lib/supabase.server";
import type { Docente, DocenteInput, TipoContrato } from "../types/docente";

export async function listarTiposContrato(): Promise<TipoContrato[]> {
  const { data, error } = await supabase
    .from("tipos_contrato")
    .select("id,nombre")
    .order("nombre");
  if (error) throw error;
  return data as TipoContrato[];
}

export async function listarDocentes(): Promise<Docente[]> {
  const resultado: Docente[] = [];
  const limite = 200;
  for (let offset = 0; ; offset += limite) {
    const { data, error } = await supabase
      .from("docentes")
      .select(
        "id,nombres,apellidos,correo,celular,docentes_contratos(contrato_id)",
      )
      .order("apellidos")
      .order("nombres")
      .order("id")
      .range(offset, offset + limite - 1);
    if (error) throw error;
    const filas = data as (Omit<Docente, "contratos"> & {
      docentes_contratos: { contrato_id: string }[];
    })[];
    resultado.push(
      ...filas.map(({ docentes_contratos, ...d }) => ({
        ...d,
        contratos: docentes_contratos.map((c) => c.contrato_id),
      })),
    );
    if (filas.length < limite) break;
  }
  return resultado;
}

export async function guardarDocente(
  id: string | null,
  datos: DocenteInput,
): Promise<void> {
  const { error } = await supabase.rpc("guardar_docente", {
    p_id: id,
    p_nombres: datos.nombres,
    p_apellidos: datos.apellidos,
    p_correo: datos.correo,
    p_celular: datos.celular,
    p_contratos: datos.contratos,
  });
  if (error) throw error;
}

export async function eliminarDocente(id: string): Promise<void> {
  const { error } = await supabase.rpc("eliminar_docente", {
    p_id: id,
  });

  if (error) throw error;
}
