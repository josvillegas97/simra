import type {
  RemuneracionResumen,
  FiltrosRemuneraciones,
  IndicadoresRemuneraciones,
} from "../types/remuneracion.ts";

import { solesACentimos, centimosASolesTexto } from "./moneda.ts";

// =============================================
// NORMALIZAR TEXTO PARA BUSQUEDAS
// =============================================

function normalizarBusqueda(valor: unknown): string {
  return String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

// =============================================
// VALIDAR COINCIDENCIA DE FILTRO
// =============================================

function coincideFiltro(
  valor: string | number | null,
  filtro?: string,
): boolean {
  if (!filtro || filtro === "todos") {
    return true;
  }

  return String(valor ?? "") === filtro;
}

// =============================================
// FILTRAR REMUNERACIONES
// =============================================

export function filtrarRemuneraciones<T extends RemuneracionResumen>(
  registros: readonly T[],

  filtros: FiltrosRemuneraciones = {},
): T[] {
  const palabrasBusqueda = normalizarBusqueda(filtros.busqueda)
    .split(/\s+/)
    .filter(Boolean);

  return registros.filter((registro) => {
    // FILTROS INSTITUCIONALES

    if (!coincideFiltro(registro.semestre_id, filtros.semestre_id)) {
      return false;
    }

    if (!coincideFiltro(registro.facultad_id, filtros.facultad_id)) {
      return false;
    }

    if (!coincideFiltro(registro.escuela_id, filtros.escuela_id)) {
      return false;
    }

    if (!coincideFiltro(registro.curso_id, filtros.curso_id)) {
      return false;
    }

    if (!coincideFiltro(registro.ciclo, filtros.ciclo)) {
      return false;
    }

    if (!coincideFiltro(registro.docente_id, filtros.docente_id)) {
      return false;
    }

    if (
      !coincideFiltro(registro.responsabilidad_id, filtros.responsabilidad_id)
    ) {
      return false;
    }

    // FILTROS ECONOMICOS

    if (!coincideFiltro(registro.estado_registro, filtros.estado_registro)) {
      return false;
    }

    if (
      !coincideFiltro(
        registro.estado_administrativo,
        filtros.estado_administrativo,
      )
    ) {
      return false;
    }

    if (!coincideFiltro(registro.estado_pago, filtros.estado_pago)) {
      return false;
    }

    if (
      !coincideFiltro(registro.modalidad_calculo, filtros.modalidad_calculo)
    ) {
      return false;
    }

    // BUSQUEDA GENERAL

    if (palabrasBusqueda.length > 0) {
      const textoRegistro = normalizarBusqueda(
        [
          registro.semestre_codigo,

          registro.facultad_nombre,

          registro.escuela_nombre,

          registro.curso_nombre,

          registro.ciclo,

          registro.docente_nombre,

          registro.responsabilidad_nombre,

          registro.estado_administrativo,
        ].join(" "),
      );

      const coincideBusqueda = palabrasBusqueda.every((palabra) =>
        textoRegistro.includes(palabra),
      );

      if (!coincideBusqueda) {
        return false;
      }
    }

    return true;
  });
}

// =============================================
// CALCULAR INDICADORES ECONOMICOS
// =============================================

export function calcularIndicadoresRemuneraciones(
  registros: readonly RemuneracionResumen[],
): IndicadoresRemuneraciones {
  const docentes = new Set<string>();

  const cursos = new Set<string>();

  const trabajos = new Set<string>();

  // CONTADORES

  let trabajosSinRemuneracion = 0;

  let remuneracionesRegistradas = 0;

  let remuneracionesPendientes = 0;

  let remuneracionesEnProceso = 0;

  let remuneracionesAprobadas = 0;

  let remuneracionesConDescuento = 0;

  // ACUMULADORES MONETARIOS

  let montoBaseTotal = 0n;

  let montoBaseSinRemuneracion = 0n;

  let montoBaseRegistrado = 0n;

  let montoDescuentoTotal = 0n;

  let montoRemuneracionTotal = 0n;

  let montoDesembolsadoTotal = 0n;

  let saldoPendienteTotal = 0n;

  // PROCESAR REGISTROS

  for (const registro of registros) {
    // Evitar duplicaciones economicas.

    if (trabajos.has(registro.trabajo_id)) {
      throw new Error("TRABAJO_DUPLICADO_EN_REMUNERACIONES");
    }

    trabajos.add(registro.trabajo_id);

    docentes.add(registro.docente_id);

    cursos.add(registro.curso_semestre_id);

    // REMUNERACION BASE

    const montoBase = solesACentimos(registro.monto_base);

    if (montoBase < 0n) {
      throw new Error("MONTO_BASE_INVALIDO");
    }

    montoBaseTotal += montoBase;

    // TRABAJO SIN REMUNERACION REGISTRADA

    if (registro.estado_registro === "sin_remuneracion") {
      if (
        registro.remuneracion_id !== null ||
        registro.monto_final !== null ||
        registro.monto_descuento !== null ||
        registro.saldo_pendiente !== null ||
        registro.estado_administrativo !== null ||
        registro.modalidad_calculo !== null ||
        registro.estado_pago !== null ||
        solesACentimos(registro.monto_desembolsado) !== 0n
      ) {
        throw new Error("REGISTRO_REMUNERACION_INCONSISTENTE");
      }

      trabajosSinRemuneracion++;

      montoBaseSinRemuneracion += montoBase;

      continue;
    }

    // VALIDAR REMUNERACION REGISTRADA

    if (
      registro.estado_registro !== "registrada" ||
      !registro.remuneracion_id ||
      registro.monto_final === null ||
      registro.monto_descuento === null ||
      registro.saldo_pendiente === null ||
      registro.estado_administrativo === null ||
      registro.modalidad_calculo === null ||
      registro.estado_pago === null
    ) {
      throw new Error("REGISTRO_REMUNERACION_INCONSISTENTE");
    }

    // IMPORTES ECONOMICOS REGISTRADOS

    const montoFinal = solesACentimos(registro.monto_final);

    const montoDescuento = solesACentimos(registro.monto_descuento);

    const montoDesembolsado = solesACentimos(registro.monto_desembolsado);

    const saldoPendiente = solesACentimos(registro.saldo_pendiente);

    // VERIFICAR CONSISTENCIA ECONOMICA

    if (
      montoFinal < 0n ||
      montoDescuento < 0n ||
      montoDesembolsado < 0n ||
      saldoPendiente < 0n ||
      montoFinal > montoBase ||
      montoDesembolsado > montoFinal ||
      montoBase - montoFinal !== montoDescuento ||
      montoFinal - montoDesembolsado !== saldoPendiente
    ) {
      throw new Error("IMPORTES_REMUNERACION_INCONSISTENTES");
    }

    // VALIDAR ESTADO DE PAGO

    const estadoPagoEsperado =
      montoFinal === 0n
        ? "sin_importe"
        : montoDesembolsado === 0n
          ? "sin_desembolso"
          : montoDesembolsado === montoFinal
            ? "pagado"
            : "parcial";

    if (registro.estado_pago !== estadoPagoEsperado) {
      throw new Error("ESTADO_PAGO_INCONSISTENTE");
    }

    // ACUMULAR IMPORTES

    remuneracionesRegistradas++;

    montoBaseRegistrado += montoBase;

    montoDescuentoTotal += montoDescuento;

    montoRemuneracionTotal += montoFinal;

    montoDesembolsadoTotal += montoDesembolsado;

    saldoPendienteTotal += saldoPendiente;

    // CONTABILIZAR DESCUENTOS

    if (montoDescuento > 0n) {
      remuneracionesConDescuento++;
    }

    // CONTABILIZAR ESTADOS ADMINISTRATIVOS

    switch (registro.estado_administrativo) {
      case "Pendiente":
        remuneracionesPendientes++;

        break;

      case "En proceso":
        remuneracionesEnProceso++;

        break;

      case "Aprobado":
        remuneracionesAprobadas++;

        break;

      default:
        throw new Error("ESTADO_ADMINISTRATIVO_INVALIDO");
    }
  }

  // RESULTADO CONSOLIDADO

  return {
    total_trabajos: trabajos.size,

    total_docentes: docentes.size,

    total_cursos: cursos.size,

    trabajos_sin_remuneracion: trabajosSinRemuneracion,

    remuneraciones_registradas: remuneracionesRegistradas,

    remuneraciones_pendientes: remuneracionesPendientes,

    remuneraciones_en_proceso: remuneracionesEnProceso,

    remuneraciones_aprobadas: remuneracionesAprobadas,

    remuneraciones_con_descuento: remuneracionesConDescuento,

    monto_base_total: centimosASolesTexto(montoBaseTotal),

    monto_base_sin_remuneracion: centimosASolesTexto(montoBaseSinRemuneracion),

    monto_base_registrado: centimosASolesTexto(montoBaseRegistrado),

    monto_descuento_total: centimosASolesTexto(montoDescuentoTotal),

    monto_remuneracion_total: centimosASolesTexto(montoRemuneracionTotal),

    monto_desembolsado_total: centimosASolesTexto(montoDesembolsadoTotal),

    saldo_pendiente_total: centimosASolesTexto(saldoPendienteTotal),
  };
}

// =============================================
// FILTRAR Y CONSOLIDAR EN UNA SOLA OPERACION
// =============================================

export function obtenerResumenRemuneraciones<T extends RemuneracionResumen>(
  registros: readonly T[],

  filtros: FiltrosRemuneraciones = {},
): {
  registros: T[];

  indicadores: IndicadoresRemuneraciones;
} {
  const registrosFiltrados = filtrarRemuneraciones(registros, filtros);

  return {
    registros: registrosFiltrados,

    indicadores: calcularIndicadoresRemuneraciones(registrosFiltrados),
  };
}
