import { entornoSimraDisponible } from "../../../lib/entorno.server.ts";

import type { APIRoute } from "astro";

import { ESTADOS_INFORMACION } from "../../../types/asignacion";

import type { EstadoInformacion } from "../../../types/asignacion";

import { validarCantidadPersonalizadaAsignacion } from "../../../utils/cantidades-asignacion";

export const prerender = false;

// Validación de identificadores.

const patronUUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Respuestas del servidor.

function responder(datos: Record<string, unknown>, estado = 200) {
  return new Response(JSON.stringify(datos), {
    status: estado,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function responderError(mensaje: string, estado = 400) {
  return responder(
    {
      ok: false,
      mensaje,
    },
    estado,
  );
}

// Obtener un identificador válido.

function obtenerId(valor: unknown): string {
  return typeof valor === "string" && patronUUID.test(valor) ? valor : "";
}

// =============================================
// CONSULTAR DETALLE DE CANTIDAD
// =============================================

export const GET: APIRoute = async ({ url }) => {
  if (!entornoSimraDisponible) {
    return responderError("Acceso no disponible.", 403);
  }

  const id = obtenerId(url.searchParams.get("id"));

  if (!id) {
    return responderError(
      "El identificador de la asignación no es válido.",
      400,
    );
  }

  try {
    const { obtenerDetalleCantidadAsignacion } =
      await import("../../../services/asignaciones.server");

    const detalle = await obtenerDetalleCantidadAsignacion(id);

    if (!detalle) {
      return responderError("La asignación ya no existe.", 404);
    }

    return responder({
      ok: true,
      mensaje: "Detalle consultado correctamente.",
      detalle,
    });
  } catch (error) {
    const informacion = error as {
      code?: string;
      message?: string;
    };

    if (informacion.message === "RESPONSABILIDAD_NO_ECONOMICA") {
      return responderError(
        "Esta responsabilidad no admite cantidades económicas.",
        409,
      );
    }

    if (informacion.message === "TARIFA_MATERIAL_NO_ENCONTRADA") {
      return responderError(
        "No existe una tarifa para este material en el semestre.",
        409,
      );
    }

    if (
      informacion.message === "COMPONENTE_ECONOMICO_NO_ENCONTRADO" ||
      informacion.message === "CANTIDAD_ECONOMICA_INCONSISTENTE" ||
      informacion.message === "CANTIDAD_REFERENCIA_INVALIDA"
    ) {
      return responderError(
        "Existe una inconsistencia económica. Revisa la sincronización de la asignación.",
        409,
      );
    }

    console.error("Error consultando cantidad de asignación:", {
      codigo: informacion.code,
      mensaje: informacion.message,
    });

    return responderError(
      "No se pudo consultar la cantidad del material.",
      500,
    );
  }
};

// Operaciones sobre asignaciones.

export const POST: APIRoute = async ({ request, url }) => {
  // Mantener la protección actual de SIMRA.

  if (!entornoSimraDisponible) {
    return responderError("Acceso no disponible.", 403);
  }

  // Impedir solicitudes desde otros orígenes.

  if (request.headers.get("Origin") !== url.origin) {
    return responderError("Origen de solicitud no permitido.", 403);
  }

  const tipoContenido = request.headers.get("Content-Type") || "";

  if (
    !tipoContenido
      .split(";")[0]
      .trim()
      .toLowerCase()
      .includes("application/json")
  ) {
    return responderError("Formato de solicitud no permitido.", 415);
  }

  let datos: Record<string, unknown>;

  try {
    const contenido = await request.json();

    if (
      !contenido ||
      typeof contenido !== "object" ||
      Array.isArray(contenido)
    ) {
      return responderError("Solicitud inválida.");
    }

    datos = contenido;
  } catch {
    return responderError("No se pudo interpretar la solicitud.");
  }

  const accion = datos.accion;

  if (
    accion !== "agregar" &&
    accion !== "actualizar" &&
    accion !== "actualizar_cantidad" &&
    accion !== "eliminar"
  ) {
    return responderError("Acción no permitida.");
  }

  try {
    const {
      listarAsignaciones,
      listarResponsabilidades,
      crearAsignacion,
      actualizarEstadoAsignacion,
      actualizarCantidadAsignacion,
      eliminarAsignacion,
    } = await import("../../../services/asignaciones.server");

    const asignaciones = await listarAsignaciones();

    // =============================================
    // AGREGAR RESPONSABILIDAD
    // =============================================

    if (accion === "agregar") {
      const cursoSemestreId = obtenerId(datos.curso_semestre_id);

      const docenteId = obtenerId(datos.docente_id);

      const contratoId = obtenerId(datos.contrato_id);

      const responsabilidadId = obtenerId(datos.responsabilidad_id);

      if (!cursoSemestreId || !docenteId || !contratoId || !responsabilidadId) {
        return responderError("Los datos de la asignación no son válidos.");
      }

      // El docente debe pertenecer previamente
      // al curso y tener el contrato seleccionado.

      const docenteAsignado = asignaciones.some(
        (a) =>
          a.curso_semestre_id === cursoSemestreId &&
          a.docente_id === docenteId &&
          a.contrato_id === contratoId,
      );

      if (!docenteAsignado) {
        return responderError(
          "El docente no tiene una asignación vigente con este contrato en el curso. Utiliza el formulario de nueva asignación.",
          409,
        );
      }

      // Validar el contrato vigente del docente.

      const { listarDocentes } =
        await import("../../../services/docentes.server");

      const docentes = await listarDocentes();

      const docente = docentes.find((d) => d.id === docenteId);

      if (!docente || !docente.contratos.includes(contratoId)) {
        return responderError("El contrato no está asociado al docente.");
      }

      // Validar el catálogo de responsabilidades.

      const responsabilidades = await listarResponsabilidades();

      const responsabilidad = responsabilidades.find(
        (r) =>
          r.id === responsabilidadId &&
          r.principal === "Elaboracion de materiales academicos",
      );

      if (!responsabilidad) {
        return responderError("La responsabilidad seleccionada no es válida.");
      }

      // Impedir que dos docentes tengan
      // la misma responsabilidad en el curso.

      const ocupada = asignaciones.some(
        (a) =>
          a.curso_semestre_id === cursoSemestreId &&
          a.responsabilidad_id === responsabilidadId,
      );

      if (ocupada) {
        return responderError(
          "Esta responsabilidad ya tiene un docente asignado en el curso.",
          409,
        );
      }

      const nuevasAsignaciones = await crearAsignacion({
        curso_semestre_id: cursoSemestreId,
        docente_id: docenteId,
        contrato_id: contratoId,
        responsabilidad_id: responsabilidadId,
        estado_informacion: "Pendiente",
      });

      return responder(
        {
          ok: true,
          mensaje: "Responsabilidad asignada correctamente.",
          asignacion: nuevasAsignaciones[0],
        },
        201,
      );
    }

    // =============================================
    // VALIDAR ASIGNACIÓN EXISTENTE
    // =============================================

    const id = obtenerId(datos.id);

    if (!id) {
      return responderError("El identificador de la asignación no es válido.");
    }

    const asignacion = asignaciones.find((a) => a.id === id);

    if (!asignacion) {
      return responderError("La asignación ya no existe.", 404);
    }

    // =============================================
    // ACTUALIZAR ESTADO
    // =============================================

    if (accion === "actualizar") {
      const estado = datos.estado_informacion as EstadoInformacion;

      if (!ESTADOS_INFORMACION.includes(estado)) {
        return responderError("El estado de información no es válido.");
      }

      await actualizarEstadoAsignacion(id, estado);

      return responder({
        ok: true,
        mensaje: "Estado actualizado correctamente.",
      });
    }

    // =============================================
    // ACTUALIZAR CANTIDAD PERSONALIZADA
    // =============================================

    if (accion === "actualizar_cantidad") {
      let cantidad: number | null;

      try {
        cantidad = validarCantidadPersonalizadaAsignacion(
          datos.cantidad_personalizada,
        );
      } catch (error) {
        return responderError(
          error instanceof Error
            ? error.message
            : "La cantidad personalizada no es válida.",
          400,
        );
      }

      // Validar que corresponda a un material académico.

      const responsabilidades = await listarResponsabilidades();

      const responsabilidad = responsabilidades.find(
        (r) =>
          r.id === asignacion.responsabilidad_id &&
          r.principal === "Elaboracion de materiales academicos",
      );

      if (!responsabilidad) {
        return responderError(
          "Esta responsabilidad no admite cantidades económicas.",
          409,
        );
      }

      const asignacionActualizada = await actualizarCantidadAsignacion({
        id,
        cantidad_personalizada: cantidad,
      });

      return responder({
        ok: true,
        mensaje:
          cantidad === null
            ? "Cantidad referencial restablecida correctamente."
            : "Cantidad personalizada actualizada correctamente.",
        asignacion: asignacionActualizada,
      });
    }

    // =============================================
    // ELIMINAR RESPONSABILIDAD
    // =============================================

    if (accion === "eliminar") {
      await eliminarAsignacion(id);

      return responder({
        ok: true,
        mensaje: "Responsabilidad eliminada correctamente.",
      });
    }

    return responderError("Operación no reconocida.");
  } catch (error) {
    const detalle = error as {
      code?: string;
      message?: string;
    };

    // Protección económica de cantidades históricas.

    if (detalle.message === "COMPONENTE_CON_TRABAJOS_REALIZADOS") {
      return responderError(
        accion === "eliminar"
          ? "No se puede eliminar el material porque tiene trabajos realizados."
          : "No se puede modificar la cantidad porque el material tiene trabajos realizados.",
        409,
      );
    }

    // Validación del tarifario económico.

    if (
      detalle.message === "TARIFARIO_INCOMPLETO" ||
      detalle.message === "TARIFA_MATERIAL_NO_ENCONTRADA" ||
      detalle.message === "TARIFARIO_NO_ENCONTRADO"
    ) {
      return responderError(
        "Revisa el tarifario asociado al semestre antes de continuar.",
        409,
      );
    }

    // Validación del tramo de créditos.

    if (
      detalle.message === "CREDITOS_INVALIDOS" ||
      detalle.message === "TRAMO_CREDITOS_NO_DEFINIDO"
    ) {
      return responderError(
        "Los créditos del curso no corresponden a un tramo tarifario válido.",
        409,
      );
    }

    // Validación de restricciones de cantidades.

    if (accion === "actualizar_cantidad" && detalle.code === "23514") {
      return responderError(
        "La cantidad no cumple las restricciones económicas.",
        400,
      );
    }

    // Asignación eliminada durante la operación.

    if (accion === "actualizar_cantidad" && detalle.code === "PGRST116") {
      return responderError(
        "La asignación ya no existe. Actualiza la página.",
        404,
      );
    }

    // Conflictos transaccionales temporales.

    if (
      detalle.code === "40P01" ||
      detalle.code === "40001" ||
      detalle.code === "55P03"
    ) {
      return responderError(
        "Existe otra operación en curso. Intenta nuevamente.",
        409,
      );
    }

    // Restricción única de la migración 015.

    if (detalle.code === "23505") {
      return responderError(
        "Esta responsabilidad ya tiene un docente asignado en el curso y semestre.",
        409,
      );
    }

    // Protección de trabajos realizados
    // y registros relacionados.

    if (
      detalle.message === "ASIGNACION_CON_TRABAJOS" ||
      (accion === "eliminar" && detalle.code === "23503")
    ) {
      return responderError(
        "No se puede eliminar esta responsabilidad porque tiene trabajos realizados o registros relacionados.",
        409,
      );
    }

    if (detalle.code === "23503") {
      return responderError(
        "Una de las relaciones seleccionadas ya no existe.",
        409,
      );
    }

    console.error("Error en API de asignaciones:", {
      accion,
      codigo: detalle.code,
      mensaje: detalle.message,
    });

    return responderError("No se pudo completar la operación.", 500);
  }
};
