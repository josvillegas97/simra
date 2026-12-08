import type {
  CrearPresupuestoInput,
  ActualizarPresupuestoInput,
  DatosCalculoPresupuesto,
  ResultadoCalculoPresupuesto,
  EstadoPresupuesto,
  PresupuestoSemestral,
  PresupuestoAnual,
} from "../types/presupuesto.ts";

import { solesACentimos, centimosASolesTexto } from "./moneda.ts";

import {
  validarIdTrabajoRealizado,
  validarVersionTrabajo,
} from "./trabajos-realizados.ts";

// =============================================
// CONSTANTES
// =============================================

export const MONTO_PRESUPUESTO_MAXIMO = "999999999999.99";

// =============================================
// VALIDAR IMPORTE MONETARIO
// =============================================

export function validarImportePresupuestario(valor: unknown): bigint {
  if (typeof valor !== "string" && typeof valor !== "number") {
    throw new Error("IMPORTE_PRESUPUESTARIO_INVALIDO");
  }

  let centimos: bigint;

  try {
    centimos = solesACentimos(valor);
  } catch {
    throw new Error("IMPORTE_PRESUPUESTARIO_INVALIDO");
  }

  if (centimos < 0n) {
    throw new Error("IMPORTE_PRESUPUESTARIO_INVALIDO");
  }

  return centimos;
}

// =============================================
// VALIDAR PRESUPUESTO ASIGNADO
// =============================================

export function validarMontoPresupuesto(valor: unknown): bigint {
  let centimos: bigint;

  try {
    centimos = validarImportePresupuestario(valor);
  } catch {
    throw new Error("MONTO_PRESUPUESTO_INVALIDO");
  }

  const maximo = solesACentimos(MONTO_PRESUPUESTO_MAXIMO);

  if (centimos > maximo) {
    throw new Error("MONTO_PRESUPUESTO_INVALIDO");
  }

  return centimos;
}

// =============================================
// NORMALIZAR OBSERVACIONES
// =============================================

export function normalizarObservacionPresupuesto(
  valor: unknown,
): string | null {
  if (valor === null || valor === undefined) {
    return null;
  }

  if (typeof valor !== "string") {
    throw new Error("OBSERVACION_PRESUPUESTO_INVALIDA");
  }

  return valor.trim() || null;
}

// =============================================
// VALIDAR CODIGO DE SEMESTRE
// =============================================

export function obtenerAnioSemestre(codigo: string): number {
  const coincidencia = /^(\d{4})-\d+$/.exec(codigo);

  if (!coincidencia) {
    throw new Error("CODIGO_SEMESTRE_INVALIDO");
  }

  const anio = Number(coincidencia[1]);

  if (anio <= 0) {
    throw new Error("CODIGO_SEMESTRE_INVALIDO");
  }

  return anio;
}

// =============================================
// VALIDAR ANIO
// =============================================

export function validarAnioPresupuestario(valor: unknown): number {
  if (
    typeof valor !== "number" ||
    !Number.isInteger(valor) ||
    valor < 1 ||
    valor > 9999
  ) {
    throw new Error("ANIO_PRESUPUESTARIO_INVALIDO");
  }

  return valor;
}

// =============================================
// CALCULAR PORCENTAJE DE EJECUCION
// =============================================

export function calcularPorcentajeEjecucion(
  presupuesto: bigint,

  gasto: bigint,
): string | null {
  if (presupuesto < 0n || gasto < 0n) {
    throw new Error("IMPORTE_PRESUPUESTARIO_INVALIDO");
  }

  // No existe porcentaje cuando el
  // presupuesto asignado es cero.

  if (presupuesto === 0n) {
    return null;
  }

  // Multiplicar por 100 para obtener
  // porcentaje y por 100 para dos decimales.

  const porcentaje = (gasto * 10000n + presupuesto / 2n) / presupuesto;

  return centimosASolesTexto(porcentaje);
}

