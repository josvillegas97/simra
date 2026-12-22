// =====================================================
// SIMRA - MODULO DE MONITOREO ACADEMICO
// ETAPA 31.3.2 - TIPOS E INTERFACES
// MIGRACION 051
// =====================================================

import type { TipoPersonalDisenador } from "./monitoreo-catalogos.ts";

// =====================================================
// 1. TIPOS GENERALES
// =====================================================

export type UUID = string;

export type FechaHoraMonitoreo = string;

export type TipoSesionMonitoreo = "recursos" | "evaluacion";

export type TipoPersonalMonitoreo = TipoPersonalDisenador;

export type EstadoDespliegueMonitoreo =
  "pendiente" | "en_despliegue" | "finalizado" | "evaluacion";

export interface RegistroMonitoreo {
  id: UUID;
  created_at: FechaHoraMonitoreo;
  updated_at: FechaHoraMonitoreo;
}

// =====================================================
// 2. MONITOREO DE CURSOS
// =====================================================

export interface MonitoreoCurso extends RegistroMonitoreo {
  curso_semestre_id: UUID;
  empresa_id: UUID | null;
  di_id: UUID | null;
  estado_mdi_id: UUID | null;
  observacion_monitoreo: string | null;
  recursos_url: string | null;
}

export interface CrearMonitoreoCurso {
  curso_semestre_id: UUID;
  empresa_id?: UUID | null;
  di_id?: UUID | null;
  estado_mdi_id?: UUID | null;
  observacion_monitoreo?: string | null;
  recursos_url?: string | null;
}

export type ActualizarMonitoreoCurso = Partial<
  Omit<CrearMonitoreoCurso, "curso_semestre_id">
>;

// =====================================================
// 3. UNIDADES ACADEMICAS
// =====================================================

export interface MonitoreoUnidad extends RegistroMonitoreo {
  monitoreo_curso_id: UUID;
  numero: number;
  nombre: string | null;
  activo: boolean;
}

export interface CrearMonitoreoUnidad {
  monitoreo_curso_id: UUID;
  numero: number;
  nombre?: string | null;
  activo?: boolean;
}

export type ActualizarMonitoreoUnidad = Partial<
  Omit<CrearMonitoreoUnidad, "monitoreo_curso_id">
>;

// =====================================================
// 4. SESIONES ACADEMICAS
// =====================================================

export interface MonitoreoSesion extends RegistroMonitoreo {
  monitoreo_curso_id: UUID;
  unidad_id: UUID;
  numero: number;
  nombre: string | null;
  tipo_sesion: TipoSesionMonitoreo;
  activo: boolean;
}

export interface CrearMonitoreoSesion {
  monitoreo_curso_id: UUID;
  unidad_id: UUID;
  numero: number;
  nombre?: string | null;
  tipo_sesion?: TipoSesionMonitoreo;
  activo?: boolean;
}

export type ActualizarMonitoreoSesion = Partial<
  Omit<CrearMonitoreoSesion, "monitoreo_curso_id">
>;

// =====================================================
// 5. CONDICION LABORAL DEL DISENADOR
// =====================================================

export interface RecursoSinDisenador {
  disenador_id: null;
  tipo_personal: null;
  fuera_horario: null;
}

export interface RecursoConDisenador {
  disenador_id: UUID;
  tipo_personal: TipoPersonalMonitoreo;
  fuera_horario: boolean;
}

export type CondicionLaboralRecurso = RecursoSinDisenador | RecursoConDisenador;

// =====================================================
// 6. RECURSOS DEL CURSO
// =====================================================

export interface RecursoCursoBase extends RegistroMonitoreo {
  curso_semestre_id: UUID;
  sesion_id: UUID;
  tipo_recurso_id: UUID;
  nombre: string | null;
  enlace: string | null;
  estado_recurso_id: UUID;
  fecha_implementacion: FechaHoraMonitoreo | null;
  activo: boolean;
}

export type MonitoreoRecurso = RecursoCursoBase & CondicionLaboralRecurso;

export interface CrearMonitoreoRecursoBase {
  curso_semestre_id: UUID;
  sesion_id: UUID;
  tipo_recurso_id: UUID;
  nombre?: string | null;
  enlace?: string | null;
  estado_recurso_id: UUID;
  activo?: boolean;
}

export type CrearMonitoreoRecurso = CrearMonitoreoRecursoBase &
  (
    | CondicionLaboralRecurso
    | {
        disenador_id?: never;
        tipo_personal?: never;
        fuera_horario?: never;
      }
  );

export type ActualizarMonitoreoRecurso = Partial<
  Omit<CrearMonitoreoRecursoBase, "curso_semestre_id" | "sesion_id">
> &
  (
    | CondicionLaboralRecurso
    | {
        disenador_id?: never;
        tipo_personal?: never;
        fuera_horario?: never;
      }
  );

// =====================================================
// 7. DESPLIEGUE Y RESPONSABLE TI
// =====================================================

export interface MonitoreoDespliegue extends RegistroMonitoreo {
  sesion_id: UUID;
  responsable_ti_id: UUID;
  fecha_asignacion: FechaHoraMonitoreo;
}

export interface CrearMonitoreoDespliegue {
  sesion_id: UUID;
  responsable_ti_id: UUID;
}

// La reasignacion de TI no se habilita en esta etapa.
// Requiere implementar previamente su historial.

// =====================================================
// 8. INFORMACION LMS
// =====================================================

export interface MonitoreoLMS extends RegistroMonitoreo {
  curso_semestre_id: UUID;
  programa_curricular: string | null;
  planificacion_base: string | null;
  ciclo_lms: string | null;
  observacion_despliegue: string | null;
  observacion_lms: string | null;
}

