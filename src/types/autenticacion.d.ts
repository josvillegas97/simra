import type { RolSimra } from "../lib/autenticacion-permisos";

declare global {
  namespace App {
    interface Locals {
      usuarioSimra?: {
        id: string;

        correo: string;

        rol: RolSimra;
      };
    }
  }
}

export {};
