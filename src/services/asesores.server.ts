import { supabase } from "../lib/supabase.server";

import type {
  Asesor,
  ServicioAsesor,
  ServicioAsesorResumen,
  ServicioAsesorDetalle,
  HistorialServicioAsesor,
  DatosHistorialServicioAsesor,
  DesembolsoAsesor,
  CrearAsesorInput,
  ActualizarAsesorInput,
  CrearServiciosAsesorMasivoInput,
  ActualizarServicioAsesorInput,
  RegistrarDesembolsoAsesorInput,
  RegistrarDesembolsoAsesorAgrupadoInput,
  DesembolsoAsesorAgrupado,
  OperacionServiciosAsesor,
  ResolucionOperacionAsesor,
} from "../types/asesor";

import {
  validarTipoAsesor,
  validarEstadoAsesor,
  validarModalidadAsesoria,
  validarCantidadAsesoria,
  validarTarifaAsesoria,
  validarMontoAsesoria,
  validarMontoDesembolsoAsesor,
  validarCrearAsesorInput,
  validarActualizarAsesorInput,
  validarCrearServiciosAsesorMasivoInput,
  validarActualizarServicioAsesorInput,
  validarRegistrarDesembolsoAsesorInput,
  validarAjusteServicioAsesor,
  validarRegistrarDesembolsoAsesorAgrupadoInput,
  calcularAsesoria,
  calcularTotalAsesoria,
  verificarHistorialDesembolsosAsesor,
} from "../utils/asesores";

import { validarEstadoAdministrativo } from "../utils/remuneraciones";

import { validarIdTrabajoRealizado } from "../utils/trabajos-realizados";

import { centimosASolesTexto, solesACentimos } from "../utils/moneda";

// =============================================
// CONFIGURACION
// =============================================

const TAMANO_PAGINA = 500;

const COLUMNAS_ASESOR = `
    id,
    tipo_asesor,
    docente_id,
    nombres,
    apellidos,
    razon_social,
    activo,
    created_at,
    updated_at
`;

const COLUMNAS_SERVICIO = `
    id,
    asesor_id,
    grupo_id,
    semestre_id,
    escuela_id,
    modalidad,
    cantidad,
    monto_unitario,
    monto_total,
    monto_desembolsado,
    estado_administrativo,
    descripcion,
    observacion,
    created_at,
    updated_at
`;

const COLUMNAS_DESEMBOLSO = `
    id,
    pago_asesor_id,
    operacion_id,
    grupo_id,
    fecha,
    monto,
    referencia,
    observacion,
    created_at,
    updated_at
`;

// =============================================
// TIPOS INTERNOS
// =============================================

type AsesorBD = Omit<Asesor, "nombre_completo">;

interface DocenteBD {
  id: string;
  nombres: string;
  apellidos: string;
}

interface SemestreBD {
  id: string;
  codigo: string;
}

interface FacultadBD {
  id: string;
  nombre: string;
}

interface EscuelaBD {
  id: string;
  nombre: string;
  facultad_id: string;
}

type ServicioAsesorBD = Omit<
  ServicioAsesor,
  "monto_unitario" | "monto_total" | "monto_desembolsado"
> & {
  monto_unitario: string | number;
  monto_total: string | number;
  monto_desembolsado: string | number;
};

type DesembolsoAsesorBD = Omit<DesembolsoAsesor, "monto"> & {
  monto: string | number;
};

type DatosHistorialBD = Omit<
  DatosHistorialServicioAsesor,
  "monto_unitario" | "monto_total"
> & {
  monto_unitario: string | number;
  monto_total: string | number;
};

type HistorialServicioAsesorBD = Omit<
  HistorialServicioAsesor,
  "datos_anteriores" | "datos_nuevos"
> & {
  datos_anteriores: DatosHistorialBD | null;
  datos_nuevos: DatosHistorialBD;
};