// =============================================
// DETERMINAR ESTADO PRESUPUESTARIO
// =============================================

export function obtenerEstadoPresupuesto(
  presupuesto: bigint | null,

  gasto: bigint | null,
): EstadoPresupuesto {
  if (presupuesto === null) {
    return "sin_presupuesto";
  }

  if (gasto === null) {
    return "pendiente_integracion";
  }

  const saldo = presupuesto - gasto;

  if (saldo < 0n) {
    return "deficit";
  }

  if (saldo === 0n) {
    return "agotado";
  }

  return "disponible";
}

// =============================================
// CALCULAR PRESUPUESTO
// =============================================

export function calcularPresupuesto(
  datos: DatosCalculoPresupuesto,
): ResultadoCalculoPresupuesto {
  const presupuesto =
    datos.monto_asignado === null
      ? null
      : validarImportePresupuestario(datos.monto_asignado);

  const docentes = validarImportePresupuestario(datos.pago_docentes);

  const asesores =
    datos.pago_asesores === null
      ? null
      : validarImportePresupuestario(datos.pago_asesores);

  const extras =
    datos.trabajos_extras === null
      ? null
      : validarImportePresupuestario(datos.trabajos_extras);

  const disenadores =
    datos.disenadores_externos === null
      ? null
      : validarImportePresupuestario(datos.disenadores_externos);

  // MONTOS ASIGNADOS A EQUIPOS DE DISENO

  const montoEquipoExtras =
    datos.monto_equipo_extras == null
      ? null
      : validarImportePresupuestario(datos.monto_equipo_extras);

  const montoDisenadoresExternos =
    datos.monto_disenadores_externos == null
      ? null
      : validarImportePresupuestario(datos.monto_disenadores_externos);

  const totalAsignadoDiseno =
    montoEquipoExtras !== null && montoDisenadoresExternos !== null
      ? montoEquipoExtras + montoDisenadoresExternos
      : null;

  // Gastos de los modulos disponibles.

  const gastoConocido =
    docentes + (asesores ?? 0n) + (extras ?? 0n) + (disenadores ?? 0n);

  // Verificar si todos los componentes
  // economicos estan disponibles.

  const integracionCompleta =
    asesores !== null && extras !== null && disenadores !== null;

  const gastoProyecto = integracionCompleta ? gastoConocido : null;

  // El saldo definitivo solo puede
  // calcularse con todos los gastos.

  const saldo =
    presupuesto !== null && gastoProyecto !== null
      ? presupuesto - gastoProyecto
      : null;

  const porcentaje =
    presupuesto !== null && gastoProyecto !== null
      ? calcularPorcentajeEjecucion(
          presupuesto,

          gastoProyecto,
        )
      : null;

  // PROYECCION ECONOMICA DEL PROYECTO
  //
  // Los montos asignados a diseno no representan
  // gastos reconocidos ni desembolsos.
  //
  // Se utilizan como estimaciones independientes
  // de la valorizacion real de trabajos.

  const proyeccionCompleta = asesores !== null && totalAsignadoDiseno !== null;

  const gastoProyectado =
    asesores !== null && totalAsignadoDiseno !== null
      ? docentes + asesores + totalAsignadoDiseno
      : null;

  const saldoProyectado =
    presupuesto !== null && gastoProyectado !== null
      ? presupuesto - gastoProyectado
      : null;

  const porcentajeProyectado =
    presupuesto !== null && gastoProyectado !== null
      ? calcularPorcentajeEjecucion(presupuesto, gastoProyectado)
      : null;

  return {
    monto_asignado:
      presupuesto === null ? null : centimosASolesTexto(presupuesto),

    gasto_conocido: centimosASolesTexto(gastoConocido),

    gasto_proyecto:
      gastoProyecto === null ? null : centimosASolesTexto(gastoProyecto),

    saldo_presupuestario: saldo === null ? null : centimosASolesTexto(saldo),

    porcentaje_ejecucion: porcentaje,

    monto_equipo_extras:
      montoEquipoExtras === null
        ? null
        : centimosASolesTexto(montoEquipoExtras),

    monto_disenadores_externos:
      montoDisenadoresExternos === null
        ? null
        : centimosASolesTexto(montoDisenadoresExternos),

    total_asignado_diseno:
      totalAsignadoDiseno === null
        ? null
        : centimosASolesTexto(totalAsignadoDiseno),

    gasto_proyectado:
      gastoProyectado === null ? null : centimosASolesTexto(gastoProyectado),

    saldo_proyectado:
      saldoProyectado === null ? null : centimosASolesTexto(saldoProyectado),

    porcentaje_proyectado: porcentajeProyectado,

    proyeccion_completa: proyeccionCompleta,

    integracion_completa: integracionCompleta,
    estado: obtenerEstadoPresupuesto(
      presupuesto,

      gastoProyecto,
    ),
  };
}

