// =====================================================
// SIMRA - MONITOREO MATRICIAL
// ETAPA 31.4.11
// SERVICIO DE CONSULTA CONSOLIDADA
// =====================================================

import type {
  MonitoreoCursoDetalle,
  MonitoreoUnidadDetalle,
  MonitoreoSesionDetalle,
  MonitoreoAvanceSesion,
} from "../types/monitoreo.ts";

import type {
  FilaMonitoreoMatricial,
  ResultadoMonitoreoMatricial,
} from "../types/monitoreo-matricial.ts";

import {
  verificarEntornoMonitoreo,
  obtenerClienteMonitoreo,
  validarIdMonitoreo,
  procesarErrorBDMonitoreo,
  consultarRegistrosMonitoreoPorIds,
} from "./monitoreo-base.server.ts";

// =====================================================
// 1. CONFIGURACION
// =====================================================

const TAMANO_BLOQUE = 100;

const TAMANO_PAGINA = 500;

const COLUMNAS_AVANCE = `
  sesion_id,
  monitoreo_curso_id,
  tipo_sesion,
  activo,
  updated_at,
  responsable_ti_id,
  recursos_activos,
  recursos_aprobados,
  recursos_implementados,
  estado_despliegue
`;

// =====================================================
// 2. FUNCIONES AUXILIARES
// =====================================================

function agruparPor<T>(
  registros: T[],
  obtenerClave: (registro: T) => string,
): Map<string, T[]> {
  const resultado = new Map<string, T[]>();

  for (const registro of registros) {
    const clave = obtenerClave(registro);

    const grupo = resultado.get(clave);

    if (grupo) {
      grupo.push(registro);
    } else {
      resultado.set(clave, [registro]);
    }
  }

  return resultado;
}

function ordenarPorNumero<
  T extends {
    id: string;
    numero: number;
  },
>(registros: T[]): T[] {
  return [...registros].sort(
    (a, b) => a.numero - b.numero || a.id.localeCompare(b.id),
  );
}

// =====================================================
// 3. CONSULTAR AVANCE AGRUPADO DE SESIONES
// =====================================================

async function consultarAvanceMatricial(
  sesionesIds: readonly string[],
): Promise<MonitoreoAvanceSesion[]> {
  verificarEntornoMonitoreo();

  const ids = Array.from(
    new Set(sesionesIds.map((id) => validarIdMonitoreo(id))),
  );

  if (ids.length === 0) {
    return [];
  }

  const supabase = await obtenerClienteMonitoreo();

  const resultado: MonitoreoAvanceSesion[] = [];

  for (let posicion = 0; posicion < ids.length; posicion += TAMANO_BLOQUE) {
    const bloque = ids.slice(posicion, posicion + TAMANO_BLOQUE);

    let inicio = 0;

    while (true) {
      const { data, error } = await supabase
        .from("v_monitoreo_avance_sesiones")
        .select(COLUMNAS_AVANCE)
        .in("sesion_id", bloque)
        .order("sesion_id", {
          ascending: true,
        })
        .range(inicio, inicio + TAMANO_PAGINA - 1);

      if (error) {
        procesarErrorBDMonitoreo(error);
      }

      const registros = (data ?? []) as unknown as MonitoreoAvanceSesion[];

      resultado.push(...registros);

      if (registros.length < TAMANO_PAGINA) {
        break;
      }

      inicio += TAMANO_PAGINA;
    }
  }

  return resultado;
}

// =====================================================
// 4. CONSULTAR MONITOREO MATRICIAL
// =====================================================