// =============================================
// CONSULTAS PAGINADAS
// =============================================

async function consultarTabla<T>(
  tabla: string,
  columnas: string,
  filtro?: {
    columna: string;
    valor: string;
  },
): Promise<T[]> {
  const resultado: T[] = [];
  let inicio = 0;

  while (true) {
    let consulta = supabase.from(tabla).select(columnas);

    if (filtro) {
      consulta = consulta.eq(filtro.columna, filtro.valor);
    }

    const { data, error } = await consulta
      .order("id", { ascending: true })
      .range(inicio, inicio + TAMANO_PAGINA - 1);

    if (error) {
      throw new Error(error.message);
    }

    const registros = (data ?? []) as unknown as T[];

    resultado.push(...registros);

    if (registros.length < TAMANO_PAGINA) {
      break;
    }

    inicio += TAMANO_PAGINA;
  }

  return resultado;
}

// =============================================
// CONSULTAR REGISTRO INDIVIDUAL
// =============================================

async function consultarRegistro<T>(
  tabla: string,
  columnas: string,
  columna: string,
  valor: string,
): Promise<T | null> {
  const { data, error } = await supabase
    .from(tabla)
    .select(columnas)
    .eq(columna, valor)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return data ? (data as unknown as T) : null;
}

// =============================================
// NORMALIZAR ASESOR
// =============================================

function normalizarAsesor(
  registro: AsesorBD,
  docentes: ReadonlyMap<string, DocenteBD>,
): Asesor {
  const tipo = validarTipoAsesor(registro.tipo_asesor);

  let nombreCompleto: string;

  if (tipo === "docente") {
    const docente = registro.docente_id
      ? docentes.get(registro.docente_id)
      : undefined;

    if (!docente) {
      throw new Error("DOCENTE_ASESOR_INCONSISTENTE");
    }

    nombreCompleto = `${docente.nombres} ${docente.apellidos}`.trim();
  } else if (tipo === "persona_externa") {
    if (!registro.nombres?.trim() || !registro.apellidos?.trim()) {
      throw new Error("NOMBRE_ASESOR_REQUERIDO");
    }

    nombreCompleto = `${registro.nombres} ${registro.apellidos}`.trim();
  } else {
    nombreCompleto = registro.razon_social?.trim() ?? "";

    if (!nombreCompleto) {
      throw new Error("RAZON_SOCIAL_REQUERIDA");
    }
  }

  return {
    ...registro,

    tipo_asesor: tipo,

    activo: validarEstadoAsesor(registro.activo),

    nombre_completo: nombreCompleto,
  };
}

// =============================================
// NORMALIZAR SERVICIO
// =============================================

function normalizarServicioAsesor(registro: ServicioAsesorBD): ServicioAsesor {
  const resultado = calcularAsesoria({
    cantidad: registro.cantidad,

    monto_unitario: centimosASolesTexto(
      validarTarifaAsesoria(registro.monto_unitario),
    ),

    monto_desembolsado: String(registro.monto_desembolsado),
  });

  if (
    solesACentimos(resultado.monto_total) !==
    validarMontoAsesoria(registro.monto_total)
  ) {
    throw new Error("SERVICIO_ASESOR_ECONOMICAMENTE_INCONSISTENTE");
  }

  return {
    ...registro,

    modalidad: validarModalidadAsesoria(registro.modalidad),

    cantidad: resultado.cantidad,

    monto_unitario: resultado.monto_unitario,

    monto_total: resultado.monto_total,

    monto_desembolsado: resultado.monto_desembolsado,

    estado_administrativo: validarEstadoAdministrativo(
      registro.estado_administrativo,
    ),
  };
}

// =============================================
// NORMALIZAR DESEMBOLSO
// =============================================

function normalizarDesembolsoAsesor(
  registro: DesembolsoAsesorBD,
): DesembolsoAsesor {
  return {
    ...registro,

    monto: centimosASolesTexto(validarMontoDesembolsoAsesor(registro.monto)),
  };
}

