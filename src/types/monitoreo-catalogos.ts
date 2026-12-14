// =============================================
// TIPOS GENERALES
// =============================================

export type TipoPersonalDisenador = "Interno" | "Externo";

export type CategoriaPersonalMonitoreo = "di" | "disenadores" | "ti";

export type CategoriaCatalogoLMS =
  "programas_curriculares" | "planificaciones_base" | "ciclos_lms";

export type CategoriaCatalogoMonitoreo =
  | "empresas"
  | "tipos_recurso"
  | "estados_mdi"
  | "estados_recurso"
  | CategoriaCatalogoLMS;

// =============================================
// REGISTROS BASE
// =============================================

export interface RegistroCatalogoMonitoreo {
  id: string;
  activo: boolean;
}

export interface RegistroAuditableMonitoreo extends RegistroCatalogoMonitoreo {
  created_at: string;
  updated_at: string;
}

// =============================================
// EMPRESAS
// =============================================

export interface EmpresaRecurso extends RegistroAuditableMonitoreo {
  codigo: string;
  nombre: string;
}

export interface DatosEmpresaRecurso {
  codigo: string;
  nombre: string;
  activo: boolean;
}

// =============================================
// PERSONAL DE MONITOREO
// =============================================

export interface PersonalMonitoreo extends RegistroAuditableMonitoreo {
  nombres: string;
  apellidos: string;
}

export type DisenadorInstruccional = PersonalMonitoreo;

export type ResponsableTI = PersonalMonitoreo;

export interface DisenadorRecurso extends PersonalMonitoreo {
  tipo_personal: TipoPersonalDisenador | null;
}

export interface DatosPersonalMonitoreo {
  nombres: string;
  apellidos: string;
  activo: boolean;
}

export interface DatosDisenadorRecurso extends DatosPersonalMonitoreo {
  tipo_personal: TipoPersonalDisenador;
}

// =============================================
// TIPOS DE RECURSOS
// =============================================

export interface TipoRecursoMonitoreo extends RegistroAuditableMonitoreo {
  nombre: string;
  orden: number;
}

export interface DatosTipoRecursoMonitoreo {
  nombre: string;
  orden: number;
  activo: boolean;
}

// =============================================
// CATALOGOS OFICIALES LMS
// =============================================

export interface CatalogoLMS extends RegistroAuditableMonitoreo {
  nombre: string;
  orden: number;
}

export interface DatosCatalogoLMS {
  nombre: string;
  orden: number;
  activo: boolean;
}

export type DatosActualizarCatalogoLMS = Omit<DatosCatalogoLMS, "nombre">;

export interface CatalogosLMSMonitoreo {
  programas_curriculares: CatalogoLMS[];

  planificaciones_base: CatalogoLMS[];

  ciclos_lms: CatalogoLMS[];
}

// =============================================
// ESTADOS MDI
// =============================================

export const CODIGOS_ESTADO_MDI = {
  PENDIENTE: "pendiente",
  EN_PROCESO: "en_proceso",
  POR_VALIDAR: "por_validar",
  TERMINADO: "terminado",
} as const;

export type CodigoEstadoMDI =
  (typeof CODIGOS_ESTADO_MDI)[keyof typeof CODIGOS_ESTADO_MDI];

// =============================================
// ESTADOS DE RECURSOS
// =============================================

export const CODIGOS_ESTADO_RECURSO = {
  SIN_MATERIALES: "sin_materiales",
  EN_COLA: "en_cola",
  MAQUETACION: "maquetacion",
  DISENANDO: "disenando",
  POR_REVISAR: "por_revisar",
  OBSERVADO: "observado",
  APROBADO: "aprobado",
  IMPLEMENTADO: "implementado",
} as const;

export type CodigoEstadoRecurso =
  (typeof CODIGOS_ESTADO_RECURSO)[keyof typeof CODIGOS_ESTADO_RECURSO];

// =============================================
// CATALOGO DE ESTADOS
// =============================================

export interface EstadoMonitoreo extends RegistroAuditableMonitoreo {
  codigo: string;
  nombre: string;
  color: string;
  orden: number;
}

export interface DatosEstadoMonitoreo {
  codigo: string;
  nombre: string;
  color: string;
  orden: number;
  activo: boolean;
}

export type DatosActualizarEstadoMonitoreo = Omit<
  DatosEstadoMonitoreo,
  "codigo"
>;

// =============================================
// FILTROS
// =============================================

export interface FiltrosCatalogoMonitoreo {
  busqueda?: string;
  activo?: boolean;
}

export interface FiltrosDisenadoresMonitoreo extends FiltrosCatalogoMonitoreo {
  tipo_personal?: TipoPersonalDisenador;
}

// =============================================
// CATALOGOS AGRUPADOS
// =============================================

export interface CatalogosPersonalMonitoreo {
  disenadores_instruccionales: DisenadorInstruccional[];

  disenadores: DisenadorRecurso[];

  responsables_ti: ResponsableTI[];
}

export interface CatalogosAcademicosMonitoreo {
  empresas: EmpresaRecurso[];

  tipos_recurso: TipoRecursoMonitoreo[];

  estados_mdi: EstadoMonitoreo[];

  estados_recurso: EstadoMonitoreo[];
}

// =============================================
// RESULTADO DE VALIDACIONES
// =============================================

export type ResultadoValidacionMonitoreo<T> =
  | {
      ok: true;
      datos: T;
    }
  | {
      ok: false;
      errores: Record<string, string>;
    };
