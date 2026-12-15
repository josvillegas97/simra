// =====================================================
// SIMRA - MONITOREO ACADEMICO
// ETAPA 31.3.7 - API DE RECURSOS Y DISENADORES
// MIGRACION 051
// =====================================================

import type { APIRoute } from "astro";

import { ErrorMonitoreo } from "../../../services/monitoreo-base.server.ts";

import type { FiltrosMonitoreoRecursos } from "../../../services/monitoreo-recursos.server.ts";

import {
  protegerAPIMonitoreo,
  leerSolicitudMonitoreo,
  validarCamposSolicitudMonitoreo,
  validarParametrosConsultaMonitoreo,
  obtenerIdSolicitudMonitoreo,
  obtenerVersionSolicitudMonitoreo,
  obtenerBooleanoConsultaMonitoreo,
  responderExitoMonitoreo,
  responderErrorMonitoreo,
  procesarErrorAPIMonitoreo,
} from "../../../utils/monitoreo-api.server.ts";

export const prerender = false;

// =====================================================
// 1. PARAMETROS AUTORIZADOS
// =====================================================

const PARAMETROS_CONSULTA = [
  "id",
  "curso_semestre_id",
  "sesion_id",
  "disenador_id",
  "tipo_recurso_id",
  "estado_recurso_id",
  "activo",
  "detalle",
  "catalogos",
] as const;

// =====================================================
// 2. ACCIONES AUTORIZADAS
// =====================================================

const ACCIONES = [
  "crear",
  "crear_matricial",
  "actualizar",
  "asignar_disenador",
  "retirar_disenador",
  "actualizar_condicion_laboral",
  "cambiar_estado",
  "cambiar_vigencia",
] as const;

// =====================================================
// 3. FUNCIONES AUXILIARES
// =====================================================

function obtenerFiltroUUID(
  parametros: URLSearchParams,
  campo: string,
): string | undefined {
  if (!parametros.has(campo)) {
    return undefined;
  }

  return obtenerIdSolicitudMonitoreo(parametros.get(campo), campo);
}

function obtenerBooleanoSolicitud(valor: unknown, campo: string): boolean {
  if (typeof valor !== "boolean") {
    throw new ErrorMonitoreo(
      "DATOS_INVALIDOS",
      "El valor proporcionado no es válido.",
      {
        [campo]: "Utilice verdadero o falso.",
      },
    );
  }

  return valor;
}

// =====================================================
// 4. CONSULTAR RECURSOS Y CATALOGOS
// =====================================================

export const GET: APIRoute = async ({ url }) => {
  try {
    protegerAPIMonitoreo();

    const parametros = url.searchParams;

    validarParametrosConsultaMonitoreo(parametros, PARAMETROS_CONSULTA);

    const id = obtenerFiltroUUID(parametros, "id");

    const detalle =
      obtenerBooleanoConsultaMonitoreo(parametros.get("detalle"), "detalle") ??
      false;

    const catalogos =
      obtenerBooleanoConsultaMonitoreo(
        parametros.get("catalogos"),
        "catalogos",
      ) ?? false;

    const activo = obtenerBooleanoConsultaMonitoreo(
      parametros.get("activo"),
      "activo",
    );

    // =============================================
    // 4.1. CONSULTAR CATALOGOS
    // =============================================

    if (catalogos) {
      const permitidos = ["catalogos", "activo"];

      for (const campo of parametros.keys()) {
        if (!permitidos.includes(campo)) {
          throw new ErrorMonitoreo(
            "FILTRO_INVALIDO",
            "La consulta de catálogos no admite estos filtros.",
          );
        }
      }

      const { listarCatalogosRecursosMonitoreo } =
        await import("../../../services/monitoreo-recursos.server.ts");

      const registros = await listarCatalogosRecursosMonitoreo(
        activo !== false,
      );

      // activo=false incluye solo registros inactivos.
      // Sin parametro activo se muestran los activos.

      const resultado =
        activo === false
          ? {
              disenadores: registros.disenadores.filter((r) => !r.activo),

              tipos_recurso: registros.tipos_recurso.filter((r) => !r.activo),

              estados_recurso: registros.estados_recurso.filter(
                (r) => !r.activo,
              ),
            }
          : registros;

      return responderExitoMonitoreo(
        resultado,
        "Catálogos consultados correctamente.",
      );
    }

    // =============================================
    // 4.2. CONSULTAR RECURSO INDIVIDUAL
    // =============================================

    if (id) {
      for (const campo of parametros.keys()) {
        if (campo !== "id") {
          throw new ErrorMonitoreo(
            "FILTRO_INVALIDO",
            "La consulta individual no admite filtros adicionales.",
          );
        }
      }

      const { obtenerMonitoreoRecurso } =
        await import("../../../services/monitoreo-recursos.server.ts");

      const registro = await obtenerMonitoreoRecurso(id);

      return responderExitoMonitoreo(
        registro,
        "Recurso consultado correctamente.",
      );
    }

    // =============================================
    // 4.3. CONSTRUIR FILTROS DE RECURSOS
    // =============================================

    const filtros: FiltrosMonitoreoRecursos = {};

    const cursoSemestreId = obtenerFiltroUUID(parametros, "curso_semestre_id");

    const sesionId = obtenerFiltroUUID(parametros, "sesion_id");

    const tipoRecursoId = obtenerFiltroUUID(parametros, "tipo_recurso_id");

    const estadoRecursoId = obtenerFiltroUUID(parametros, "estado_recurso_id");

    const disenadorParametro = parametros.get("disenador_id");

    if (cursoSemestreId !== undefined) {
      filtros.curso_semestre_id = cursoSemestreId;
    }

    if (sesionId !== undefined) {
      filtros.sesion_id = sesionId;
    }

    if (tipoRecursoId !== undefined) {
      filtros.tipo_recurso_id = tipoRecursoId;
    }

    if (estadoRecursoId !== undefined) {
      filtros.estado_recurso_id = estadoRecursoId;
    }

    if (activo !== undefined) {
      filtros.activo = activo;
    }

    if (disenadorParametro !== null) {
      filtros.disenador_id =
        disenadorParametro === "null"
          ? null
          : obtenerIdSolicitudMonitoreo(disenadorParametro, "disenador_id");
    }

    // Exigir un ambito de consulta.

    if (
      cursoSemestreId === undefined &&
      sesionId === undefined &&
      (filtros.disenador_id === undefined || filtros.disenador_id === null)
    ) {
      throw new ErrorMonitoreo(
        "FILTRO_INVALIDO",
        "Debe indicar un curso, una sesión o un diseñador.",
      );
    }

    // =============================================
    // 4.4. LISTAR RECURSOS
    // =============================================

    const { listarMonitoreoRecursos, listarMonitoreoRecursosDetalle } =
      await import("../../../services/monitoreo-recursos.server.ts");

    const registros = detalle
      ? await listarMonitoreoRecursosDetalle(filtros)
      : await listarMonitoreoRecursos(filtros);

    return responderExitoMonitoreo(
      registros,
      "Recursos consultados correctamente.",
    );
  } catch (error) {
    return procesarErrorAPIMonitoreo(error);
  }
};