// =============================================
// NORMALIZAR HISTORIAL
// =============================================

function normalizarDatosHistorial(
  registro: DatosHistorialBD,
): DatosHistorialServicioAsesor {
  const cantidad = validarCantidadAsesoria(registro.cantidad);

  const tarifa = centimosASolesTexto(
    validarTarifaAsesoria(registro.monto_unitario),
  );

  const total = centimosASolesTexto(validarMontoAsesoria(registro.monto_total));

  if (calcularTotalAsesoria(cantidad, tarifa) !== total) {
    throw new Error("HISTORIAL_ASESORIA_INCONSISTENTE");
  }

  return {
    modalidad: validarModalidadAsesoria(registro.modalidad),

    cantidad,

    monto_unitario: tarifa,

    monto_total: total,

    observacion: registro.observacion,
  };
}

function normalizarHistorial(
  registro: HistorialServicioAsesorBD,
): HistorialServicioAsesor {
  return {
    ...registro,

    datos_anteriores:
      registro.datos_anteriores === null
        ? null
        : normalizarDatosHistorial(registro.datos_anteriores),

    datos_nuevos: normalizarDatosHistorial(registro.datos_nuevos),
  };
}

// =============================================
// LISTAR CATALOGO DE ASESORES
// =============================================

export async function listarAsesores(): Promise<Asesor[]> {
  const [registros, docentes] = await Promise.all([
    consultarTabla<AsesorBD>("asesores", COLUMNAS_ASESOR),

    consultarTabla<DocenteBD>("docentes", "id,nombres,apellidos"),
  ]);

  const mapaDocentes = new Map(
    docentes.map((docente) => [docente.id, docente]),
  );

  return registros
    .map((registro) => normalizarAsesor(registro, mapaDocentes))
    .sort((a, b) => a.nombre_completo.localeCompare(b.nombre_completo, "es"));
}

// =============================================
// OBTENER ASESOR POR ID
// =============================================

export async function obtenerAsesorPorId(
  asesorId: string,
): Promise<Asesor | null> {
  const id = validarIdTrabajoRealizado(asesorId);

  const registro = await consultarRegistro<AsesorBD>(
    "asesores",
    COLUMNAS_ASESOR,
    "id",
    id,
  );

  if (!registro) {
    return null;
  }

  const docentes = new Map<string, DocenteBD>();

  if (registro.docente_id) {
    const docente = await consultarRegistro<DocenteBD>(
      "docentes",
      "id,nombres,apellidos",
      "id",
      registro.docente_id,
    );

    if (docente) {
      docentes.set(docente.id, docente);
    }
  }

  return normalizarAsesor(registro, docentes);
}

// =============================================
// CATALOGOS PARA FORMULARIOS
// =============================================

export async function listarCatalogosAsesores() {
  const [asesores, docentes, semestres, facultades, escuelas] =
    await Promise.all([
      listarAsesores(),

      consultarTabla<DocenteBD>("docentes", "id,nombres,apellidos"),

      consultarTabla<SemestreBD>("semestres", "id,codigo"),

      consultarTabla<FacultadBD>("facultades", "id,nombre"),

      consultarTabla<EscuelaBD>("escuelas", "id,nombre,facultad_id"),
    ]);

  const docentesVinculados = new Set(
    asesores
      .map((asesor) => asesor.docente_id)
      .filter((id): id is string => id !== null),
  );

  return {
    asesores,

    docentes: docentes
      .map((docente) => ({
        ...docente,

        nombre_completo: `${docente.nombres} ${docente.apellidos}`.trim(),

        registrado_como_asesor: docentesVinculados.has(docente.id),
      }))
      .sort((a, b) => a.nombre_completo.localeCompare(b.nombre_completo, "es")),

    semestres: semestres.sort((a, b) => b.codigo.localeCompare(a.codigo)),

    facultades: facultades.sort((a, b) =>
      a.nombre.localeCompare(b.nombre, "es"),
    ),

    escuelas: escuelas.sort((a, b) => a.nombre.localeCompare(b.nombre, "es")),
  };
}

