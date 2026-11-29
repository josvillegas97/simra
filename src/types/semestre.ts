export interface Semestre {
  id: string;
  codigo: string;
  inicio: string | null;
  fin: string | null;
  created_at: string;
  updated_at: string;
}

export interface SemestreInput {
  codigo: string;
  inicio: string | null;
  fin: string | null;
}