// =============================================
// SUMAR IMPORTES PRESUPUESTARIOS
// =============================================

export function sumarImportesPresupuestarios(
  importes: readonly string[],
): string {
  let total = 0n;

  for (const importe of importes) {
    total += validarImportePresupuestario(importe);
  }

  return centimosASolesTexto(total);
}

// =============================================
// SUMAR IMPORTES OPCIONALES
// =============================================

function sumarImportesOpcionales(
  importes: readonly (string | null)[],
): string | null {
  let total = 0n;

  for (const importe of importes) {
    if (importe === null) {
      return null;
    }

    total += validarImportePresupuestario(importe);
  }

  return centimosASolesTexto(total);
}

// =============================================
// CALCULAR CONSOLIDADO ANUAL
// =============================================

export function calcularPresupuestoAnual(
  anio: number,

  registros: readonly PresupuestoSemestral[],
): PresupuestoAnual {
  validarAnioPresupuestario(anio);

  const semestres = registros

    .filter((registro) => registro.anio === anio)

    .sort((a, b) => a.semestre_codigo.localeCompare(b.semestre_codigo));

  if (semestres.length === 0) {
    throw new Error("ANIO_SIN_SEMESTRES_REGISTRADOS");
  }

  // Impedir duplicaciones en el
  // consolidado financiero.

  const identificadores = new Set<string>();

  for (const semestre of semestres) {
    if (identificadores.has(semestre.semestre_id)) {
      throw new Error("SEMESTRE_DUPLICADO_EN_PRESUPUESTO");
    }

    identificadores.add(semestre.semestre_id);

    if (obtenerAnioSemestre(semestre.semestre_codigo) !== anio) {
      throw new Error("ANIO_SEMESTRE_INCONSISTENTE");
    }
  }

  // PRESUPUESTOS REGISTRADOS

  const semestresConPresupuesto = semestres.filter(
    (semestre) => semestre.monto_asignado !== null,
  );

  const presupuestoRegistrado = sumarImportesPresupuestarios(
    semestresConPresupuesto.map((semestre) => semestre.monto_asignado!),
  );

  const presupuestoCompleto =
    semestresConPresupuesto.length === semestres.length;

  const montoAsignado = presupuestoCompleto ? presupuestoRegistrado : null;

  // COMPONENTES ECONOMICOS

  const pagoDocentes = sumarImportesPresupuestarios(
    semestres.map((semestre) => semestre.pago_docentes),
  );

  const pagoAsesores = sumarImportesOpcionales(
    semestres.map((semestre) => semestre.pago_asesores),
  );

  const trabajosExtras = sumarImportesOpcionales(
    semestres.map((semestre) => semestre.trabajos_extras),
  );

  const disenadoresExternos = sumarImportesOpcionales(
    semestres.map((semestre) => semestre.disenadores_externos),
  );

  // MONTOS ASIGNADOS ANUALES A EQUIPOS DE DISENO

  const montoEquipoExtras = sumarImportesOpcionales(
    semestres.map((semestre) => semestre.monto_equipo_extras),
  );

  const montoDisenadoresExternos = sumarImportesOpcionales(
    semestres.map((semestre) => semestre.monto_disenadores_externos),
  );

  // CALCULO CONSOLIDADO

  const resultado = calcularPresupuesto({
    monto_asignado: montoAsignado,

    pago_docentes: pagoDocentes,

    pago_asesores: pagoAsesores,

    trabajos_extras: trabajosExtras,

    disenadores_externos: disenadoresExternos,

    monto_equipo_extras: montoEquipoExtras,

    monto_disenadores_externos: montoDisenadoresExternos,
  });

  return {
    ...resultado,

    anio,

    total_semestres: semestres.length,

    semestres_con_presupuesto: semestresConPresupuesto.length,

    semestres_sin_presupuesto:
      semestres.length - semestresConPresupuesto.length,

    presupuesto_registrado: presupuestoRegistrado,

    presupuesto_completo: presupuestoCompleto,

    pago_docentes: pagoDocentes,

    pago_asesores: pagoAsesores,

    trabajos_extras: trabajosExtras,

    disenadores_externos: disenadoresExternos,

    costo_materiales: sumarImportesPresupuestarios(
      semestres.map((semestre) => semestre.costo_materiales),
    ),

    desembolsado_docentes: sumarImportesPresupuestarios(
      semestres.map((semestre) => semestre.desembolsado_docentes),
    ),

    pendiente_docentes: sumarImportesPresupuestarios(
      semestres.map((semestre) => semestre.pendiente_docentes),
    ),

    desembolsado_asesores: sumarImportesPresupuestarios(
      semestres.map((semestre) => semestre.desembolsado_asesores),
    ),

    pendiente_asesores: sumarImportesPresupuestarios(
      semestres.map((semestre) => semestre.pendiente_asesores),
    ),

    semestres,
  };
}

