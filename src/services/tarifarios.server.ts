import { supabase } from "../lib/supabase.server";

import {
  TRAMOS_CREDITOS,
  MONTO_UNITARIO_MAXIMO,
  CANTIDAD_REFERENCIA_MAXIMA,
  PRINCIPAL_MATERIALES_ACADEMICOS,
} from "../types/tarifario";

import type {
  Tarifario,
  Tarifa,
  TarifaDetalle,
  TramoCredito,
  ResumenTarifario,
  CrearTarifarioInput,
  ActualizarTarifarioInput,
  MaterialAcademicoTarifario,
  GuardarTarifaInput,
  GuardarTarifasInput,
  ResultadoGuardarTarifas,
  GrupoTarifaMaterial,
} from "../types/tarifario";

import { listarResponsabilidades } from "./asignaciones.server";

import {
  solesACentimos,
  centimosASoles,
  calcularSubtotalCentimos,
} from "../utils/moneda";

// =============================================
// CONSULTAR TARIFARIOS
// =============================================

export async function listarTarifarios(): Promise<Tarifario[]> {
  const { data, error } = await supabase
    .from("tarifarios")
    .select(
      `
  id,
  nombre,
  bloqueado_at,
  created_at,
  updated_at
`,
    )
    .order("nombre", {
      ascending: true,
    });

  if (error) {
    throw error;
  }

  return (data || []) as Tarifario[];
}

// =============================================
// CONSULTAR UN TARIFARIO ESPECÍFICO
// =============================================

export async function obtenerTarifario(id: string): Promise<Tarifario | null> {
  const { data, error } = await supabase
    .from("tarifarios")
    .select(
      `
  id,
  nombre,
  bloqueado_at,
  created_at,
  updated_at
`,
    )
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data as Tarifario | null;
}

// =============================================
// CONSULTAR TARIFAS DE UN TARIFARIO
// =============================================

export async function listarTarifas(tarifarioId: string): Promise<Tarifa[]> {
  const { data, error } = await supabase
    .from("tarifas")
    .select(
      `
      id,
      tarifario_id,
      responsabilidad_id,
      tramo,
      monto_unitario,
      cantidad_referencia,
      created_at,
      updated_at
    `,
    )
    .eq("tarifario_id", tarifarioId)
    .order("responsabilidad_id")
    .order("tramo");

  if (error) {
    throw error;
  }

  return (data || []) as Tarifa[];
}

// =============================================
// CONSULTAR TARIFAS CON SU RESPONSABILIDAD
// =============================================

export async function listarTarifasDetalle(
  tarifarioId: string,
): Promise<TarifaDetalle[]> {
  const [tarifas, responsabilidades] = await Promise.all([
    listarTarifas(tarifarioId),
    listarResponsabilidades(),
  ]);

  const mapaResponsabilidades = new Map(
    responsabilidades.map((responsabilidad) => [
      responsabilidad.id,
      responsabilidad,
    ]),
  );

  const tarifasDetalle = tarifas.map((tarifa) => {
    const responsabilidad = mapaResponsabilidades.get(
      tarifa.responsabilidad_id,
    );

    if (!responsabilidad) {
      throw new Error(
        "No se encontró la responsabilidad asociada a una tarifa.",
      );
    }

    return {
      ...tarifa,
      responsabilidad: {
        id: responsabilidad.id,
        principal: responsabilidad.principal,
        secundaria: responsabilidad.secundaria,
      },
    };
  });

  return tarifasDetalle.sort((a, b) => {
    const comparacion = a.responsabilidad.secundaria.localeCompare(
      b.responsabilidad.secundaria,
      "es",
      {
        sensitivity: "base",
      },
    );

    if (comparacion !== 0) {
      return comparacion;
    }

    return TRAMOS_CREDITOS.indexOf(a.tramo) - TRAMOS_CREDITOS.indexOf(b.tramo);
  });
}

// =============================================
// IDENTIFICAR EL TRAMO DE CRÉDITOS
// =============================================

export function obtenerTramoCredito(creditos: number): TramoCredito {
  if (
    !Number.isFinite(creditos) ||
    !Number.isInteger(creditos) ||
    creditos <= 0
  ) {
    throw new Error(
      "La cantidad de créditos debe ser un número entero mayor que cero.",
    );
  }

  if (creditos <= 2) {
    return "hasta_2";
  }

  if (creditos <= 5) {
    return "3_a_5";
  }

  return "6_o_mas";
}

// =============================================
// CALCULAR COSTOS REFERENCIALES POR TRAMO
// =============================================

