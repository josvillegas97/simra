// =====================================================
// SIMRA - MONITOREO MATRICIAL
// ETAPA 31.4.11
// TIPOS E INTERFACES
// =====================================================

import type {
  UUID,
  MonitoreoCursoDetalle,
  MonitoreoLMS,
  MonitoreoUnidadDetalle,
  MonitoreoSesionDetalle,
  MonitoreoRecurso,
} from "./monitoreo.ts";

import type {
  FiltrosAcademicosMonitoreo,
  OpcionCursoMonitoreo,
} from "../lib/monitoreo-filtros.ts";

import type {
  CatalogosAcademicosMonitoreo,
  CatalogosPersonalMonitoreo,
  CatalogosLMSMonitoreo,
} from "./monitoreo-catalogos.ts";

// =====================================================
// INFORMACION INSTITUCIONAL DE LA MATRIZ
// =====================================================

export interface DocenteMonitoreoMatricial {
  id: UUID;
  nombre_completo: string;
}

export interface CursoInstitucionalMatricial extends OpcionCursoMonitoreo {
  nombre_curso: string;
  carpeta_url: string | null;

  nombre_facultad: string;

  nombre_escuela: string;

  docentes: DocenteMonitoreoMatricial[];
}

// =====================================================
// 1. FILA DEL MONITOREO MATRICIAL
// =====================================================

export interface FilaMonitoreoMatricial {
  curso_semestre_id: UUID;

  monitoreo: MonitoreoCursoDetalle | null;

  lms: MonitoreoLMS | null;
}

// =====================================================
// 2. SOLICITUD DE CONSULTA MATRICIAL
// =====================================================

export interface SolicitudMonitoreoMatricial extends FiltrosAcademicosMonitoreo {
  busqueda?: string;
  pagina?: number;
}

// =====================================================
// 3. RESULTADO DE CONSULTA MATRICIAL
// =====================================================

export interface ResultadoMonitoreoMatricial {
  filas: FilaMonitoreoMatricial[];

  total_cursos: number;

  cursos_con_monitoreo: number;

  cursos_sin_monitoreo: number;
}

// =====================================================
// 4. RESULTADO PAGINADO DE LA API MATRICIAL
// =====================================================

export interface ResultadoConsultaMatricial extends ResultadoMonitoreoMatricial {
  cursos: CursoInstitucionalMatricial[];

  pagina: number;

  tamano_pagina: number;

  total_paginas: number;

  total_cursos_filtrados: number;
}

// =====================================================
// 5. DISTRIBUCION VISUAL DE LA MATRIZ
// =====================================================

export type ModoVisualizacionMatricial = "compacto" | "detallado";

export interface ConfiguracionVisualMatricial {
  unidades_visibles: number[];

  sesiones_visibles: number[];

  mostrar_datos_generales: boolean;

  mostrar_lms: boolean;

  mostrar_inactivos: boolean;

  modo: ModoVisualizacionMatricial;

  ancho_columnas: number;

  anchos_individuales: Record<string, number>;

  columnas_ocultas: string[];
}

// =====================================================
// 6. COLUMNAS DINAMICAS
// =====================================================

export interface ColumnaSesionMatricial {
  numero: number;

  etiqueta: string;
}

export interface ColumnaUnidadMatricial {
  numero: number;

  etiqueta: string;
}

// =====================================================
// 7. SESIONES Y RECURSOS POR CURSO
// =====================================================

export interface BloqueSesionMatricial {
  unidad: MonitoreoUnidadDetalle;

  sesion: MonitoreoSesionDetalle;

  recursos: MonitoreoRecurso[];
}

// =====================================================
// 8. FILA VISUAL DE LA MATRIZ
// =====================================================

export interface FilaVisualMatricial {
  curso: CursoInstitucionalMatricial;

  monitoreo: MonitoreoCursoDetalle | null;

  lms: MonitoreoLMS | null;

  sesiones: Map<number, BloqueSesionMatricial[]>;
}

// =====================================================
// 9. ESTRUCTURA VISUAL CONSOLIDADA
// =====================================================

export interface EstructuraVisualMatricial {
  filas: FilaVisualMatricial[];

  unidades: ColumnaUnidadMatricial[];

  sesiones: ColumnaSesionMatricial[];
}

// =====================================================
// 10. CATALOGOS PARA RENDERIZADO MATRICIAL
// =====================================================

export interface CatalogosRenderizadoMatricial
  extends
    CatalogosAcademicosMonitoreo,
    CatalogosPersonalMonitoreo,
    CatalogosLMSMonitoreo {}
