// Enlaces externos de monitoreo; nunca se consultan desde el servidor.
export const MAX_ENLACE_RECURSOS = 2048;

export function enlaceSeguroMonitoreo(valor: unknown): string | null {
  if (typeof valor !== "string") return null;

  const texto = valor.trim();
  if (!/^https?:\/\/[^/\s?#@]+/i.test(texto) || /[\u0000-\u001f\u007f\\]/.test(texto)) {
    return null;
  }

  try {
    const enlace = new URL(texto);
    if (
      (enlace.protocol !== "https:" && enlace.protocol !== "http:") ||
      !enlace.hostname ||
      /@/.test(texto.match(/^https?:\/\/([^/?#]*)/i)?.[1] ?? "") ||
      enlace.username ||
      enlace.password
    ) {
      return null;
    }
    return enlace.href;
  } catch {
    return null;
  }
}

export function esEnlaceRecursosValido(valor: string): boolean {
  return (
    valor.length <= MAX_ENLACE_RECURSOS &&
    !/\s/.test(valor) &&
    enlaceSeguroMonitoreo(valor) !== null
  );
}