// =============================================
// CREAR ASESOR
// =============================================

export async function crearAsesor(entrada: CrearAsesorInput): Promise<Asesor> {
  const datos = validarCrearAsesorInput(entrada);

  const { data, error } = await supabase.rpc("crear_asesor_transaccional", {
    p_tipo_asesor: datos.tipo_asesor,

    p_docente_id: datos.docente_id,

    p_nombres: datos.nombres,

    p_apellidos: datos.apellidos,

    p_razon_social: datos.razon_social,
  });

  if (error) {
    throw new Error(error.message);
  }

  const asesor = await obtenerAsesorPorId(validarIdTrabajoRealizado(data));

  if (!asesor) {
    throw new Error("ASESOR_REGISTRADO_NO_ENCONTRADO");
  }

  return asesor;
}

// =============================================
// ACTUALIZAR ASESOR
// =============================================

export async function actualizarAsesor(
  entrada: ActualizarAsesorInput,
): Promise<Asesor> {
  const datos = validarActualizarAsesorInput(entrada);

  const actual = await obtenerAsesorPorId(datos.id);

  if (!actual) {
    throw new Error("ASESOR_NO_ENCONTRADO");
  }

  // Validar la identidad segun el tipo
  // que ya tiene registrado el asesor.

  const identidad = validarCrearAsesorInput({
    tipo_asesor: actual.tipo_asesor,

    docente_id: actual.docente_id,

    nombres: datos.nombres,

    apellidos: datos.apellidos,

    razon_social: datos.razon_social,
  });

  const { data, error } = await supabase.rpc(
    "actualizar_asesor_transaccional",
    {
      p_asesor_id: datos.id,

      p_updated_at_esperado: datos.updated_at_esperado,

      p_nombres: identidad.nombres,

      p_apellidos: identidad.apellidos,

      p_razon_social: identidad.razon_social,

      p_activo: datos.activo,
    },
  );

  if (error) {
    throw new Error(error.message);
  }

  const asesor = await obtenerAsesorPorId(validarIdTrabajoRealizado(data));

  if (!asesor) {
    throw new Error("ASESOR_REGISTRADO_NO_ENCONTRADO");
  }

  return asesor;
}

// =============================================
// OBTENER SERVICIO POR ID
// =============================================

export async function obtenerServicioAsesorPorId(
  servicioId: string,
): Promise<ServicioAsesor | null> {
  const id = validarIdTrabajoRealizado(servicioId);

  const registro = await consultarRegistro<ServicioAsesorBD>(
    "pagos_asesores",
    COLUMNAS_SERVICIO,
    "id",
    id,
  );

  return registro ? normalizarServicioAsesor(registro) : null;
}

// =============================================
// CONSTRUIR RESUMEN INSTITUCIONAL
// =============================================

function construirResumenServicio(
  servicio: ServicioAsesor,

  asesor: Asesor,

  semestre: SemestreBD,

  escuela: EscuelaBD,

  facultad: FacultadBD,
): ServicioAsesorResumen {
  const calculo = calcularAsesoria({
    cantidad: servicio.cantidad,

    monto_unitario: servicio.monto_unitario,

    monto_desembolsado: servicio.monto_desembolsado,
  });

  return {
    ...servicio,

    asesor_nombre: asesor.nombre_completo,

    tipo_asesor: asesor.tipo_asesor,

    asesor_activo: asesor.activo,

    semestre_codigo: semestre.codigo,

    facultad_id: facultad.id,

    facultad_nombre: facultad.nombre,

    escuela_nombre: escuela.nombre,

    saldo_pendiente: calculo.saldo_pendiente,

    estado_pago: calculo.estado_pago,
  };
}

