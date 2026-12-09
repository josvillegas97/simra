// =====================================================
// SIMRA - MONITOREO ACADEMICO
// ETAPA 31.3.4.5 - SERVICIO ACADEMICO
// MIGRACION 051
// =====================================================

import type {
  MonitoreoCurso,
  MonitoreoUnidad,
  MonitoreoSesion,
  MonitoreoRecurso,
  MonitoreoDespliegue,
  MonitoreoAvanceSesion,
  MonitoreoCursoDetalle,
  MonitoreoUnidadDetalle,
  MonitoreoSesionDetalle,
  TipoSesionMonitoreo,
} from "../types/monitoreo.ts";

import {
  ErrorMonitoreo,
  verificarEntornoMonitoreo,
  obtenerClienteMonitoreo,
  validarIdMonitoreo,
  procesarErrorBDMonitoreo,
  consultarRegistrosMonitoreo,
  obtenerRegistroMonitoreo,
  crearRegistroMonitoreo,
  actualizarRegistroMonitoreo,
} from "./monitoreo-base.server.ts";

import type { FiltrosConsultaMonitoreo } from "./monitoreo-base.server.ts";

// =====================================================
// 1. CONFIGURACION
// =====================================================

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
// 2. FILTROS
// =====================================================

export interface FiltrosMonitoreoCursos {
  curso_semestre_id?: string;
  empresa_id?: string | null;
  di_id?: string | null;
  estado_mdi_id?: string | null;
}

export interface FiltrosMonitoreoSesiones {
  activo?: boolean;
  tipo_sesion?: TipoSesionMonitoreo;
  unidad_id?: string;
}

// =====================================================
// 3. FUNCIONES AUXILIARES
// =====================================================

