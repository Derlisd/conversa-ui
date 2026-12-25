import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ apiFetch: vi.fn(), leerSesion: vi.fn(), revalidatePath: vi.fn() }));

vi.mock("@/lib/api", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/api")>()), apiFetch: mocks.apiFetch }));
vi.mock("@/lib/sesion", () => ({ leerSesion: mocks.leerSesion }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "next-action": "x" }) }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({
  redirect: (destino: string) => {
    throw new Error(`REDIRECT ${destino}`);
  },
}));

import { ErrorApi } from "@/lib/api";
/** Para quién se dibujó la pantalla: la persona de la sesión. */
const YO = "e:u";

const form = (campos: [string, string][]) => {
  const f = new FormData();
  for (const [k, v] of campos) f.append(k, v);
  return f;
};
const ID = "33333333-3333-4333-8333-333333333333";
beforeEach(() => {
  vi.clearAllMocks();
  mocks.leerSesion.mockResolvedValue({ tenantId: "e", usuarioId: "u" });
});

import { agregarHostAction, quitarHostAction } from "./acciones";

describe("agregarHostAction", () => {
  it("manda el host y dice cuál quedó (el que normalizó la API)", async () => {
    mocks.apiFetch.mockResolvedValue({ id: ID, host: "cdn.ejemplo.com" });
    expect(await agregarHostAction(YO, {}, form([["host", "  CDN.Ejemplo.com "]]))).toEqual({ agregado: "cdn.ejemplo.com" });
    const [ruta, init] = mocks.apiFetch.mock.calls[0];
    expect(ruta).toBe("/hosts-permitidos");
    expect(JSON.parse(init.body)).toEqual({ host: "CDN.Ejemplo.com" });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/hosts");
  });
  it("un host vacío no llama a la API", async () => {
    expect((await agregarHostAction(YO, {}, form([["host", " "]]))).error).toContain("host");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("un 400 explica el formato sin repetir el cuerpo de la API", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(400, { message: "detalle-inventado" }, "/hosts-permitidos"));
    const r = await agregarHostAction(YO, {}, form([["host", "https://x.com"]]));
    expect(r.error).toContain("sin https://");
    expect(JSON.stringify(r)).not.toContain("detalle-inventado");
  });
});

describe("quitarHostAction", () => {
  const quitar = (id: string) => quitarHostAction(YO, id, false);
  it("manda DELETE, relee y dice que quitó", async () => {
    mocks.apiFetch.mockResolvedValue(undefined);
    const r = await quitar(ID);
    expect(mocks.apiFetch).toHaveBeenCalledWith(`/hosts-permitidos/${ID}`, { method: "DELETE" });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/hosts");
    expect(r.hecho).toContain("Quitaste");
    expect(r.error).toBeUndefined();
  });
  describe("el último host (deuda 31)", () => {
    it("ligado en true, manda la confirmación a la API", async () => {
      mocks.apiFetch.mockResolvedValue(undefined);
      await quitarHostAction(YO, ID, true);
      expect(mocks.apiFetch).toHaveBeenCalledWith(`/hosts-permitidos/${ID}?confirmo_apertura=true`, { method: "DELETE" });
    });
    it("sin la persona adelante se rechaza, aunque el resto esté bien ligado", async () => {
      const corrida = quitarHostAction as unknown as (id: string, confirmo: boolean, previo: object, datos: FormData) => Promise<unknown>;
      expect(await corrida(ID, true, {}, new FormData())).toMatchObject({ recargar: true });
      expect(mocks.apiFetch).not.toHaveBeenCalled();
    });
    it("ligado sólo con la persona y el id, NO confirma: el estado previo que React pasa después (`{}`, truthy) no cuenta como sí", async () => {
      // Lo que pasaría con `quitarHostAction.bind(null, persona, h.id)`: `ConfirmarAccion` llama con (estadoPrevio, formData).
      mocks.apiFetch.mockResolvedValue(undefined);
      const comoLaLlamaReact = quitarHostAction as unknown as (persona: string, id: string, previo: object, datos: FormData) => Promise<unknown>;
      await comoLaLlamaReact(YO, ID, {}, new FormData());
      expect(mocks.apiFetch).toHaveBeenCalledWith(`/hosts-permitidos/${ID}`, { method: "DELETE" });
    });
    it("un 409 (era el último y la página estaba vieja) dice la consecuencia, no 'probá de nuevo', y relee", async () => {
      mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(409, { message: "detalle-inventado" }, "/x"));
      const r = await quitar(ID);
      expect(r.error).toContain("es el último host");
      expect(r.error).toContain("CUALQUIER destino público");
      expect(r.error).not.toContain("Probá de nuevo");
      expect(JSON.stringify(r)).not.toContain("detalle-inventado");
      // Releer es lo que hace que la ficha se redibuje con la advertencia del último.
      expect(mocks.revalidatePath).toHaveBeenCalledWith("/hosts");
    });
  });
  it("un id que no es UUID no llega a la API", async () => {
    expect((await quitar("x/../y")).error).toBeDefined();
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("un 404 no es un error: dice que ya no estaba y relee", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(404, null, "/hosts-permitidos/x"));
    const r = await quitar(ID);
    expect(r).toEqual({ hecho: "Ese host ya no estaba en la lista." });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/hosts");
  });
  it("un 403 (le bajaron el rol con la sesión viva) manda a /sin-acceso", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(403, null, "/hosts-permitidos/x"));
    await expect(quitar(ID)).rejects.toThrow("REDIRECT /sin-acceso");
  });
  it("un 429 y un 500 se dicen en el estado, sin el cuerpo de la API, y no relee", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(429, { message: "detalle-inventado" }, "/x"));
    const limite = await quitar(ID);
    expect(limite.error).toContain("Demasiados intentos");
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(500, { message: "detalle-inventado" }, "/x"));
    const caido = await quitar(ID);
    expect(caido.error).toContain("No pudimos quitar el host");
    expect(JSON.stringify([limite, caido])).not.toContain("detalle-inventado");
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
  it("una red caída también se dice, sin el mensaje del error", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new Error("connect ECONNREFUSED 10.0.0.1:3100"));
    const r = await quitar(ID);
    expect(r.error).toContain("No pudimos quitar el host");
    expect(JSON.stringify(r)).not.toContain("ECONNREFUSED");
  });
});