export interface CrearMonitoreoLMS {
  curso_semestre_id: UUID;
  programa_curricular?: string | null;
  planificacion_base?: string | null;
  ciclo_lms?: string | null;
  observacion_despliegue?: string | null;
  observacion_lms?: string | null;
}

export type ActualizarMonitoreoLMS = Partial<
  Omit<CrearMonitoreoLMS, "curso_semestre_id">
>;

// =====================================================
// 9. VISTA DE AVANCE DE SESIONES
// =====================================================

export interface MonitoreoAvanceSesion {
  sesion_id: UUID;
  monitoreo_curso_id: UUID;
  tipo_sesion: TipoSesionMonitoreo;
  activo: boolean;
  updated_at: FechaHoraMonitoreo;
  responsable_ti_id: UUID | null;
  recursos_activos: number;
  recursos_aprobados: number;
  recursos_implementados: number;
  estado_despliegue: EstadoDespliegueMonitoreo;
}

// =====================================================
// 10. TABLAS AUTORIZADAS PARA OPERACIONES RPC
// =====================================================

export type TablaMonitoreo =
  | "monitoreo_cursos"
  | "monitoreo_unidades"
  | "monitoreo_sesiones"
  | "recursos_curso"
  | "monitoreo_despliegues"
  | "monitoreo_lms";

export interface RegistrosPorTablaMonitoreo {
  monitoreo_cursos: MonitoreoCurso;
  monitoreo_unidades: MonitoreoUnidad;
  monitoreo_sesiones: MonitoreoSesion;
  recursos_curso: MonitoreoRecurso;
  monitoreo_despliegues: MonitoreoDespliegue;
  monitoreo_lms: MonitoreoLMS;
}

export interface CreacionPorTablaMonitoreo {
  monitoreo_cursos: CrearMonitoreoCurso;
  monitoreo_unidades: CrearMonitoreoUnidad;
  monitoreo_sesiones: CrearMonitoreoSesion;
  recursos_curso: CrearMonitoreoRecurso;
  monitoreo_despliegues: CrearMonitoreoDespliegue;
  monitoreo_lms: CrearMonitoreoLMS;
}

export interface ActualizacionPorTablaMonitoreo {
  monitoreo_cursos: ActualizarMonitoreoCurso;
  monitoreo_unidades: ActualizarMonitoreoUnidad;
  monitoreo_sesiones: ActualizarMonitoreoSesion;
  recursos_curso: ActualizarMonitoreoRecurso;
  monitoreo_despliegues: never;
  monitoreo_lms: ActualizarMonitoreoLMS;
}

// =====================================================
// 11. PARAMETROS RPC DE GUARDADO
// =====================================================

export type CrearMonitoreoRPC<T extends TablaMonitoreo> = {
  p_tabla: T;
  p_id: null;
  p_updated_at_esperado: null;
  p_datos: CreacionPorTablaMonitoreo[T];
};

export type ActualizarMonitoreoRPC<T extends TablaMonitoreo> = {
  p_tabla: T;
  p_id: UUID;
  p_updated_at_esperado: FechaHoraMonitoreo;
  p_datos: ActualizacionPorTablaMonitoreo[T];
};

export type GuardarMonitoreoRPC<T extends TablaMonitoreo> =
  CrearMonitoreoRPC<T> | ActualizarMonitoreoRPC<T>;

// =====================================================
// 12. PARAMETROS RPC DE IMPLEMENTACION
// =====================================================

export interface ImplementarMonitoreoRPC {
  p_sesion_id: UUID;
  p_updated_at_esperado: FechaHoraMonitoreo;
  p_recurso_id?: UUID | null;
}

export interface ResultadoImplementacionMonitoreo {
  sesion_id: UUID;
  recursos_activos: number;
  implementados: number;
  actualizados: number;
  estado: "finalizado" | "en_despliegue";
  updated_at: FechaHoraMonitoreo;
}

// =====================================================
// 13. ESTRUCTURA JERARQUICA DE MONITOREO
// =====================================================

export interface MonitoreoSesionDetalle extends MonitoreoSesion {
  recursos: MonitoreoRecurso[];
  despliegue: MonitoreoDespliegue | null;
  avance: MonitoreoAvanceSesion | null;
}

export interface MonitoreoUnidadDetalle extends MonitoreoUnidad {
  sesiones: MonitoreoSesionDetalle[];
}

export interface MonitoreoCursoDetalle extends MonitoreoCurso {
  unidades: MonitoreoUnidadDetalle[];
  lms: MonitoreoLMS | null;
}

// =====================================================
// 14. CREACION MASIVA DE ESTRUCTURA ACADEMICA
// MIGRACION 055
// =====================================================

export interface CrearEstructuraAcademicaMasivaRPC {
  p_monitoreo_curso_id: UUID;

  p_cantidades_sesiones: number[];

  p_ultima_unidad_esperada: number;

  p_ultima_sesion_esperada: number;
}

export interface ResultadoEstructuraAcademicaMasiva {
  monitoreo_curso_id: UUID;

  unidades_creadas: number;

  sesiones_creadas: number;

  ultima_unidad: number;

  ultima_sesion: number;
}

// =====================================================
// 15. CREACION DE RECURSOS DESDE EL MONITOREO MATRICIAL
// MIGRACION 056
// =====================================================

export interface CrearRecursoMatricialRPC {
  p_curso_semestre_id: UUID;

  p_sesion_id: UUID;

  p_updated_at_esperado: FechaHoraMonitoreo;

  p_tipo_recurso_id: UUID;

  p_estado_recurso_id: UUID;
}

export interface ResultadoCreacionRecursoMatricial {
  recurso: MonitoreoRecurso;

  sesion_updated_at: FechaHoraMonitoreo;
}
