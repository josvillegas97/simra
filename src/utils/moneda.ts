// =============================================
// UTILIDADES MONETARIAS DE SIMRA
// =============================================

export type ImporteMonetario = number | string;

const CENTIMOS_POR_SOL = BigInt(100);

const formatoMonedaPEN = new Intl.NumberFormat("es-PE", {
  style: "currency",
  currency: "PEN",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

// =============================================
// CONVERTIR SOLES A CÉNTIMOS
// =============================================

export function solesACentimos(importe: ImporteMonetario): bigint {
  if (typeof importe === "number" && !Number.isFinite(importe)) {
    throw new Error("El importe monetario no es válido.");
  }

  const texto = String(importe).trim();

  const patron = /^-?\d+(?:\.\d{1,2})?$/;

  if (!patron.test(texto)) {
    throw new Error(
      "El importe monetario debe tener " + "como máximo dos decimales.",
    );
  }

  const negativo = texto.startsWith("-");

  const valorAbsoluto = negativo ? texto.slice(1) : texto;

  const [parteEntera, parteDecimal = ""] = valorAbsoluto.split(".");

  const centimos =
    BigInt(parteEntera) * CENTIMOS_POR_SOL +
    BigInt(parteDecimal.padEnd(2, "0"));

  // Los valores numéricos deben poder
  // representarse con seguridad en céntimos.

  if (
    typeof importe === "number" &&
    centimos > BigInt(Number.MAX_SAFE_INTEGER)
  ) {
    throw new Error(
      "El importe supera el límite de precisión " +
        "numérica. Utiliza una cadena decimal.",
    );
  }

  return negativo ? -centimos : centimos;
}

// =============================================
// CONVERTIR CÉNTIMOS A TEXTO DECIMAL
// =============================================

export function centimosASolesTexto(centimos: bigint): string {
  const negativo = centimos < BigInt(0);

  const valorAbsoluto = negativo ? -centimos : centimos;

  const soles = valorAbsoluto / CENTIMOS_POR_SOL;

  const decimales = (valorAbsoluto % CENTIMOS_POR_SOL)
    .toString()
    .padStart(2, "0");

  return `${negativo ? "-" : ""}${soles}.${decimales}`;
}

// =============================================
// CONVERTIR CÉNTIMOS A NUMBER
// =============================================

export function centimosASoles(centimos: bigint): number {
  if (
    centimos > BigInt(Number.MAX_SAFE_INTEGER) ||
    centimos < -BigInt(Number.MAX_SAFE_INTEGER)
  ) {
    throw new Error("El importe supera el límite de " + "precisión numérica.");
  }

  const importe = Number(centimosASolesTexto(centimos));

  // Verificar que la conversión no
  // pierda precisión monetaria.

  if (solesACentimos(importe) !== centimos) {
    throw new Error(
      "No se puede convertir el importe " + "sin perder precisión monetaria.",
    );
  }

  return importe;
}

// =============================================
// FORMATEAR CÉNTIMOS COMO MONEDA PERUANA
// =============================================

export function formatearCentimos(centimos: bigint): string {
  const negativo = centimos < BigInt(0);

  const valorAbsoluto = negativo ? -centimos : centimos;

  const soles = valorAbsoluto / CENTIMOS_POR_SOL;

  const decimales = (valorAbsoluto % CENTIMOS_POR_SOL)
    .toString()
    .padStart(2, "0");

  const importeFormateado = formatoMonedaPEN

    .formatToParts(soles)

    .map((parte) => (parte.type === "fraction" ? decimales : parte.value))

    .join("");

  return negativo ? `-${importeFormateado}` : importeFormateado;
}

// =============================================
// FORMATEAR SOLES COMO MONEDA PERUANA
// =============================================

export function formatearMoneda(importe: ImporteMonetario): string {
  return formatearCentimos(solesACentimos(importe));
}

// =============================================
// VALIDAR CANTIDADES ENTERAS
// =============================================

export function validarCantidadEntera(cantidad: number): void {
  if (!Number.isSafeInteger(cantidad) || cantidad <= 0) {
    throw new Error("La cantidad debe ser un número " + "entero positivo.");
  }
}

// =============================================
// CALCULAR SUBTOTAL EN CÉNTIMOS
// =============================================

export function calcularSubtotalCentimos(
  montoUnitario: ImporteMonetario,
  cantidad: number,
): bigint {
  validarCantidadEntera(cantidad);

  const montoCentimos = solesACentimos(montoUnitario);

  if (montoCentimos < BigInt(0)) {
    throw new Error("El monto unitario no puede ser negativo.");
  }

  return montoCentimos * BigInt(cantidad);
}

// =============================================
// SUMAR IMPORTES MONETARIOS
// =============================================

export function sumarImportesCentimos(importes: ImporteMonetario[]): bigint {
  return importes.reduce<bigint>(
    (total, importe) => total + solesACentimos(importe),

    BigInt(0),
  );
}

// =============================================
// RESTAR IMPORTES MONETARIOS
// =============================================

export function restarImportesCentimos(
  importeBase: ImporteMonetario,
  importeDescuento: ImporteMonetario,
): bigint {
  return solesACentimos(importeBase) - solesACentimos(importeDescuento);
}