// =============================================
// LISTAR SERVICIOS DE ASESORIA
// =============================================

export async function listarServiciosAsesores(): Promise<
  ServicioAsesorResumen[]
> {
  const [registros, asesores, semestres, escuelas, facultades] =
    await Promise.all([
      consultarTabla<ServicioAsesorBD>("pagos_asesores", COLUMNAS_SERVICIO),

      listarAsesores(),

      consultarTabla<SemestreBD>("semestres", "id,codigo"),

      consultarTabla<EscuelaBD>("escuelas", "id,nombre,facultad_id"),

      consultarTabla<FacultadBD>("facultades", "id,nombre"),
    ]);

  const mapaAsesores = new Map(asesores.map((a) => [a.id, a]));

  const mapaSemestres = new Map(semestres.map((s) => [s.id, s]));

  const mapaEscuelas = new Map(escuelas.map((e) => [e.id, e]));

  const mapaFacultades = new Map(facultades.map((f) => [f.id, f]));

  return registros
    .map((registro) => {
      const servicio = normalizarServicioAsesor(registro);

      const asesor = mapaAsesores.get(servicio.asesor_id);

      const semestre = mapaSemestres.get(servicio.semestre_id);

      const escuela = mapaEscuelas.get(servicio.escuela_id);

      const facultad = escuela
        ? mapaFacultades.get(escuela.facultad_id)
        : undefined;

      if (!asesor || !semestre || !escuela || !facultad) {
        throw new Error("RELACION_SERVICIO_ASESOR_INCONSISTENTE");
      }

      return construirResumenServicio(
        servicio,
        asesor,
        semestre,
        escuela,
        facultad,
      );
    })
    .sort(
      (a, b) =>
        b.semestre_codigo.localeCompare(a.semestre_codigo) ||
        a.asesor_nombre.localeCompare(b.asesor_nombre, "es") ||
        a.escuela_nombre.localeCompare(b.escuela_nombre, "es") ||
        a.id.localeCompare(b.id),
    );
}

// =============================================
// CREAR SERVICIOS MASIVOS
// =============================================

export async function crearServiciosAsesorMasivo(
  entrada: CrearServiciosAsesorMasivoInput,
): Promise<string[]> {
  const datos = validarCrearServiciosAsesorMasivoInput(entrada);

  const { data, error } = await supabase.rpc(
    "crear_servicios_asesor_idempotente",
    {
      p_operacion_id: datos.operacion_id,

      p_asesor_id: datos.asesor_id,

      p_semestre_id: datos.semestre_id,

      p_servicios: datos.servicios,
    },
  );

  if (error) {
    throw new Error(error.message);
  }

  if (!Array.isArray(data) || data.length !== datos.servicios.length) {
    throw new Error("RESULTADO_SERVICIOS_ASESOR_INVALIDO");
  }

  const identificadores = data.map((id) => validarIdTrabajoRealizado(id));

  if (new Set(identificadores).size !== identificadores.length) {
    throw new Error("RESULTADO_SERVICIOS_ASESOR_INVALIDO");
  }

  return identificadores;
}

// =============================================
// ACTUALIZAR SERVICIO
// =============================================

export async function actualizarServicioAsesor(
  entrada: ActualizarServicioAsesorInput,
): Promise<ServicioAsesor> {
  const datos = validarActualizarServicioAsesorInput(entrada);

  const actual = await obtenerServicioAsesorPorId(datos.id);

  if (!actual) {
    throw new Error("SERVICIO_ASESOR_NO_ENCONTRADO");
  }

  validarAjusteServicioAsesor(actual, datos);

  const { data, error } = await supabase.rpc(
    "actualizar_servicio_asesor_transaccional",
    {
      p_pago_asesor_id: datos.id,

      p_updated_at_esperado: datos.updated_at_esperado,

      p_modalidad: datos.modalidad,

      p_cantidad: datos.cantidad,

      p_monto_unitario: datos.monto_unitario,

      p_descripcion: datos.descripcion,

      p_observacion: datos.observacion,

      p_estado_administrativo: datos.estado_administrativo,
    },
  );

  if (error) {
    throw new Error(error.message);
  }

  const servicio = await obtenerServicioAsesorPorId(
    validarIdTrabajoRealizado(data),
  );

  if (!servicio) {
    throw new Error("SERVICIO_ASESOR_REGISTRADO_NO_ENCONTRADO");
  }

  return servicio;
}

