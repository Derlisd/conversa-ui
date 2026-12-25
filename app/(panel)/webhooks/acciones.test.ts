import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ apiFetch: vi.fn(), leerSesion: vi.fn(), revalidatePath: vi.fn() }));

vi.mock("@/lib/api", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/api")>()), apiFetch: mocks.apiFetch }));
vi.mock("@/lib/sesion", () => ({ leerSesion: mocks.leerSesion }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({
  redirect: (destino: string) => {
    throw new Error(`REDIRECT ${destino}`);
  },
  // El real relanza los errores de control de flujo de Next (un redirect) y deja pasar el resto.
  unstable_rethrow: (error: unknown) => {
    if (error instanceof Error && error.message.startsWith("REDIRECT")) throw error;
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

import { crearWebhookAction, quitarWebhookAction } from "./acciones";

const SECRETO = "whsec_inventado-0000";

describe("crearWebhookAction", () => {
  it("manda url y eventos permitidos y devuelve el secreto UNA vez", async () => {
    mocks.apiFetch.mockResolvedValue({ id: ID, url: "https://x.example/hook", secreto: SECRETO });
    const r = await crearWebhookAction(YO, {}, form([["url", " https://x.example/hook "], ["eventos", "MENSAJE_ESTADO"], ["eventos", "OTRO"]]));
    expect(r).toEqual({ creado: { url: "https://x.example/hook", secreto: SECRETO } });
    const [ruta, init] = mocks.apiFetch.mock.calls[0];
    expect(ruta).toBe("/mi-empresa/webhooks-salientes");
    expect(JSON.parse(init.body)).toEqual({ url: "https://x.example/hook", eventos: ["MENSAJE_ESTADO"] });
  });
  it("sin url o sin eventos no llama a la API", async () => {
    expect((await crearWebhookAction(YO, {}, form([["eventos", "MENSAJE_ESTADO"]]))).error).toContain("URL");
    expect((await crearWebhookAction(YO, {}, form([["url", "https://x.example"]]))).error).toContain("evento");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("400 tiene texto propio, sin cuerpo de la API ni la URL escrita", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(400, { message: "detalle-inventado" }, "/x"));
    const mala = await crearWebhookAction(YO, {}, form([["url", "http://secreto-en-url.example"], ["eventos", "MENSAJE_ESTADO"]]));
    expect(mala.error).toContain("https://");
    expect(JSON.stringify(mala)).not.toMatch(/detalle-inventado|secreto-en-url/);
  });
  describe("409: el texto lo decide el duplicado releído, no sólo el status", () => {
    const URL_DUP = "https://secreto-en-url.example/hook";
    const crear = () => crearWebhookAction(YO, {}, form([["url", URL_DUP], ["eventos", "MENSAJE_ESTADO"]]));
    const lista = (baja_en: string | null) => [{ id: ID, url: URL_DUP, eventos: ["MENSAJE_ESTADO"], activo: baja_en === null, creado_en: "2026-01-01T00:00:00Z", entregas: { pendientes: 0, rendidas: 0, canceladas: 0 }, baja_en }];
    it("un duplicado activo: 'quitalo antes' (el de siempre), porque la pantalla sí deja quitarlo", async () => {
      mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(409, { message: "detalle-inventado (id 1)" }, "/x")).mockResolvedValueOnce(lista(null));
      const r = await crear();
      expect(r.error).toContain("Quitalo antes");
      expect(mocks.apiFetch).toHaveBeenLastCalledWith("/mi-empresa/webhooks-salientes");
    });
    it("un duplicado dado de baja por nosotros: NO manda a quitarlo (la pantalla no deja) y dice la salida real", async () => {
      mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(409, { message: "detalle-inventado (id 1)" }, "/x")).mockResolvedValueOnce(lista("2026-02-01T00:00:00Z"));
      const r = await crear();
      expect(r.error).toContain("dimos de baja");
      expect(r.error).toContain("no se puede quitar desde acá");
      expect(r.error).toContain("registrá otra URL");
      expect(r.error).not.toContain("Quitalo antes");
      expect(JSON.stringify(r)).not.toMatch(/detalle-inventado|secreto-en-url/);
    });
    it("si la relectura falla, cae al texto de siempre (es lo que se sabe)", async () => {
      mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(409, null, "/x")).mockRejectedValueOnce(new ErrorApi(500, null, "/y"));
      expect((await crear()).error).toContain("Quitalo antes");
    });
    it("si la relectura da 403, va a /sin-acceso (no se traga el redirect)", async () => {
      mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(409, null, "/x")).mockRejectedValueOnce(new ErrorApi(403, null, "/y"));
      await expect(crear()).rejects.toThrow("REDIRECT /sin-acceso");
    });
  });
  it("no escribe el secreto en ningún log", async () => {
    const espias = (["log", "info", "warn", "error", "debug"] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    mocks.apiFetch.mockResolvedValue({ id: ID, url: "https://x.example", secreto: SECRETO });
    await crearWebhookAction(YO, {}, form([["url", "https://x.example"], ["eventos", "MENSAJE_ESTADO"]]));
    expect(espias.flatMap((e) => e.mock.calls).flat().join(" ")).not.toContain(SECRETO);
    espias.forEach((e) => e.mockRestore());
  });
});

describe("quitarWebhookAction", () => {
  const quitar = (id: string) => quitarWebhookAction(YO, id);
  it("manda DELETE al endpoint de la empresa y dice que quitó", async () => {
    mocks.apiFetch.mockResolvedValue(undefined);
    const r = await quitar(ID);
    expect(mocks.apiFetch).toHaveBeenCalledWith(`/mi-empresa/webhooks-salientes/${ID}`, { method: "DELETE" });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/webhooks");
    expect(r.hecho).toContain("Quitaste");
  });
  it("un id que no es UUID no llega; un 404 no es un error", async () => {
    expect((await quitar("../x")).error).toBeDefined();
    expect(mocks.apiFetch).not.toHaveBeenCalled();
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(404, null, "/x"));
    expect(await quitar(ID)).toEqual({ hecho: "Ese endpoint ya no estaba en la lista." });
  });
  it("un 403 va a /sin-acceso; un 429 y un 500 se dicen sin el cuerpo de la API", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(403, null, "/x"));
    await expect(quitar(ID)).rejects.toThrow("REDIRECT /sin-acceso");
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(429, { message: "detalle-inventado" }, "/x"));
    const limite = await quitar(ID);
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(500, { message: "detalle-inventado" }, "/x"));
    const caido = await quitar(ID);
    expect(limite.error).toContain("Demasiados intentos");
    expect(caido.error).toContain("No pudimos quitar el endpoint");
    expect(JSON.stringify([limite, caido])).not.toContain("detalle-inventado");
  });
  it("un 409 (lo dimos de baja con la página abierta) dice que no se puede, NO 'probá de nuevo', y relee la lista", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(409, { message: "detalle-inventado" }, "/x"));
    const r = await quitar(ID);
    expect(r.error).toContain("lo dimos de baja nosotros");
    expect(r.error).not.toContain("Probá de nuevo");
    expect(JSON.stringify(r)).not.toContain("detalle-inventado");
    // Releer es lo que hace desaparecer el botón: sin esto la ficha seguiría ofreciendo algo que no se puede hacer.
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/webhooks");
  });
});
