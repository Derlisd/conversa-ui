import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorBandeja } from "./errores";
import { agruparRecargas, type Fallas } from "./recargas";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

type Parte = "lista" | "contadores";
const pasar = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const armar = (hacer = vi.fn<(p: ReadonlySet<Parte>) => Promise<Fallas<Parte>>>(async () => []), pausa?: () => number) => ({ hacer, r: agruparRecargas<Parte>(hacer, { quieto: 500, maximo: 1500, pausa }) });
const vistas = (hacer: { mock: { calls: [ReadonlySet<Parte>][] } }) => hacer.mock.calls.map(([p]) => [...p].sort());

describe("agruparRecargas", () => {
  it("varios pedidos en 500 ms son una sola recarga, con todo lo pedido", async () => {
    const { hacer, r } = armar();
    r.pedir("lista");
    await pasar(400);
    r.pedir("contadores");
    r.pedir("lista");
    await pasar(500);
    expect(vistas(hacer)).toEqual([["contadores", "lista"]]);
    await pasar(5000);
    expect(hacer).toHaveBeenCalledTimes(1);
  });

  it("si no paran de llegar, igual sale a los 1500 ms del primero, y el último no se pierde", async () => {
    const { hacer, r } = armar();
    for (let i = 0; i < 5; i++) {
      r.pedir("lista");
      if (i < 4) await pasar(400);
    }
    expect(hacer).toHaveBeenCalledTimes(1);
    await pasar(500);
    expect(hacer).toHaveBeenCalledTimes(2);
  });

  it("lo que llega mientras corre una se hace al terminar, sin pisarla", async () => {
    let terminar!: () => void;
    const { hacer, r } = armar(vi.fn(() => new Promise<Fallas<Parte>>((ok) => (terminar = () => ok([])))));
    r.pedir("lista");
    await pasar(500);
    r.pedir("contadores");
    await pasar(10_000);
    expect(hacer).toHaveBeenCalledTimes(1);
    terminar();
    await pasar(0);
    expect(vistas(hacer)).toEqual([["lista"], ["contadores"]]);
  });

  it("una recarga que falla no traba las que siguen", async () => {
    const { hacer, r } = armar(vi.fn(async () => Promise.reject(new Error("x"))));
    r.pedir("lista");
    await pasar(500);
    r.pedir("lista");
    await pasar(500);
    expect(hacer).toHaveBeenCalledTimes(2);
  });

  it("lo que falla por un rato vuelve solo, cada vez más espaciado y sin frenar a lo demás", async () => {
    const veces: number[] = [];
    const inicio = Date.now();
    const { hacer, r } = armar(
      vi.fn(async (p: ReadonlySet<Parte>) => {
        if (!p.has("lista")) return [];
        veces.push(Date.now() - inicio);
        return [["lista", new ErrorBandeja(503, null, "")] as const];
      }),
    );
    r.pedir("lista", "contadores");
    await pasar(500);
    r.pedir("contadores");
    await pasar(500);
    expect(vistas(hacer)).toEqual([["contadores", "lista"], ["contadores"]]);
    await pasar(300_000);
    const esperas = veces.slice(1).map((v, i) => v - veces[i]);
    [2000, 4000, 8000, 16_000, 30_000, 30_000].forEach((base, i) => {
      expect(esperas[i]).toBeGreaterThanOrEqual(base * 0.8 - 1);
      expect(esperas[i]).toBeLessThanOrEqual(base * 1.2 + 1);
    });
  });

  it("al volver la conexión no espera el turno, salvo que lo haya pedido la API", async () => {
    const { hacer, r } = armar();
    r.fallo("lista", new ErrorBandeja(0, null, ""));
    r.fallo("contadores", new ErrorBandeja(429, null, "", {}, 60_000));
    r.reanudar();
    r.pedir("lista", "contadores");
    await pasar(500);
    expect(vistas(hacer)).toEqual([["lista"]]);
    await pasar(80_000);
    expect(vistas(hacer)).toEqual([["lista"], ["contadores"]]);
  });

  it("lo que no se arregla esperando no se repite", async () => {
    const { hacer, r } = armar();
    for (const s of [400, 401, 403, 404, 409]) r.fallo("lista", new ErrorBandeja(s, null, ""));
    await pasar(100_000);
    expect(hacer).not.toHaveBeenCalled();
  });

  it("respeta la pausa entre una y otra", async () => {
    const { hacer, r } = armar(undefined, () => 4000);
    r.pedir("lista");
    await pasar(500);
    r.pedir("lista");
    await pasar(3999);
    expect(hacer).toHaveBeenCalledTimes(1);
    await pasar(1);
    expect(hacer).toHaveBeenCalledTimes(2);
  });

  it("parar suelta lo pendiente; después se puede volver a usar", async () => {
    const { hacer, r } = armar();
    r.pedir("lista");
    r.parar();
    await pasar(5000);
    expect(hacer).not.toHaveBeenCalled();
    r.pedir("lista");
    await pasar(500);
    expect(hacer).toHaveBeenCalledTimes(1);
  });
});
