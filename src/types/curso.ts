export interface CursoInput {
  escuela_id: string;
  nombre: string;
  ciclo: number;
  creditos: number;
  ht: number;
  hp: number;
}
export interface Curso extends CursoInput {
  id: string;
}
export interface CursoSemestreInput {
  curso_id: string;
  semestre_id: string;
  estado_id: string | null;
  carpeta_url: string | null;
  observacion: string | null;
}
export interface CursoSemestre extends CursoSemestreInput {
  id: string;
}
export interface EstadoCurso {
  id: string;
  nombre: string;
}
