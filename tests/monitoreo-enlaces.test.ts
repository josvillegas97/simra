import test from "node:test";
import assert from "node:assert/strict";
import { enlaceSeguroMonitoreo, esEnlaceRecursosValido } from "../src/lib/monitoreo-enlaces.ts";

test("ETAPA 38 - Enlaces externos HTTP(S) y rechazo de esquemas inseguros", () => {
  const url = "https://example.org/recursos?curso=1";
  assert.equal(enlaceSeguroMonitoreo(url), url);
  assert.equal(esEnlaceRecursosValido(url), true);
  for (const invalido of [
    "",
    "javascript:alert(1)",
    "//example.org",
    "https:///example.org",
    "https://@example.org",
    "https://user:password@example.org",
    "https://example.org\\ruta",
  ]) {
    assert.equal(enlaceSeguroMonitoreo(invalido), null);
    assert.equal(esEnlaceRecursosValido(invalido), false);
  }
  assert.equal(esEnlaceRecursosValido("https://example.org/mi carpeta"), false);
  assert.equal(esEnlaceRecursosValido("https://example.org/" + "a".repeat(2048)), false);
});
