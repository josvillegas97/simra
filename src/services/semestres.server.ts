import { supabase } from "../lib/supabase.server";

import type {
  Semestre,
  SemestreInput,
  SemestreDetalle,
  TarifarioDisponibleSemestre,
  EstadoTarifarioSemestre,
  AsociarTarifarioSemestreInput,
} from "../types/semestre";

import { TRAMOS_CREDITOS } from "../types/tarifario";

import {
  listarTarifarios,
  listarTarifasDetalle,
  listarMaterialesAcademicos,
} from "./tarifarios.server";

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

// =============================================
// LISTAR SEMESTRES CON TARIFARIO ASOCIADO
// =============================================

export async function listarSemestresDetalle(): Promise<SemestreDetalle[]> {
  const [semestres, tarifarios] = await Promise.all([
    listarSemestres(),

    listarTarifarios(),
  ]);

  const mapaTarifarios = new Map(
    tarifarios.map((tarifario) => [tarifario.id, tarifario]),
  );

  return semestres.map((semestre) => {
    const tarifario = semestre.tarifario_id
      ? mapaTarifarios.get(semestre.tarifario_id)
      : undefined;

    if (semestre.tarifario_id && !tarifario) {
      throw new Error(
        "No se pudo recuperar el tarifario asociado al semestre.",
      );
    }

    return {
      ...semestre,

      tarifario: tarifario
        ? {
            id: tarifario.id,

            nombre: tarifario.nombre,

            bloqueado_at: tarifario.bloqueado_at,
          }
        : null,
    };
  });
}

// =============================================
// VALIDAR IDENTIFICADORES UUID
// =============================================

function esUUIDSemestreValido(valor: string): boolean {
  return (
    typeof valor === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      valor,
    )
  );
}

// =============================================
// LISTAR TARIFARIOS DISPONIBLES POR SEMESTRE
// =============================================

export async function listarTarifariosDisponiblesSemestre(
  semestreId: string,
): Promise<TarifarioDisponibleSemestre[]> {
  // Validar identificador del semestre.

  if (!esUUIDSemestreValido(semestreId)) {
    throw new Error("El identificador del semestre no es válido.");
  }

  semestreId = semestreId.toLowerCase();

  // Recuperar informacion necesaria.

  const [semestres, tarifarios, materiales] = await Promise.all([
    listarSemestres(),

    listarTarifarios(),

    listarMaterialesAcademicos(),
  ]);

  // Verificar existencia del semestre.

  const semestreActual = semestres.find(
    (semestre) => semestre.id === semestreId,
  );

  if (!semestreActual) {
    throw new Error("El semestre seleccionado no existe.");
  }

  // Construir las combinaciones obligatorias
  // de responsabilidades y tramos.

  const clavesRequeridas = new Set(
    materiales.flatMap((material) =>
      TRAMOS_CREDITOS.map((tramo) => `${material.id}:${tramo}`),
    ),
  );

  // Identificar las asociaciones existentes.

  const mapaSemestres = new Map<string, Semestre>();

  for (const semestre of semestres) {
    if (semestre.tarifario_id) {
      mapaSemestres.set(
        semestre.tarifario_id,

        semestre,
      );
    }
  }

  // Evaluar cada tarifario.

  const resultado = await Promise.all(
    tarifarios.map(async (tarifario) => {
      const tarifas = await listarTarifasDetalle(tarifario.id);

      // Identificar las combinaciones
      // configuradas en el tarifario.

      const clavesConfiguradas = new Set(
        tarifas.map((tarifa) => `${tarifa.responsabilidad_id}:${tarifa.tramo}`),
      );

      // Verificar todas las tarifas requeridas.

      const completo =
        clavesRequeridas.size > 0 &&
        [...clavesRequeridas].every((clave) => clavesConfiguradas.has(clave));

      // Identificar semestre asociado.

      const semestreAsociado = mapaSemestres.get(tarifario.id);

      const asociadoAlActual = semestreAsociado?.id === semestreId;

      const asociadoAOtro =
        !!semestreAsociado && semestreAsociado.id !== semestreId;

      // Determinar estado.

      let estado: EstadoTarifarioSemestre;

      if (asociadoAOtro) {
        estado = "ocupado";
      } else if (tarifario.bloqueado_at) {
        estado = "protegido";
      } else if (!completo) {
        estado = "incompleto";
      } else if (asociadoAlActual) {
        estado = "asociado";
      } else {
        estado = "disponible";
      }

      // Determinar disponibilidad.

      const disponible = completo && !asociadoAOtro && !tarifario.bloqueado_at;

      return {
        id: tarifario.id,

        nombre: tarifario.nombre,

        bloqueado_at: tarifario.bloqueado_at,

        semestre_id: semestreAsociado?.id || null,

        semestre_codigo: semestreAsociado?.codigo || null,

        cantidad_tarifas: tarifas.length,

        cantidad_tarifas_requeridas: clavesRequeridas.size,

        completo,

        disponible,

        estado,
      };
    }),
  );

  return resultado;
}

