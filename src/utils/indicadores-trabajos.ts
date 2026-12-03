import type {
  AsignacionTrabajoResumen,
  FiltrosTrabajosRealizados,
  IndicadoresTrabajosRealizados,
} from "../types/trabajo-realizado.ts";

import { solesACentimos, centimosASolesTexto } from "./moneda.ts";

// =============================================
// NORMALIZAR TEXTO PARA BUSQUEDAS
// =============================================

function normalizarTextoTrabajo(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

// =============================================
// FILTRAR TRABAJOS REALIZADOS
// =============================================

export function filtrarTrabajosRealizados<T extends AsignacionTrabajoResumen>(
  registros: readonly T[],
  filtros: FiltrosTrabajosRealizados = {},
): T[] {
  const busqueda = normalizarTextoTrabajo(filtros.busqueda ?? "");

  const palabras = busqueda.split(/\s+/).filter(Boolean);

  return registros.filter((registro) => {
    // Semestre academico.

    if (filtros.semestre_id && registro.semestre_id !== filtros.semestre_id) {
      return false;
    }

    // Facultad.

    if (filtros.facultad_id && registro.facultad_id !== filtros.facultad_id) {
      return false;
    }

    // Escuela profesional.

    if (filtros.escuela_id && registro.escuela_id !== filtros.escuela_id) {
      return false;
    }

    // Curso.

    if (filtros.curso_id && registro.curso_id !== filtros.curso_id) {
      return false;
    }

    // Ciclo curricular.

    if (filtros.ciclo !== undefined && registro.ciclo !== filtros.ciclo) {
      return false;
    }

    // Docente.

    if (filtros.docente_id && registro.docente_id !== filtros.docente_id) {
      return false;
    }

    // Material academico.

    if (
      filtros.responsabilidad_id &&
      registro.responsabilidad_id !== filtros.responsabilidad_id
    ) {
      return false;
    }

    // Estado de cumplimiento.

    if (
      filtros.estado_cumplimiento &&
      registro.estado_cumplimiento !== filtros.estado_cumplimiento
    ) {
      return false;
    }

    // Busqueda general.

    if (palabras.length > 0) {
      const texto = normalizarTextoTrabajo(
        [
          registro.semestre_codigo,

          registro.facultad_nombre,

          registro.escuela_nombre,

          registro.curso_nombre,

          registro.docente_nombre,

          registro.responsabilidad_nombre,

          registro.tarifario_nombre,

          String(registro.ciclo),
        ].join(" "),
      );

      if (!palabras.every((palabra) => texto.includes(palabra))) {
        return false;
      }
    }

    return true;
  });
}

// =============================================
// CALCULAR INDICADORES GENERALES
// =============================================

export function calcularIndicadoresTrabajosRealizados(
  registros: readonly AsignacionTrabajoResumen[],
): IndicadoresTrabajosRealizados {
  const docentes = new Set<string>();

  const cursos = new Set<string>();

  let totalTrabajos = 0;

  let asignacionesPendientes = 0;

  let asignacionesParciales = 0;

  let asignacionesCompletadas = 0;

  let cantidadRequerida = 0;

  let cantidadRealizada = 0;

  let cantidadPendiente = 0;

  let horasCentesimas = 0n;

  let costoRealCentimos = 0n;

  let remuneracionBaseCentimos = 0n;

  let importePendienteCentimos = 0n;

  for (const registro of registros) {
    // Identificar docentes y cursos unicos.

    docentes.add(registro.docente_id);

    cursos.add(registro.curso_semestre_id);

    // Contabilizar trabajos registrados.

    totalTrabajos += registro.total_trabajos;

    // Contabilizar estados de cumplimiento.

    switch (registro.estado_cumplimiento) {
      case "pendiente":
        asignacionesPendientes++;

        break;

      case "parcial":
        asignacionesParciales++;

        break;

      case "completado":
        asignacionesCompletadas++;

        break;
    }

    // Acumular cantidades.

    cantidadRequerida += registro.cantidad_requerida;

    cantidadRealizada += registro.cantidad_realizada;

    cantidadPendiente += registro.cantidad_pendiente;

    // Acumular horas informativas.

    horasCentesimas += BigInt(Math.round(registro.horas_registradas * 100));

    // Acumular importes monetarios exactos.

    costoRealCentimos += solesACentimos(registro.costo_real);

    remuneracionBaseCentimos += solesACentimos(registro.remuneracion_base);

    importePendienteCentimos += solesACentimos(
      registro.importe_pendiente_ejecucion,
    );
  }

  return {
    total_asignaciones: registros.length,

    total_docentes: docentes.size,

    total_cursos: cursos.size,

    total_trabajos: totalTrabajos,

    asignaciones_pendientes: asignacionesPendientes,

    asignaciones_parciales: asignacionesParciales,

    asignaciones_completadas: asignacionesCompletadas,

    cantidad_requerida: cantidadRequerida,

    cantidad_realizada: cantidadRealizada,

    cantidad_pendiente: cantidadPendiente,

    horas_registradas: Number(horasCentesimas) / 100,

    costo_real: centimosASolesTexto(costoRealCentimos),

    remuneracion_base: centimosASolesTexto(remuneracionBaseCentimos),

    importe_pendiente_ejecucion: centimosASolesTexto(importePendienteCentimos),
  };
}

// =============================================
// OBTENER RESUMEN FILTRADO
// =============================================

export function obtenerResumenTrabajosRealizados<
  T extends AsignacionTrabajoResumen,
>(registros: readonly T[], filtros: FiltrosTrabajosRealizados = {}) {
  const registrosFiltrados = filtrarTrabajosRealizados(registros, filtros);

  const indicadores = calcularIndicadoresTrabajosRealizados(registrosFiltrados);

  return {
    registros: registrosFiltrados,

    indicadores,
  };
}
