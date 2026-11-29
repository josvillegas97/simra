export interface Escuela {
  id: string;
  facultad_id: string;
  nombre: string;
  director: string | null;
  correo_director: string | null;
  celular_director: string | null;
  created_at: string;
  updated_at: string;
}

export interface EscuelaInput {
  facultad_id: string;
  nombre: string;
  director: string | null;
  correo_director: string | null;
  celular_director: string | null;
}
