import type { APIRoute } from "astro";

import { ESTADOS_INFORMACION } from "../../../types/asignacion";

import type { EstadoInformacion } from "../../../types/asignacion";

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

// Operaciones sobre asignaciones.

export const POST: APIRoute = async ({ request, url }) => {
  // Mantener la protección actual de SIMRA.

  if (!import.meta.env.DEV) {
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