// =============================================
// VALIDAR OBJETO DE ENTRADA
// =============================================

function obtenerDatosEntrada(valor: unknown): Record<string, unknown> {
  if (typeof valor !== "object" || valor === null || Array.isArray(valor)) {
    throw new Error("DATOS_PRESUPUESTO_INVALIDOS");
  }

  return valor as Record<string, unknown>;
}

// =============================================
// VALIDAR CREACION DE PRESUPUESTO
// =============================================

export function validarCrearPresupuestoInput(
  valor: unknown,
): CrearPresupuestoInput {
  const datos = obtenerDatosEntrada(valor);

  return {
    semestre_id: validarIdTrabajoRealizado(datos.semestre_id),

    monto_asignado: centimosASolesTexto(
      validarMontoPresupuesto(datos.monto_asignado),
    ),

    observacion: normalizarObservacionPresupuesto(datos.observacion),
  };
}

// =============================================
// VALIDAR ACTUALIZACION DE PRESUPUESTO
// =============================================

export function validarActualizarPresupuestoInput(
  valor: unknown,
): ActualizarPresupuestoInput {
  const datos = obtenerDatosEntrada(valor);

  return {
    id: validarIdTrabajoRealizado(datos.id),

    updated_at_esperado: validarVersionTrabajo(datos.updated_at_esperado),

    monto_asignado: centimosASolesTexto(
      validarMontoPresupuesto(datos.monto_asignado),
    ),

    observacion: normalizarObservacionPresupuesto(datos.observacion),
  };
}

// =============================================
// VALIDAR JUSTIFICACION DEL AJUSTE
// =============================================

export function validarAjustePresupuesto(
  montoAnterior: string,

  montoNuevo: string,

  observacion: unknown,
): void {
  const anterior = validarMontoPresupuesto(montoAnterior);

  const nuevo = validarMontoPresupuesto(montoNuevo);

  const justificacion = normalizarObservacionPresupuesto(observacion);

  if (anterior !== nuevo && justificacion === null) {
    throw new Error("JUSTIFICACION_PRESUPUESTO_REQUERIDA");
  }
}