// =============================================
// HISTORIAL DE MODIFICACIONES
// =============================================

export async function listarHistorialServicioAsesor(
  servicioId: string,
): Promise<HistorialServicioAsesor[]> {
  const id = validarIdTrabajoRealizado(servicioId);

  const registros = await consultarTabla<HistorialServicioAsesorBD>(
    "pagos_asesores_historial",

    `
                id,
                pago_asesor_id,
                tipo_operacion,
                datos_anteriores,
                datos_nuevos,
                created_at
            `,

    {
      columna: "pago_asesor_id",
      valor: id,
    },
  );

  return registros
    .map(normalizarHistorial)
    .sort(
      (a, b) =>
        b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id),
    );
}

// =============================================
// HISTORIAL DE DESEMBOLSOS
// =============================================

export async function listarDesembolsosAsesor(
  servicioId: string,
): Promise<DesembolsoAsesor[]> {
  const id = validarIdTrabajoRealizado(servicioId);

  const registros = await consultarTabla<DesembolsoAsesorBD>(
    "desembolsos_asesores",

    COLUMNAS_DESEMBOLSO,

    {
      columna: "pago_asesor_id",
      valor: id,
    },
  );

  return registros
    .map(normalizarDesembolsoAsesor)
    .sort(
      (a, b) =>
        b.fecha.localeCompare(a.fecha) ||
        b.created_at.localeCompare(a.created_at) ||
        b.id.localeCompare(a.id),
    );
}

// =============================================
// CONSULTAR DESEMBOLSO POR ID
// =============================================

export async function obtenerDesembolsoAsesorPorId(
  desembolsoId: string,
): Promise<DesembolsoAsesor | null> {
  const id = validarIdTrabajoRealizado(desembolsoId);

  const registro = await consultarRegistro<DesembolsoAsesorBD>(
    "desembolsos_asesores",
    COLUMNAS_DESEMBOLSO,
    "id",
    id,
  );

  return registro ? normalizarDesembolsoAsesor(registro) : null;
}

// =============================================
// CONSULTAR OPERACION DE DESEMBOLSO
// =============================================

export async function obtenerDesembolsoAsesorPorOperacion(
  operacionId: string,
): Promise<DesembolsoAsesor | null> {
  const id = validarIdTrabajoRealizado(operacionId);

  const registro = await consultarRegistro<DesembolsoAsesorBD>(
    "desembolsos_asesores",
    COLUMNAS_DESEMBOLSO,
    "operacion_id",
    id,
  );

  return registro ? normalizarDesembolsoAsesor(registro) : null;
}

// =============================================
// REGISTRAR DESEMBOLSO
// =============================================

export async function registrarDesembolsoAsesor(
  entrada: RegistrarDesembolsoAsesorInput,
): Promise<DesembolsoAsesor> {
  const datos = validarRegistrarDesembolsoAsesorInput(entrada);

  const { data, error } = await supabase.rpc(
    "registrar_desembolso_asesor_transaccional",
    {
      p_pago_asesor_id: datos.pago_asesor_id,

      p_updated_at_esperado: datos.updated_at_esperado,

      p_operacion_id: datos.operacion_id,

      p_fecha: datos.fecha,

      p_monto: datos.monto,

      p_referencia: datos.referencia,

      p_observacion: datos.observacion,
    },
  );

  if (error) {
    throw new Error(error.message);
  }

  const desembolso = await obtenerDesembolsoAsesorPorId(
    validarIdTrabajoRealizado(data),
  );

  if (!desembolso) {
    throw new Error("DESEMBOLSO_ASESOR_REGISTRADO_NO_ENCONTRADO");
  }

  return desembolso;
}

