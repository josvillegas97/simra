// =====================================================
// SIMRA - MONITOREO ACADEMICO
// ETAPA 31.3.8 - API DE DESPLIEGUES TI
// MIGRACION 051
// =====================================================

import type { APIRoute } from "astro";

import { ErrorMonitoreo } from "../../../services/monitoreo-base.server.ts";

import {
  protegerAPIMonitoreo,
  leerSolicitudMonitoreo,
  validarCamposSolicitudMonitoreo,
  validarParametrosConsultaMonitoreo,
  obtenerIdSolicitudMonitoreo,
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
  "sesion_id",
  "responsable_ti_id",
  "catalogos",
  "activo",
  "detalle",
  "avance",
  "disponibilidad",
] as const;

// =====================================================
// 2. VALIDAR PARAMETROS POR OPERACION
// =====================================================

function validarParametrosOperacion(
  parametros: URLSearchParams,
  permitidos: readonly string[],
): void {
  for (const campo of parametros.keys()) {
    if (!permitidos.includes(campo)) {
      throw new ErrorMonitoreo(
        "FILTRO_INVALIDO",
        "La consulta no admite estos parámetros.",
        {
          [campo]: "Parámetro no autorizado.",
        },
      );
    }
  }
}

// =====================================================
// 3. CONSULTAR DESPLIEGUES
// =====================================================

export const GET: APIRoute = async ({ url }) => {
  try {
    protegerAPIMonitoreo();

    const parametros = url.searchParams;

    validarParametrosConsultaMonitoreo(parametros, PARAMETROS_CONSULTA);

    const catalogos =
      obtenerBooleanoConsultaMonitoreo(
        parametros.get("catalogos"),
        "catalogos",
      ) ?? false;

    const detalle =
      obtenerBooleanoConsultaMonitoreo(parametros.get("detalle"), "detalle") ??
      false;

    const avance =
      obtenerBooleanoConsultaMonitoreo(parametros.get("avance"), "avance") ??
      false;

    const disponibilidad =
      obtenerBooleanoConsultaMonitoreo(
        parametros.get("disponibilidad"),
        "disponibilidad",
      ) ?? false;

    const activo = obtenerBooleanoConsultaMonitoreo(
      parametros.get("activo"),
      "activo",
    );

    // =============================================
    // 3.1. CONSULTAR CATALOGO DE RESPONSABLES TI
    // =============================================

    if (catalogos) {
      validarParametrosOperacion(parametros, ["catalogos", "activo"]);

      const { listarResponsablesTIDespliegue } =
        await import("../../../services/monitoreo-despliegue.server.ts");

      const registros = await listarResponsablesTIDespliegue(activo !== false);

      const responsables =
        activo === false
          ? registros.filter((registro) => !registro.activo)
          : registros;

      return responderExitoMonitoreo(
        responsables,
        "Responsables TI consultados correctamente.",
      );
    }

    // =============================================
    // 3.2. VALIDAR IDENTIFICADORES
    // =============================================

    const id = parametros.has("id")
      ? obtenerIdSolicitudMonitoreo(parametros.get("id"))
      : undefined;

    const sesionId = parametros.has("sesion_id")
      ? obtenerIdSolicitudMonitoreo(parametros.get("sesion_id"), "sesion_id")
      : undefined;

    const responsableTiId = parametros.has("responsable_ti_id")
      ? obtenerIdSolicitudMonitoreo(
          parametros.get("responsable_ti_id"),
          "responsable_ti_id",
        )
      : undefined;

    if (!id && !sesionId && !responsableTiId) {
      throw new ErrorMonitoreo(
        "FILTRO_INVALIDO",
        "Debe indicar un despliegue, una sesión o un responsable TI.",
      );
    }

    // Evitar consultas ambiguas.

    const cantidadIdentificadores = [id, sesionId, responsableTiId].filter(
      (valor) => valor !== undefined,
    ).length;

    if (cantidadIdentificadores > 1) {
      throw new ErrorMonitoreo(
        "FILTRO_INVALIDO",
        "Seleccione un único identificador de consulta.",
      );
    }

    const cantidadOperaciones = [detalle, avance, disponibilidad].filter(
      Boolean,
    ).length;

    if (cantidadOperaciones > 1) {
      throw new ErrorMonitoreo(
        "FILTRO_INVALIDO",
        "Seleccione detalle, avance o disponibilidad, no varias operaciones.",
      );
    }

    // =============================================
    // 3.3. CONSULTAR DESPLIEGUE INDIVIDUAL
    // =============================================

    if (id) {
      validarParametrosOperacion(parametros, ["id"]);

      const { obtenerMonitoreoDespliegue } =
        await import("../../../services/monitoreo-despliegue.server.ts");

      const registro = await obtenerMonitoreoDespliegue(id);

      return responderExitoMonitoreo(
        registro,
        "Despliegue consultado correctamente.",
      );
    }

    // =============================================
    // 3.4. CONSULTAR POR RESPONSABLE TI
    // =============================================

    if (responsableTiId) {
      validarParametrosOperacion(parametros, ["responsable_ti_id"]);

      const { listarDesplieguesPorResponsableTI } =
        await import("../../../services/monitoreo-despliegue.server.ts");

      const registros =
        await listarDesplieguesPorResponsableTI(responsableTiId);

      return responderExitoMonitoreo(
        registros,
        "Despliegues del responsable TI consultados correctamente.",
      );
    }

    // =============================================
    // 3.5. CONSULTAR POR SESION
    // =============================================

    validarParametrosOperacion(parametros, [
      "sesion_id",
      "detalle",
      "avance",
      "disponibilidad",
    ]);

    const servicios =
      await import("../../../services/monitoreo-despliegue.server.ts");

    if (detalle) {
      const registro = await servicios.obtenerDetalleDespliegueSesion(
        sesionId!,
      );

      return responderExitoMonitoreo(
        registro,
        "Detalle del despliegue consultado correctamente.",
      );
    }

    if (avance) {
      const registro = await servicios.obtenerAvanceDespliegueSesion(sesionId!);

      return responderExitoMonitoreo(
        registro,
        "Avance del despliegue consultado correctamente.",
      );
    }

    if (disponibilidad) {
      const registro = await servicios.obtenerDisponibilidadDespliegue(
        sesionId!,
      );

      return responderExitoMonitoreo(
        registro,
        "Disponibilidad del despliegue consultada correctamente.",
      );
    }

    const registro = await servicios.obtenerDesplieguePorSesion(sesionId!);

    return responderExitoMonitoreo(
      registro,
      registro === null
        ? "La sesión todavía no tiene un responsable TI asignado."
        : "Despliegue consultado correctamente.",
    );
  } catch (error) {
    return procesarErrorAPIMonitoreo(error);
  }
};