export function calcularResumenTarifario(
  tarifas: Tarifa[],
): ResumenTarifario[] {
  const tarifariosUnicos = new Set(
    tarifas.map((tarifa) => tarifa.tarifario_id),
  );

  if (tarifariosUnicos.size > 1) {
    throw new Error("No se pueden combinar tarifas de diferentes tarifarios.");
  }

  const clavesTarifas = new Set<string>();

  for (const tarifa of tarifas) {
    const clave = `${tarifa.responsabilidad_id}:${tarifa.tramo}`;

    if (clavesTarifas.has(clave)) {
      throw new Error("Existen tarifas duplicadas en el cálculo referencial.");
    }

    clavesTarifas.add(clave);
  }

  return TRAMOS_CREDITOS.map((tramo) => {
    const tarifasTramo = tarifas.filter((tarifa) => tarifa.tramo === tramo);

    const materialesUnicos = new Set(
      tarifasTramo.map((tarifa) => tarifa.responsabilidad_id),
    );

    const costoCentimos = tarifasTramo.reduce<bigint>(
      (total, tarifa) =>
        total +
        calcularSubtotalCentimos(
          tarifa.monto_unitario,
          tarifa.cantidad_referencia,
        ),

      BigInt(0),
    );

    return {
      tramo,

      cantidad_materiales: materialesUnicos.size,

      costo_referencial: centimosASoles(costoCentimos),
    };
  });
}

// =============================================
// VALIDAR NOMBRE DE TARIFARIO
// =============================================

function validarNombreTarifario(nombre: string): string {
  const nombreNormalizado = nombre.trim();

  const longitud = Array.from(nombreNormalizado).length;

  if (longitud < 3 || longitud > 120) {
    throw new Error(
      "El nombre del tarifario debe tener entre " + "3 y 120 caracteres.",
    );
  }

  return nombreNormalizado;
}

// =============================================
// CREAR O DUPLICAR TARIFARIO
// =============================================

export async function crearTarifario(
  datos: CrearTarifarioInput,
): Promise<string> {
  const nombre = validarNombreTarifario(datos.nombre);

  const { data, error } = await supabase.rpc("crear_tarifario_transaccional", {
    p_nombre: nombre,
    p_tarifario_origen_id: datos.tarifario_origen_id || null,
  });

  if (error) {
    throw error;
  }

  if (typeof data !== "string" || !data) {
    throw new Error(
      "No se recibió el identificador " + "del tarifario creado.",
    );
  }

  return data;
}

// =============================================
// ACTUALIZAR NOMBRE DEL TARIFARIO
// =============================================

export async function actualizarTarifario(
  id: string,
  datos: ActualizarTarifarioInput,
): Promise<Tarifario> {
  const nombre = validarNombreTarifario(datos.nombre);

  const { data, error } = await supabase
    .from("tarifarios")
    .update({
      nombre,
    })
    .eq("id", id)
    .select(
      `
      id,
      nombre,
      bloqueado_at,
      created_at,
      updated_at
    `,
    )
    .single();

  if (error) {
    throw error;
  }

  return data as Tarifario;
}

// =============================================
// VERIFICAR PROTECCIÓN HISTÓRICA
// =============================================

export async function tarifarioEstaProtegido(id: string): Promise<boolean> {
  const tarifario = await obtenerTarifario(id);

  if (!tarifario) {
    throw new Error("El tarifario seleccionado no existe.");
  }

  return tarifario.bloqueado_at !== null;
}

// =============================================
// CONSULTAR MATERIALES ACADÉMICOS DISPONIBLES
// =============================================

export async function listarMaterialesAcademicos(): Promise<
  MaterialAcademicoTarifario[]
> {
  const responsabilidades = await listarResponsabilidades();

  return responsabilidades

    .filter(
      (responsabilidad) =>
        responsabilidad.principal === PRINCIPAL_MATERIALES_ACADEMICOS,
    )

    .map((responsabilidad) => ({
      id: responsabilidad.id,
      principal: responsabilidad.principal,
      secundaria: responsabilidad.secundaria,
    }))

    .sort((a, b) =>
      a.secundaria.localeCompare(b.secundaria, "es", {
        sensitivity: "base",
      }),
    );
}

// =============================================
// AGRUPAR TODOS LOS MATERIALES Y SUS TARIFAS
// =============================================

export async function listarGruposTarifas(
  tarifarioId: string,
): Promise<GrupoTarifaMaterial[]> {
  const [materiales, tarifas] = await Promise.all([
    listarMaterialesAcademicos(),
    listarTarifasDetalle(tarifarioId),
  ]);

  const mapaGrupos = new Map<string, GrupoTarifaMaterial>();

  // Incorporar todos los materiales disponibles,
  // incluso cuando no tengan tarifas registradas.

  for (const material of materiales) {
    mapaGrupos.set(material.id, {
      id: material.id,
      nombre: material.secundaria,
      tarifas: {},
    });
  }

  // Incorporar las tarifas existentes.

  for (const tarifa of tarifas) {
    let grupo = mapaGrupos.get(tarifa.responsabilidad_id);

    // Conservar la visualización de registros
    // existentes que ya no pertenezcan al
    // catálogo actual.

    if (!grupo) {
      grupo = {
        id: tarifa.responsabilidad_id,
        nombre: tarifa.responsabilidad.secundaria,
        tarifas: {},
      };

      mapaGrupos.set(grupo.id, grupo);
    }

    grupo.tarifas[tarifa.tramo] = tarifa;
  }

  return Array.from(mapaGrupos.values());
}