// =============================================
// CONSULTAR DETALLE COMPLETO
// =============================================

export async function obtenerDetalleServicioAsesor(
  servicioId: string,
): Promise<ServicioAsesorDetalle | null> {
  const id = validarIdTrabajoRealizado(servicioId);

  for (let intento = 0; intento < 2; intento++) {
    const servicio = await obtenerServicioAsesorPorId(id);

    if (!servicio) {
      return null;
    }

    const [asesor, semestre, escuela, historial, desembolsos] =
      await Promise.all([
        obtenerAsesorPorId(servicio.asesor_id),

        consultarRegistro<SemestreBD>(
          "semestres",
          "id,codigo",
          "id",
          servicio.semestre_id,
        ),

        consultarRegistro<EscuelaBD>(
          "escuelas",
          "id,nombre,facultad_id",
          "id",
          servicio.escuela_id,
        ),

        listarHistorialServicioAsesor(id),

        listarDesembolsosAsesor(id),
      ]);

    const facultad = escuela
      ? await consultarRegistro<FacultadBD>(
          "facultades",
          "id,nombre",
          "id",
          escuela.facultad_id,
        )
      : null;

    if (!asesor || !semestre || !escuela || !facultad) {
      throw new Error("RELACION_SERVICIO_ASESOR_INCONSISTENTE");
    }

    const actual = await obtenerServicioAsesorPorId(id);

    if (!actual) {
      return null;
    }

    if (actual.updated_at !== servicio.updated_at) {
      continue;
    }

    verificarHistorialDesembolsosAsesor(desembolsos, actual.monto_desembolsado);

    const ultimo = historial[0];

    if (
      !ultimo ||
      ultimo.datos_nuevos.monto_total !== actual.monto_total ||
      ultimo.datos_nuevos.cantidad !== actual.cantidad ||
      ultimo.datos_nuevos.modalidad !== actual.modalidad ||
      ultimo.datos_nuevos.monto_unitario !== actual.monto_unitario
    ) {
      throw new Error("HISTORIAL_ASESORIA_INCONSISTENTE");
    }

    return {
      ...construirResumenServicio(actual, asesor, semestre, escuela, facultad),

      historial,

      desembolsos,

      total_desembolsos: desembolsos.length,
    };
  }

  throw new Error("DETALLE_ASESORIA_DESACTUALIZADO");
}

// =============================================
// CONSULTAR OPERACION DE SERVICIOS MASIVOS
// =============================================

export async function obtenerOperacionServiciosAsesor(
  operacionId: string,
): Promise<OperacionServiciosAsesor | null> {
  const id = validarIdTrabajoRealizado(operacionId);

  const registro = await consultarRegistro<OperacionServiciosAsesor>(
    "operaciones_servicios_asesores",
    "id,asesor_id,semestre_id,servicios,servicios_ids,created_at",
    "id",
    id,
  );

  if (!registro) {
    return null;
  }

  const datos = validarCrearServiciosAsesorMasivoInput({
    operacion_id: registro.id,
    asesor_id: registro.asesor_id,
    semestre_id: registro.semestre_id,
    servicios: registro.servicios,
  });

  if (
    !Array.isArray(registro.servicios_ids) ||
    registro.servicios_ids.length !== datos.servicios.length
  ) {
    throw new Error("OPERACION_SERVICIOS_ASESOR_INCONSISTENTE");
  }

  const ids = registro.servicios_ids.map((id) => validarIdTrabajoRealizado(id));

  if (new Set(ids).size !== ids.length) {
    throw new Error("OPERACION_SERVICIOS_ASESOR_INCONSISTENTE");
  }

  return {
    id: registro.id,
    asesor_id: datos.asesor_id,
    semestre_id: datos.semestre_id,
    servicios: datos.servicios,
    servicios_ids: ids,
    created_at: registro.created_at,
  };
}

