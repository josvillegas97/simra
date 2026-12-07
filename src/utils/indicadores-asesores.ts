import type {
  ServicioAsesorResumen,
  FiltrosAsesores,
  IndicadoresAsesores,
  ConsolidadoAsesor,
} from "../types/asesor.ts";

import {
  calcularAsesoria,
  validarModalidadAsesoria,
  validarTipoAsesor,
} from "./asesores.ts";

import { solesACentimos, centimosASolesTexto } from "./moneda.ts";

import { validarEstadoAdministrativo } from "./remuneraciones.ts";

// =============================================
// NORMALIZAR BUSQUEDAS
// =============================================

function normalizarBusqueda(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function coincideFiltro(valor: string, filtro?: string): boolean {
  return !filtro || filtro === "todos" || valor === filtro;
}

// =============================================
// FILTRAR SERVICIOS
// =============================================

export function filtrarServiciosAsesores<T extends ServicioAsesorResumen>(
  registros: readonly T[],

  filtros: FiltrosAsesores = {},
): T[] {
  const palabras = normalizarBusqueda(filtros.busqueda ?? "")
    .split(/\s+/)
    .filter(Boolean);

  return registros.filter((registro) => {
    if (
      !coincideFiltro(registro.semestre_id, filtros.semestre_id) ||
      !coincideFiltro(registro.facultad_id, filtros.facultad_id) ||
      !coincideFiltro(registro.escuela_id, filtros.escuela_id) ||
      !coincideFiltro(registro.asesor_id, filtros.asesor_id) ||
      !coincideFiltro(registro.tipo_asesor, filtros.tipo_asesor) ||
      !coincideFiltro(registro.modalidad, filtros.modalidad) ||
      !coincideFiltro(
        registro.estado_administrativo,
        filtros.estado_administrativo,
      ) ||
      !coincideFiltro(registro.estado_pago, filtros.estado_pago)
    ) {
      return false;
    }

    if (palabras.length === 0) {
      return true;
    }

    const contenido = normalizarBusqueda(
      [
        registro.asesor_nombre,
        registro.facultad_nombre,
        registro.escuela_nombre,
        registro.semestre_codigo,
        registro.tipo_asesor,
        registro.modalidad === "sesion" ? "sesion" : "curso",
        registro.descripcion ?? "",
        registro.observacion ?? "",
        registro.estado_administrativo,
      ].join(" "),
    );

    return palabras.every((palabra) => contenido.includes(palabra));
  });
}

// =============================================
// VALIDAR CONSISTENCIA ECONOMICA
// =============================================

function verificarRegistro(registro: ServicioAsesorResumen): void {
  validarModalidadAsesoria(registro.modalidad);

  validarTipoAsesor(registro.tipo_asesor);

  validarEstadoAdministrativo(registro.estado_administrativo);

  const resultado = calcularAsesoria({
    cantidad: registro.cantidad,

    monto_unitario: registro.monto_unitario,

    monto_desembolsado: registro.monto_desembolsado,
  });

  if (
    solesACentimos(resultado.monto_total) !==
      solesACentimos(registro.monto_total) ||
    solesACentimos(resultado.saldo_pendiente) !==
      solesACentimos(registro.saldo_pendiente) ||
    resultado.estado_pago !== registro.estado_pago
  ) {
    throw new Error("SERVICIO_ASESOR_ECONOMICAMENTE_INCONSISTENTE");
  }
}

// =============================================
// CALCULAR INDICADORES
// =============================================

export function calcularIndicadoresAsesores(
  registros: readonly ServicioAsesorResumen[],
): IndicadoresAsesores {
  const servicios = new Set<string>();
  const asesores = new Set<string>();

  const docentes = new Set<string>();
  const externos = new Set<string>();
  const empresas = new Set<string>();

  const facultades = new Set<string>();
  const escuelas = new Set<string>();

  let cantidadCursos = 0;
  let cantidadSesiones = 0;

  let pendientes = 0;
  let enProceso = 0;
  let aprobados = 0;

  let sinDesembolso = 0;
  let pagoParcial = 0;
  let pagados = 0;
  let sinImporte = 0;

  let montoCursos = 0n;
  let montoSesiones = 0n;

  let montoTotal = 0n;
  let montoDesembolsado = 0n;

  for (const registro of registros) {
    if (servicios.has(registro.id)) {
      throw new Error("SERVICIO_ASESOR_DUPLICADO");
    }

    verificarRegistro(registro);

    servicios.add(registro.id);

    asesores.add(registro.asesor_id);

    facultades.add(registro.facultad_id);

    escuelas.add(registro.escuela_id);

    // TIPOS DE ASESORES

    switch (registro.tipo_asesor) {
      case "docente":
        docentes.add(registro.asesor_id);

        break;

      case "persona_externa":
        externos.add(registro.asesor_id);

        break;

      case "empresa_externa":
        empresas.add(registro.asesor_id);

        break;
    }

    // CURSOS Y SESIONES

    const monto = solesACentimos(registro.monto_total);

    if (registro.modalidad === "curso") {
      cantidadCursos += registro.cantidad;

      montoCursos += monto;
    } else {
      cantidadSesiones += registro.cantidad;

      montoSesiones += monto;
    }

    // ESTADOS ADMINISTRATIVOS

    switch (registro.estado_administrativo) {
      case "Pendiente":
        pendientes++;

        break;

      case "En proceso":
        enProceso++;

        break;

      case "Aprobado":
        aprobados++;

        break;
    }

    // ESTADOS FINANCIEROS

    switch (registro.estado_pago) {
      case "sin_desembolso":
        sinDesembolso++;

        break;

      case "parcial":
        pagoParcial++;

        break;

      case "pagado":
        pagados++;

        break;

      case "sin_importe":
        sinImporte++;

        break;
    }

    // ACUMULADOS MONETARIOS

    montoTotal += monto;

    montoDesembolsado += solesACentimos(registro.monto_desembolsado);
  }

  if (
    !Number.isSafeInteger(cantidadCursos) ||
    !Number.isSafeInteger(cantidadSesiones)
  ) {
    throw new Error("CANTIDAD_TOTAL_ASESORIAS_INVALIDA");
  }

  return {
    total_asesores: asesores.size,

    total_docentes_asesores: docentes.size,

    total_personas_externas: externos.size,

    total_empresas_externas: empresas.size,

    total_facultades: facultades.size,

    total_escuelas: escuelas.size,

    total_servicios: servicios.size,

    cantidad_cursos: cantidadCursos,

    cantidad_sesiones: cantidadSesiones,

    servicios_pendientes: pendientes,

    servicios_en_proceso: enProceso,

    servicios_aprobados: aprobados,

    servicios_sin_desembolso: sinDesembolso,

    servicios_pago_parcial: pagoParcial,

    servicios_pagados: pagados,

    servicios_sin_importe: sinImporte,

    monto_cursos: centimosASolesTexto(montoCursos),

    monto_sesiones: centimosASolesTexto(montoSesiones),

    monto_total: centimosASolesTexto(montoTotal),

    monto_desembolsado: centimosASolesTexto(montoDesembolsado),

    saldo_pendiente: centimosASolesTexto(montoTotal - montoDesembolsado),
  };
}

// =============================================
// CONSOLIDAR POR ASESOR
// =============================================

export function consolidarServiciosPorAsesor(
  registros: readonly ServicioAsesorResumen[],
): ConsolidadoAsesor[] {
  // Comprobar previamente la consistencia
  // y ausencia de servicios duplicados.

  calcularIndicadoresAsesores(registros);

  const grupos = new Map<string, ServicioAsesorResumen[]>();

  for (const registro of registros) {
    const grupo = grupos.get(registro.asesor_id) ?? [];

    grupo.push(registro);

    grupos.set(registro.asesor_id, grupo);
  }

  const resultado: ConsolidadoAsesor[] = [];

  for (const grupo of grupos.values()) {
    const asesor = grupo[0];

    const indicadores = calcularIndicadoresAsesores(grupo);

    resultado.push({
      asesor_id: asesor.asesor_id,

      asesor_nombre: asesor.asesor_nombre,

      tipo_asesor: asesor.tipo_asesor,

      total_servicios: indicadores.total_servicios,

      cantidad_cursos: indicadores.cantidad_cursos,

      cantidad_sesiones: indicadores.cantidad_sesiones,

      monto_total: indicadores.monto_total,

      monto_desembolsado: indicadores.monto_desembolsado,

      saldo_pendiente: indicadores.saldo_pendiente,
    });
  }

  return resultado.sort((a, b) => {
    const diferencia =
      solesACentimos(b.monto_total) - solesACentimos(a.monto_total);

    if (diferencia > 0n) {
      return 1;
    }

    if (diferencia < 0n) {
      return -1;
    }

    return a.asesor_nombre.localeCompare(b.asesor_nombre, "es");
  });
}

// =============================================
// RESUMEN FILTRADO
// =============================================

export function obtenerResumenAsesores(
  registros: readonly ServicioAsesorResumen[],
  filtros: FiltrosAsesores = {},
) {
  const servicios = filtrarServiciosAsesores(registros, filtros);

  return {
    servicios,

    indicadores: calcularIndicadoresAsesores(servicios),

    consolidado_asesores: consolidarServiciosPorAsesor(servicios),
  };
}
