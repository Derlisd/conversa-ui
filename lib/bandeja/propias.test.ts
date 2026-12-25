import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { accionesPropias, anotarPropias, compartirPropias } from "./propias";

beforeEach(() => void vi.useFakeTimers({ toFake: ["Date"] }));
afterEach(() => {
  vi.setSystemTime(Date.now() + 60_000);
  vi.useRealTimers();
});

describe("accionesPropias", () => {
  it("anota la conversación de cada acción y las de una masiva, por 15 s", () => {
    anotarPropias("conversaciones/c1/tomar");
    anotarPropias("masivo", { ids: ["c2", "c3"] });
    anotarPropias("vistas", { nombre: "x" });
    anotarPropias("conversaciones/c4/envios/k/comprobar");
    expect([...accionesPropias()].sort()).toEqual(["c1", "c2", "c3"]);
    vi.setSystemTime(Date.now() + 15_000);
    expect(accionesPropias().size).toBe(0);
  });

  it("se entera de lo hecho en otra pestaña", async () => {
    const dejar = compartirPropias();
    const otra = new BroadcastChannel("bandeja-propias");
    otra.postMessage(["c9"]);
    await vi.waitFor(() => expect(accionesPropias().has("c9")).toBe(true));
    otra.close();
    dejar();
  });
});