// =============================================
// VALIDAR IDENTIFICADORES UUID
// =============================================

function esUUIDValido(valor: string): boolean {
  const patronUUID =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  return patronUUID.test(valor);
}

// =============================================
// VALIDAR UNA TARIFA
// =============================================

function validarTarifa(tarifa: GuardarTarifaInput): GuardarTarifaInput {
  if (!esUUIDValido(tarifa.responsabilidad_id)) {
    throw new Error("La responsabilidad seleccionada no es válida.");
  }

  if (!TRAMOS_CREDITOS.includes(tarifa.tramo)) {
    throw new Error("El tramo de créditos no es válido.");
  }

  const monto = tarifa.monto_unitario;

  const cantidad = tarifa.cantidad_referencia;

  // Validar monto unitario.

  if (!Number.isFinite(monto) || monto < 0 || monto > MONTO_UNITARIO_MAXIMO) {
    throw new Error("El monto unitario no es válido.");
  }

  // Validar precisión monetaria mediante
  // la utilidad central de SIMRA.

  solesACentimos(monto);

  // Validar cantidad de referencia.

  if (
    !Number.isInteger(cantidad) ||
    cantidad <= 0 ||
    cantidad > CANTIDAD_REFERENCIA_MAXIMA
  ) {
    throw new Error(
      "La cantidad de referencia debe ser " +
        "un número entero mayor que cero.",
    );
  }

  return {
    responsabilidad_id: tarifa.responsabilidad_id.toLowerCase(),

    tramo: tarifa.tramo,

    monto_unitario: monto,

    cantidad_referencia: cantidad,
  };
}

// =============================================
// GUARDAR TARIFAS TRANSACCIONALMENTE
// =============================================

export async function guardarTarifas(
  datos: GuardarTarifasInput,
): Promise<ResultadoGuardarTarifas> {
  // Validar el tarifario.

  if (!esUUIDValido(datos.tarifario_id)) {
    throw new Error("El tarifario seleccionado no es válido.");
  }

  // Validar existencia de tarifas.

  if (!Array.isArray(datos.tarifas) || datos.tarifas.length === 0) {
    throw new Error("No existen tarifas para guardar.");
  }

  // Validar todas las tarifas.

  const tarifasValidadas = datos.tarifas.map(validarTarifa);

  // Verificar que no existan duplicados.

  const clavesTarifas = new Set<string>();

  for (const tarifa of tarifasValidadas) {
    const clave = `${tarifa.responsabilidad_id}:${tarifa.tramo}`;

    if (clavesTarifas.has(clave)) {
      throw new Error("Existen tarifas duplicadas en la solicitud.");
    }

    clavesTarifas.add(clave);
  }

  // Validar las responsabilidades permitidas.

  const materiales = await listarMaterialesAcademicos();

  const materialesPermitidos = new Set(
    materiales.map((material) => material.id.toLowerCase()),
  );

  for (const tarifa of tarifasValidadas) {
    if (!materialesPermitidos.has(tarifa.responsabilidad_id)) {
      throw new Error(
        "Una de las responsabilidades no pertenece " +
          "al catálogo de materiales académicos.",
      );
    }
  }

  // Verificación preliminar del tarifario.

  const tarifario = await obtenerTarifario(datos.tarifario_id);

  if (!tarifario) {
    throw new Error("El tarifario seleccionado no existe.");
  }

  if (tarifario.bloqueado_at !== null) {
    throw new Error("TARIFARIO_PROTEGIDO");
  }

  // Ejecutar la función transaccional.
  // Supabase volverá a verificar el bloqueo
  // antes de realizar cualquier modificación.

  const { data, error } = await supabase.rpc("guardar_tarifas_transaccional", {
    p_tarifario_id: datos.tarifario_id,
    p_tarifas: tarifasValidadas,
  });

  if (error) {
    throw error;
  }

  // Validar el resultado retornado.

  if (
    typeof data !== "number" ||
    !Number.isInteger(data) ||
    data !== tarifasValidadas.length
  ) {
    throw new Error(
      "No se pudo confirmar la cantidad " + "de tarifas guardadas.",
    );
  }

  return {
    tarifario_id: datos.tarifario_id,
    cantidad_guardada: data,
  };
}
