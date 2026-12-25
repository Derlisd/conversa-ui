import { afterEach, describe, expect, it, vi } from "vitest";
import { aHoraDelServidor, ahoraDelServidor, sincronizarReloj } from "./reloj";

afterEach(() => void vi.useRealTimers());

describe("la hora del servidor", () => {
  it("corrige el reloj de la computadora con la cabecera Date", () => {
    vi.useFakeTimers({ now: Date.parse("2026-12-01T11:00:00.000Z") });
    sincronizarReloj("Tue, 01 Dec 2026 10:00:00 GMT", Date.now(), Date.now());
    expect(Math.abs(ahoraDelServidor() - Date.parse("2026-12-01T10:00:00.000Z"))).toBeLessThan(1000);
    expect(Math.abs(aHoraDelServidor(Date.now() - 60_000) - Date.parse("2026-12-01T09:59:00.000Z"))).toBeLessThan(1000);
  });
  it("sin cabecera, o ilegible, deja lo que había", () => {
    vi.useFakeTimers({ now: 0 });
    const antes = ahoraDelServidor();
    sincronizarReloj(null, 0, 0);
    sincronizarReloj("cualquier cosa", 0, 0);
    expect(ahoraDelServidor()).toBe(antes);
  });
});