export async function consultarMonitoreoMatricial(
  cursosSemestreIds: readonly string[],
): Promise<ResultadoMonitoreoMatricial> {
  verificarEntornoMonitoreo();

  const idsCursos = Array.from(
    new Set(cursosSemestreIds.map((id) => validarIdMonitoreo(id))),
  );

  // No consultar toda la base de datos
  // cuando no existen cursos seleccionados.

  if (idsCursos.length === 0) {
    return {
      filas: [],
      total_cursos: 0,
      cursos_con_monitoreo: 0,
      cursos_sin_monitoreo: 0,
    };
  }

  // ===================================================
  // 4.1. MONITOREO GENERAL E INFORMACION LMS
  // ===================================================

  const [monitoreos, registrosLMS] = await Promise.all([
    consultarRegistrosMonitoreoPorIds("monitoreo_cursos", idsCursos),

    consultarRegistrosMonitoreoPorIds("monitoreo_lms", idsCursos),
  ]);

  const idsMonitoreos = monitoreos.map((registro) => registro.id);

  // ===================================================
  // 4.2. UNIDADES Y SESIONES
  // ===================================================

  const [unidades, sesiones] = await Promise.all([
    consultarRegistrosMonitoreoPorIds("monitoreo_unidades", idsMonitoreos),

    consultarRegistrosMonitoreoPorIds("monitoreo_sesiones", idsMonitoreos),
  ]);

  const idsSesiones = sesiones.map((registro) => registro.id);

  // ===================================================
  // 4.3. RECURSOS, DESPLIEGUES Y AVANCES
  // ===================================================

  const [recursos, despliegues, avances] = await Promise.all([
    consultarRegistrosMonitoreoPorIds("recursos_curso", idsSesiones),

    consultarRegistrosMonitoreoPorIds("monitoreo_despliegues", idsSesiones),

    consultarAvanceMatricial(idsSesiones),
  ]);

  // ===================================================
  // 4.4. AGRUPAR INFORMACION
  // ===================================================

  const monitoreoPorCurso = new Map(
    monitoreos.map(
      (registro) => [registro.curso_semestre_id, registro] as const,
    ),
  );

  const lmsPorCurso = new Map(
    registrosLMS.map(
      (registro) => [registro.curso_semestre_id, registro] as const,
    ),
  );

  const unidadesPorMonitoreo = agruparPor(
    unidades,
    (registro) => registro.monitoreo_curso_id,
  );

  const sesionesPorUnidad = agruparPor(
    sesiones,
    (registro) => registro.unidad_id,
  );

  const recursosPorSesion = agruparPor(
    recursos,
    (registro) => registro.sesion_id,
  );

  const desplieguePorSesion = new Map(
    despliegues.map((registro) => [registro.sesion_id, registro] as const),
  );

  const avancePorSesion = new Map(
    avances.map((registro) => [registro.sesion_id, registro] as const),
  );

  // ===================================================
  // 4.5. CONSTRUIR FILAS MATRICIALES
  // ===================================================

  const filas: FilaMonitoreoMatricial[] = idsCursos.map((cursoSemestreId) => {
    const monitoreo = monitoreoPorCurso.get(cursoSemestreId) ?? null;

    const lms = lmsPorCurso.get(cursoSemestreId) ?? null;

    // Curso sin monitoreo registrado.

    if (!monitoreo) {
      return {
        curso_semestre_id: cursoSemestreId,

        monitoreo: null,

        lms,
      };
    }

    // Recuperar unidades reales.

    const unidadesCurso = ordenarPorNumero(
      unidadesPorMonitoreo.get(monitoreo.id) ?? [],
    );

    const unidadesDetalle: MonitoreoUnidadDetalle[] = unidadesCurso.map(
      (unidad) => {
        // Recuperar sesiones reales.

        const sesionesUnidad = ordenarPorNumero(
          sesionesPorUnidad.get(unidad.id) ?? [],
        );

        const sesionesDetalle: MonitoreoSesionDetalle[] = sesionesUnidad.map(
          (sesion) => {
            const recursosSesion = recursosPorSesion.get(sesion.id) ?? [];

            return {
              ...sesion,

              recursos: recursosSesion,

              despliegue: desplieguePorSesion.get(sesion.id) ?? null,

              avance: avancePorSesion.get(sesion.id) ?? null,
            };
          },
        );

        return {
          ...unidad,

          sesiones: sesionesDetalle,
        };
      },
    );

    const detalle: MonitoreoCursoDetalle = {
      ...monitoreo,

      unidades: unidadesDetalle,

      lms,
    };

    return {
      curso_semestre_id: cursoSemestreId,

      monitoreo: detalle,

      lms,
    };
  });

  // ===================================================
  // 4.6. RESULTADO CONSOLIDADO
  // ===================================================

  const cursosConMonitoreo = filas.filter(
    (fila) => fila.monitoreo !== null,
  ).length;

  return {
    filas,

    total_cursos: filas.length,

    cursos_con_monitoreo: cursosConMonitoreo,

    cursos_sin_monitoreo: filas.length - cursosConMonitoreo,
  };
}