// =============================================
// CONSULTAR DESEMBOLSO AGRUPADO
// =============================================

type DesembolsoAgrupadoBD = Omit<
  DesembolsoAsesorAgrupado,
  "monto_total" | "distribucion"
> & {
  monto_total: string | number;
  distribucion: unknown;
};

export async function obtenerDesembolsoAsesorAgrupado(
  operacionId: string,
): Promise<DesembolsoAsesorAgrupado | null> {
  const id = validarIdTrabajoRealizado(operacionId);

  const registro = await consultarRegistro<DesembolsoAgrupadoBD>(
    "desembolsos_asesores_grupos",
    "id,asesor_id,semestre_id,fecha,monto_total,referencia,observacion,distribucion,created_at",
    "id",
    id,
  );

  if (!registro) {
    return null;
  }

  const datos = validarRegistrarDesembolsoAsesorAgrupadoInput({
    operacion_id: registro.id,
    asesor_id: registro.asesor_id,
    semestre_id: registro.semestre_id,
    fecha: registro.fecha,
    monto_total: String(registro.monto_total),
    referencia: registro.referencia,
    observacion: registro.observacion,
    distribucion: registro.distribucion,
  });

  return {
    id: registro.id,
    asesor_id: datos.asesor_id,
    semestre_id: datos.semestre_id,
    fecha: datos.fecha,
    monto_total: datos.monto_total,
    referencia: datos.referencia,
    observacion: datos.observacion,
    distribucion: datos.distribucion,
    created_at: registro.created_at,
  };
}

// =============================================
// REGISTRAR DESEMBOLSO AGRUPADO
// =============================================

export async function registrarDesembolsoAsesorAgrupado(
  entrada: RegistrarDesembolsoAsesorAgrupadoInput,
): Promise<DesembolsoAsesorAgrupado> {
  const datos = validarRegistrarDesembolsoAsesorAgrupadoInput(entrada);

  const { data, error } = await supabase.rpc(
    "registrar_desembolso_asesor_agrupado",
    {
      p_operacion_id: datos.operacion_id,

      p_asesor_id: datos.asesor_id,

      p_semestre_id: datos.semestre_id,

      p_fecha: datos.fecha,

      p_monto_total: datos.monto_total,

      p_referencia: datos.referencia,

      p_observacion: datos.observacion,

      p_distribucion: datos.distribucion,
    },
  );

  if (error) {
    throw new Error(error.message);
  }

  const id = validarIdTrabajoRealizado(data);

  if (id !== datos.operacion_id) {
    throw new Error("RESULTADO_GRUPO_DESEMBOLSO_INVALIDO");
  }

  const desembolso = await obtenerDesembolsoAsesorAgrupado(id);

  if (!desembolso) {
    throw new Error("GRUPO_DESEMBOLSO_REGISTRADO_NO_ENCONTRADO");
  }

  return desembolso;
}

// =============================================
// CANCELAR OPERACION PENDIENTE
// =============================================

export async function cancelarOperacionAsesor(
  operacionId: string,
): Promise<ResolucionOperacionAsesor> {
  const id = validarIdTrabajoRealizado(operacionId);

  const { data, error } = await supabase.rpc(
    "cancelar_operacion_asesor_transaccional",
    {
      p_operacion_id: id,
    },
  );

  if (error) {
    throw new Error(error.message);
  }

  if (data !== "registrada" && data !== "cancelada") {
    throw new Error("RESOLUCION_OPERACION_ASESOR_INVALIDA");
  }

  return {
    operacion_id: id,
    estado: data,
  };
}