// =====================================================
// 4. ASIGNAR RESPONSABLE TI
// =====================================================

export const POST: APIRoute = async ({ request, url }) => {
  try {
    const solicitud = await leerSolicitudMonitoreo(request, url);

    if (solicitud.accion !== "asignar_ti") {
      throw new ErrorMonitoreo(
        "ACCION_NO_PERMITIDA",
        "La operación solicitada no está permitida.",
      );
    }

    validarCamposSolicitudMonitoreo(
      solicitud,
      ["accion", "sesion_id", "responsable_ti_id"],
      ["accion", "sesion_id", "responsable_ti_id"],
    );

    const sesionId = obtenerIdSolicitudMonitoreo(
      solicitud.sesion_id,
      "sesion_id",
    );

    const responsableTiId = obtenerIdSolicitudMonitoreo(
      solicitud.responsable_ti_id,
      "responsable_ti_id",
    );

    const { asignarResponsableTI } =
      await import("../../../services/monitoreo-despliegue.server.ts");

    const registro = await asignarResponsableTI(sesionId, responsableTiId);

    return responderExitoMonitoreo(
      registro,
      "Responsable TI asignado correctamente.",
      201,
    );
  } catch (error) {
    return procesarErrorAPIMonitoreo(error);
  }
};

// =====================================================
// 5. BLOQUEAR OTROS METODOS HTTP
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