// =============================================
// ASOCIAR TARIFARIO A UN SEMESTRE
// =============================================

export async function asociarTarifarioSemestre(
  datos: AsociarTarifarioSemestreInput,
): Promise<Semestre> {
  // ===========================================
  // 1. VALIDAR IDENTIFICADORES
  // ===========================================

  if (!esUUIDSemestreValido(datos.semestre_id)) {
    throw new Error("El identificador del semestre no es válido.");
  }

  if (
    datos.tarifario_id !== null &&
    !esUUIDSemestreValido(datos.tarifario_id)
  ) {
    throw new Error("El identificador del tarifario no es válido.");
  }

  const semestreId = datos.semestre_id.toLowerCase();

  const tarifarioId =
    datos.tarifario_id !== null ? datos.tarifario_id.toLowerCase() : null;

  // ===========================================
  // 2. CONSULTAR SEMESTRE ACTUAL
  // ===========================================

  const { data: semestreActual, error: errorConsulta } = await supabase

    .from("semestres")

    .select("*")

    .eq("id", semestreId)

    .single();

  if (errorConsulta) {
    throw errorConsulta;
  }

  const semestre = semestreActual as Semestre;

  // Si la asociacion no cambia,
  // devolver el registro actual.

  if (semestre.tarifario_id === tarifarioId) {
    return semestre;
  }

  // ===========================================
  // 3. VALIDAR PROTECCION DEL TARIFARIO ACTUAL
  // ===========================================

  if (semestre.tarifario_id) {
    const { data: tarifarioActual, error: errorTarifario } = await supabase

      .from("tarifarios")

      .select("id, bloqueado_at")

      .eq("id", semestre.tarifario_id)

      .single();

    if (errorTarifario) {
      throw errorTarifario;
    }

    if (tarifarioActual.bloqueado_at) {
      throw new Error(
        "El tarifario del semestre está protegido y no puede sustituirse.",
      );
    }
  }

  // ===========================================
  // 4. VALIDAR NUEVO TARIFARIO
  // ===========================================

  if (tarifarioId !== null) {
    const tarifarios = await listarTarifariosDisponiblesSemestre(semestreId);

    const seleccionado = tarifarios.find(
      (tarifario) => tarifario.id === tarifarioId,
    );

    if (!seleccionado) {
      throw new Error("El tarifario seleccionado no existe.");
    }

    if (seleccionado.estado === "ocupado") {
      throw new Error("El tarifario ya pertenece a otro semestre.");
    }

    if (seleccionado.bloqueado_at) {
      throw new Error("El tarifario está protegido por uso histórico.");
    }

    if (!seleccionado.completo) {
      throw new Error("El tarifario no tiene todas las tarifas requeridas.");
    }

    if (!seleccionado.disponible) {
      throw new Error("El tarifario no se encuentra disponible.");
    }
  }

  // ===========================================
  // 5. GUARDAR ASOCIACION
  // ===========================================

  // Verificar que la asociacion original no
  // haya cambiado durante la operacion.

  let consulta = supabase

    .from("semestres")

    .update({
      tarifario_id: tarifarioId,

      updated_at: new Date().toISOString(),
    })

    .eq("id", semestreId);

  if (semestre.tarifario_id === null) {
    consulta = consulta.is("tarifario_id", null);
  } else {
    consulta = consulta.eq(
      "tarifario_id",

      semestre.tarifario_id,
    );
  }

  const { data, error } = await consulta

    .select("*")

    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!data) {
    throw new Error(
      "La asociación del semestre cambió durante la operación. Actualiza la página e inténtalo nuevamente.",
    );
  }

  return data as Semestre;
}