// =====================================================
// 5. OPERACIONES DE ESCRITURA
// =====================================================

export const POST: APIRoute = async ({ request, url }) => {
  try {
    const solicitud = await leerSolicitudMonitoreo(request, url);

    const accion = solicitud.accion;

    if (
      typeof accion !== "string" ||
      !ACCIONES.some((permitida) => permitida === accion)
    ) {
      throw new ErrorMonitoreo(
        "ACCION_NO_PERMITIDA",
        "La operación solicitada no está permitida.",
      );
    }

    // =============================================
    // 5.1. CREAR RECURSO
    // =============================================

    if (accion === "crear") {
      validarCamposSolicitudMonitoreo(
        solicitud,
        ["accion", "datos"],
        ["accion", "datos"],
      );

      const { crearMonitoreoRecurso } =
        await import("../../../services/monitoreo-recursos.server.ts");

      const registro = await crearMonitoreoRecurso(solicitud.datos);

      return responderExitoMonitoreo(
        registro,
        "Recurso registrado correctamente.",
        201,
      );
    }

    // =============================================
    // 5.1.1. CREAR RECURSO DESDE LA MATRIZ
    // =============================================

    if (accion === "crear_matricial") {
      validarCamposSolicitudMonitoreo(
        solicitud,

        ["accion", "datos"],

        ["accion", "datos"],
      );

      const { crearRecursoMatricial } =
        await import("../../../services/monitoreo-recurso-matricial.server.ts");

      const resultado = await crearRecursoMatricial(solicitud.datos);

      return responderExitoMonitoreo(
        resultado,

        "Recurso matricial registrado correctamente.",

        201,
      );
    }

    // =============================================
    // 5.2. IDENTIDAD Y VERSION
    // =============================================

    // Verificar la presencia de los campos
    // obligatorios antes de validar su contenido.

    const camposIdentidad = ["accion", "id", "updated_at"];

    const erroresIdentidad: Record<string, string> = {};

    for (const campo of camposIdentidad) {
      if (!Object.prototype.hasOwnProperty.call(solicitud, campo)) {
        erroresIdentidad[campo] = "Este campo es obligatorio.";
      }
    }

    if (Object.keys(erroresIdentidad).length > 0) {
      throw new ErrorMonitoreo(
        "DATOS_INVALIDOS",
        "Revise los datos enviados.",
        erroresIdentidad,
      );
    }

    const id = obtenerIdSolicitudMonitoreo(solicitud.id);

    const version = obtenerVersionSolicitudMonitoreo(solicitud.updated_at);

    const servicios =
      await import("../../../services/monitoreo-recursos.server.ts");

    // =============================================
    // 5.3. ACTUALIZAR RECURSO
    // =============================================

    if (accion === "actualizar") {
      validarCamposSolicitudMonitoreo(
        solicitud,
        ["accion", "id", "updated_at", "datos"],
        ["accion", "id", "updated_at", "datos"],
      );

      const registro = await servicios.actualizarMonitoreoRecurso(
        id,
        version,
        solicitud.datos,
      );

      return responderExitoMonitoreo(
        registro,
        "Recurso actualizado correctamente.",
      );
    }

    // =============================================
    // 5.4. ASIGNAR DISENADOR
    // =============================================

    if (accion === "asignar_disenador") {
      validarCamposSolicitudMonitoreo(
        solicitud,
        ["accion", "id", "updated_at", "disenador_id", "fuera_horario"],
        ["accion", "id", "updated_at", "disenador_id", "fuera_horario"],
      );

      const disenadorId = obtenerIdSolicitudMonitoreo(
        solicitud.disenador_id,
        "disenador_id",
      );

      const fueraHorario = obtenerBooleanoSolicitud(
        solicitud.fuera_horario,
        "fuera_horario",
      );

      // El tipo de personal se obtiene
      // directamente desde la base de datos.

      const registro = await servicios.asignarDisenadorRecurso(
        id,
        version,
        disenadorId,
        fueraHorario,
      );

      return responderExitoMonitoreo(
        registro,
        "Diseñador asignado correctamente.",
      );
    }

    // =============================================
    // 5.5. RETIRAR DISENADOR
    // =============================================

    if (accion === "retirar_disenador") {
      validarCamposSolicitudMonitoreo(
        solicitud,
        ["accion", "id", "updated_at"],
        ["accion", "id", "updated_at"],
      );

      const registro = await servicios.retirarDisenadorRecurso(id, version);

      return responderExitoMonitoreo(
        registro,
        "Asignación del diseñador retirada correctamente.",
      );
    }

    // =============================================
    // 5.6. ACTUALIZAR CONDICION LABORAL
    // =============================================

    if (accion === "actualizar_condicion_laboral") {
      validarCamposSolicitudMonitoreo(
        solicitud,
        ["accion", "id", "updated_at", "fuera_horario"],
        ["accion", "id", "updated_at", "fuera_horario"],
      );

      const fueraHorario = obtenerBooleanoSolicitud(
        solicitud.fuera_horario,
        "fuera_horario",
      );

      const registro = await servicios.actualizarCondicionLaboralRecurso(
        id,
        version,
        fueraHorario,
      );

      return responderExitoMonitoreo(
        registro,
        "Condición laboral actualizada correctamente.",
      );
    }

    // =============================================
    // 5.7. CAMBIAR ESTADO DE PRODUCCION
    // =============================================

    if (accion === "cambiar_estado") {
      validarCamposSolicitudMonitoreo(
        solicitud,
        ["accion", "id", "updated_at", "estado_recurso_id"],
        ["accion", "id", "updated_at", "estado_recurso_id"],
      );

      const estadoId = obtenerIdSolicitudMonitoreo(
        solicitud.estado_recurso_id,
        "estado_recurso_id",
      );

      const registro = await servicios.cambiarEstadoProduccionRecurso(
        id,
        version,
        estadoId,
      );

      return responderExitoMonitoreo(
        registro,
        "Estado de producción actualizado correctamente.",
      );
    }

    // =============================================
    // 5.8. ACTIVAR O DESACTIVAR RECURSO
    // =============================================

    if (accion === "cambiar_vigencia") {
      validarCamposSolicitudMonitoreo(
        solicitud,
        ["accion", "id", "updated_at", "activo"],
        ["accion", "id", "updated_at", "activo"],
      );

      const activo = obtenerBooleanoSolicitud(solicitud.activo, "activo");

      const registro = await servicios.cambiarVigenciaRecurso(
        id,
        version,
        activo,
      );

      return responderExitoMonitoreo(
        registro,
        registro.activo
          ? "Recurso activado correctamente."
          : "Recurso desactivado correctamente.",
      );
    }

    throw new ErrorMonitoreo(
      "ACCION_NO_PERMITIDA",
      "La operación solicitada no está permitida.",
    );
  } catch (error) {
    return procesarErrorAPIMonitoreo(error);
  }
};

// =====================================================
// 6. BLOQUEAR OTROS METODOS HTTP
// =====================================================

export const ALL: APIRoute = async () => {
  try {
    protegerAPIMonitoreo();

    const respuesta = responderErrorMonitoreo(
      "METODO_NO_PERMITIDO",
      "El método solicitado no está permitido.",
      405,
    );

    respuesta.headers.set("Allow", "GET, POST");

    return respuesta;
  } catch (error) {
    return procesarErrorAPIMonitoreo(error);
  }
};