function exigirRegistro<T>(registro: T | null, mensaje: string): T {
  if (registro === null) {
    throw new ErrorMonitoreo("REGISTRO_NO_ENCONTRADO", mensaje);
  }

  return registro;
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

// =====================================================
// 4. LISTAR MONITOREO DE CURSOS
// =====================================================

export async function listarMonitoreoCursos(
  filtros: FiltrosMonitoreoCursos = {},
): Promise<MonitoreoCurso[]> {
  return consultarRegistrosMonitoreo("monitoreo_cursos", filtros);
}

// =====================================================
// 5. OBTENER MONITOREO POR ID
// =====================================================

export async function obtenerMonitoreoCurso(
  id: string,
): Promise<MonitoreoCurso> {
  const registro = await obtenerRegistroMonitoreo("monitoreo_cursos", id);

  return exigirRegistro(registro, "El registro de monitoreo no existe.");
}

// =====================================================
// 6. OBTENER MONITOREO POR CURSO-SEMESTRE
// =====================================================

export async function obtenerMonitoreoPorCursoSemestre(
  cursoSemestreId: string,
): Promise<MonitoreoCurso | null> {
  verificarEntornoMonitoreo();

  const id = validarIdMonitoreo(cursoSemestreId);

  const registros = await consultarRegistrosMonitoreo("monitoreo_cursos", {
    curso_semestre_id: id,
  });

  return registros[0] ?? null;
}

// =====================================================
// 7. CREAR MONITOREO DE CURSO
// =====================================================

export async function crearMonitoreoCurso(
  entrada: unknown,
): Promise<MonitoreoCurso> {
  return crearRegistroMonitoreo("monitoreo_cursos", entrada);
}

// =====================================================
// 8. ACTUALIZAR MONITOREO DE CURSO
// =====================================================

export async function actualizarMonitoreoCurso(
  id: string,
  updatedAtEsperado: string,
  entrada: unknown,
): Promise<MonitoreoCurso> {
  return actualizarRegistroMonitoreo(
    "monitoreo_cursos",
    id,
    updatedAtEsperado,
    entrada,
  );
}

// =====================================================
// 9. LISTAR UNIDADES DEL CURSO
// =====================================================

export async function listarMonitoreoUnidades(
  monitoreoCursoId: string,
  soloActivas = false,
): Promise<MonitoreoUnidad[]> {
  verificarEntornoMonitoreo();

  const id = validarIdMonitoreo(monitoreoCursoId);

  const filtros: FiltrosConsultaMonitoreo = {
    monitoreo_curso_id: id,
  };

  if (soloActivas) {
    filtros.activo = true;
  }

  const registros = await consultarRegistrosMonitoreo(
    "monitoreo_unidades",
    filtros,
  );

  return ordenarPorNumero(registros);
}

// =====================================================
// 10. OBTENER UNIDAD
// =====================================================

export async function obtenerMonitoreoUnidad(
  id: string,
): Promise<MonitoreoUnidad> {
  const registro = await obtenerRegistroMonitoreo("monitoreo_unidades", id);

  return exigirRegistro(registro, "La unidad académica no existe.");
}

// =====================================================
// 11. CREAR UNIDAD
// =====================================================

export async function crearMonitoreoUnidad(
  entrada: unknown,
): Promise<MonitoreoUnidad> {
  return crearRegistroMonitoreo("monitoreo_unidades", entrada);
}

// =====================================================
// 12. ACTUALIZAR UNIDAD
// =====================================================

export async function actualizarMonitoreoUnidad(
  id: string,
  updatedAtEsperado: string,
  entrada: unknown,
): Promise<MonitoreoUnidad> {
  return actualizarRegistroMonitoreo(
    "monitoreo_unidades",
    id,
    updatedAtEsperado,
    entrada,
  );
}

// =====================================================
// 13. ACTIVAR O DESACTIVAR UNIDAD
// =====================================================

export async function cambiarEstadoMonitoreoUnidad(
  id: string,
  updatedAtEsperado: string,
  activo: boolean,
): Promise<MonitoreoUnidad> {
  return actualizarMonitoreoUnidad(id, updatedAtEsperado, {
    activo,
  });
}

// =====================================================
// 14. LISTAR SESIONES DEL CURSO
// =====================================================

export async function listarMonitoreoSesiones(
  monitoreoCursoId: string,
  filtros: FiltrosMonitoreoSesiones = {},
): Promise<MonitoreoSesion[]> {
  verificarEntornoMonitoreo();

  const id = validarIdMonitoreo(monitoreoCursoId);

  const registros = await consultarRegistrosMonitoreo("monitoreo_sesiones", {
    ...filtros,
    monitoreo_curso_id: id,
  });

  return ordenarPorNumero(registros);
}

// =====================================================
// 15. LISTAR SESIONES DE UNA UNIDAD
// =====================================================

export async function listarSesionesPorUnidad(
  unidadId: string,
  soloActivas = false,
): Promise<MonitoreoSesion[]> {
  verificarEntornoMonitoreo();

  const id = validarIdMonitoreo(unidadId);

  const filtros: FiltrosConsultaMonitoreo = {
    unidad_id: id,
  };

  if (soloActivas) {
    filtros.activo = true;
  }

  const registros = await consultarRegistrosMonitoreo(
    "monitoreo_sesiones",
    filtros,
  );

  return ordenarPorNumero(registros);
}

// =====================================================
// 16. OBTENER SESION
// =====================================================

export async function obtenerMonitoreoSesion(
  id: string,
): Promise<MonitoreoSesion> {
  const registro = await obtenerRegistroMonitoreo("monitoreo_sesiones", id);

  return exigirRegistro(registro, "La sesión académica no existe.");
}

// =====================================================
// 17. CREAR SESION
// =====================================================

export async function crearMonitoreoSesion(
  entrada: unknown,
): Promise<MonitoreoSesion> {
  return crearRegistroMonitoreo("monitoreo_sesiones", entrada);
}

// =====================================================
// 18. ACTUALIZAR SESION
// =====================================================

export async function actualizarMonitoreoSesion(
  id: string,
  updatedAtEsperado: string,
  entrada: unknown,
): Promise<MonitoreoSesion> {
  return actualizarRegistroMonitoreo(
    "monitoreo_sesiones",
    id,
    updatedAtEsperado,
    entrada,
  );
}

// =====================================================
// 19. ACTIVAR O DESACTIVAR SESION
// =====================================================

export async function cambiarEstadoMonitoreoSesion(
  id: string,
  updatedAtEsperado: string,
  activo: boolean,
): Promise<MonitoreoSesion> {
  return actualizarMonitoreoSesion(id, updatedAtEsperado, {
    activo,
  });
}

// =====================================================
// 20. CONSULTAR AVANCE DE SESIONES
// =====================================================

export async function listarAvanceMonitoreoSesiones(
  monitoreoCursoId: string,
): Promise<MonitoreoAvanceSesion[]> {
  verificarEntornoMonitoreo();

  const id = validarIdMonitoreo(monitoreoCursoId);

  const supabase = await obtenerClienteMonitoreo();

  const resultado: MonitoreoAvanceSesion[] = [];

  let inicio = 0;

  while (true) {
    const { data, error } = await supabase
      .from("v_monitoreo_avance_sesiones")
      .select(COLUMNAS_AVANCE)
      .eq("monitoreo_curso_id", id)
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

  return resultado;
}

// =====================================================
// 21. CONSULTAR DESPLIEGUES DEL CURSO
// =====================================================

async function consultarDesplieguesPorSesiones(
  sesiones: MonitoreoSesion[],
): Promise<MonitoreoDespliegue[]> {
  verificarEntornoMonitoreo();

  if (sesiones.length === 0) {
    return [];
  }

  const supabase = await obtenerClienteMonitoreo();

  const resultado: MonitoreoDespliegue[] = [];

  const ids = sesiones.map((sesion) => sesion.id);

  const tamanoBloque = 100;

  for (let inicio = 0; inicio < ids.length; inicio += tamanoBloque) {
    const bloque = ids.slice(inicio, inicio + tamanoBloque);

    const { data, error } = await supabase
      .from("monitoreo_despliegues")
      .select(
        `
        id,
        sesion_id,
        responsable_ti_id,
        fecha_asignacion,
        created_at,
        updated_at
      `,
      )
      .in("sesion_id", bloque)
      .order("sesion_id");

    if (error) {
      procesarErrorBDMonitoreo(error);
    }

    resultado.push(...((data ?? []) as unknown as MonitoreoDespliegue[]));
  }

  return resultado;
}

// =====================================================
// 22. OBTENER DETALLE COMPLETO DEL CURSO
// =====================================================

export async function obtenerMonitoreoCursoDetalle(
  monitoreoCursoId: string,
): Promise<MonitoreoCursoDetalle> {
  verificarEntornoMonitoreo();

  const curso = await obtenerMonitoreoCurso(monitoreoCursoId);

  const [unidades, sesiones, recursos, avances, registrosLMS] =
    await Promise.all([
      listarMonitoreoUnidades(curso.id),

      listarMonitoreoSesiones(curso.id),

      consultarRegistrosMonitoreo("recursos_curso", {
        curso_semestre_id: curso.curso_semestre_id,
      }),

      listarAvanceMonitoreoSesiones(curso.id),

      consultarRegistrosMonitoreo("monitoreo_lms", {
        curso_semestre_id: curso.curso_semestre_id,
      }),
    ]);

  const despliegues = await consultarDesplieguesPorSesiones(sesiones);

  // Agrupar sesiones por unidad.

  const sesionesPorUnidad = agruparPor(sesiones, (sesion) => sesion.unidad_id);

  // Agrupar recursos por sesion.

  const recursosPorSesion = agruparPor(
    recursos,
    (recurso) => recurso.sesion_id,
  );

  // Relacionar el TI con su sesion.

  const desplieguePorSesion = new Map(
    despliegues.map(
      (despliegue) => [despliegue.sesion_id, despliegue] as const,
    ),
  );

  // Relacionar avance con su sesion.

  const avancePorSesion = new Map(
    avances.map((avance) => [avance.sesion_id, avance] as const),
  );

  // Construir estructura jerarquica.

  const unidadesDetalle: MonitoreoUnidadDetalle[] = unidades.map((unidad) => {
    const sesionesUnidad = sesionesPorUnidad.get(unidad.id) ?? [];

    const sesionesDetalle: MonitoreoSesionDetalle[] = sesionesUnidad.map(
      (sesion) => {
        const recursosSesion: MonitoreoRecurso[] =
          recursosPorSesion.get(sesion.id) ?? [];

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
  });

  return {
    ...curso,

    unidades: unidadesDetalle,

    lms: registrosLMS[0] ?? null,
  };
}

// =====================================================
// 23. OBTENER DETALLE POR CURSO-SEMESTRE
// =====================================================

export async function obtenerDetallePorCursoSemestre(
  cursoSemestreId: string,
): Promise<MonitoreoCursoDetalle | null> {
  const monitoreo = await obtenerMonitoreoPorCursoSemestre(cursoSemestreId);

  if (!monitoreo) {
    return null;
  }

  return obtenerMonitoreoCursoDetalle(monitoreo.id);
}
