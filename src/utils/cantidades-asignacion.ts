import { CANTIDAD_ASIGNACION_MAXIMA } from "../types/asignacion.ts";

// =============================================
// VALIDAR CANTIDAD PERSONALIZADA
// =============================================

export function validarCantidadPersonalizadaAsignacion(
  valor: unknown,
): number | null {
  if (valor === null) {
    return null;
  }

  if (
    typeof valor !== "number" ||
    !Number.isSafeInteger(valor) ||
    valor < 1 ||
    valor > CANTIDAD_ASIGNACION_MAXIMA
  ) {
    throw new Error(
      "La cantidad personalizada debe ser un " +
        "número entero entre 1 y 99,999,999.",
    );
  }

  return valor;
}
