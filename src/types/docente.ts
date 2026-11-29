export interface TipoContrato {
  id: string;
  nombre: string;
}
export interface DocenteInput {
  nombres: string;
  apellidos: string;
  correo: string | null;
  celular: string | null;
  contratos: string[];
}
export interface Docente extends DocenteInput {
  id: string;
}
