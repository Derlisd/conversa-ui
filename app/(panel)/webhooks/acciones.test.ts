import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ apiFetch: vi.fn(), leerSesion: vi.fn(), revalidatePath: vi.fn() }));

vi.mock("@/lib/api", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/api")>()), apiFetch: mocks.apiFetch }));
vi.mock("@/lib/sesion", () => ({ leerSesion: mocks.leerSesion }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({
  redirect: (destino: string) => {
    throw new Error(`REDIRECT ${destino}`);
  },
}));

import { ErrorApi } from "@/lib/api";
const form = (campos: [string, string][]) => {
  const f = new FormData();
  for (const [k, v] of campos) f.append(k, v);
  return f;
};
const ID = "33333333-3333-4333-8333-333333333333";
beforeEach(() => {
  vi.clearAllMocks();
  mocks.leerSesion.mockResolvedValue({ exp: 1 });
});

import { crearWebhookAction, quitarWebhookAction } from "./acciones";

const SECRETO = "whsec_inventado-0000";

describe("crearWebhookAction", () => {
  it("manda url y eventos permitidos y devuelve el secreto UNA vez", async () => {
    mocks.apiFetch.mockResolvedValue({ id: ID, url: "https://x.example/hook", secreto: SECRETO });
    const r = await crearWebhookAction({}, form([["url", " https://x.example/hook "], ["eventos", "MENSAJE_ESTADO"], ["eventos", "OTRO"]]));
    expect(r).toEqual({ creado: { url: "https://x.example/hook", secreto: SECRETO } });
    const [ruta, init] = mocks.apiFetch.mock.calls[0];
    expect(ruta).toBe("/mi-empresa/webhooks-salientes");
    expect(JSON.parse(init.body)).toEqual({ url: "https://x.example/hook", eventos: ["MENSAJE_ESTADO"] });
  });
  it("sin url o sin eventos no llama a la API", async () => {
    expect((await crearWebhookAction({}, form([["eventos", "MENSAJE_ESTADO"]]))).error).toContain("URL");
    expect((await crearWebhookAction({}, form([["url", "https://x.example"]]))).error).toContain("evento");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("409 y 400 tienen texto propio, sin cuerpo de la API ni la URL escrita", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(409, { message: "detalle-inventado (id 1)" }, "/x"));
    const dup = await crearWebhookAction({}, form([["url", "https://secreto-en-url.example"], ["eventos", "MENSAJE_ESTADO"]]));
    expect(dup.error).toContain("Ya registraste");
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(400, { message: "detalle-inventado" }, "/x"));
    const mala = await crearWebhookAction({}, form([["url", "http://x"], ["eventos", "MENSAJE_ESTADO"]]));
    expect(mala.error).toContain("https://");
    expect(JSON.stringify([dup, mala])).not.toMatch(/detalle-inventado|secreto-en-url/);
  });
  it("no escribe el secreto en ningún log", async () => {
    const espias = (["log", "info", "warn", "error", "debug"] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    mocks.apiFetch.mockResolvedValue({ id: ID, url: "https://x.example", secreto: SECRETO });
    await crearWebhookAction({}, form([["url", "https://x.example"], ["eventos", "MENSAJE_ESTADO"]]));
    expect(espias.flatMap((e) => e.mock.calls).flat().join(" ")).not.toContain(SECRETO);
    espias.forEach((e) => e.mockRestore());
  });
});

describe("quitarWebhookAction", () => {
  it("manda DELETE al endpoint de la empresa; un id que no es UUID no llega; un 404 no es un error", async () => {
    mocks.apiFetch.mockResolvedValue(undefined);
    await quitarWebhookAction(ID);
    expect(mocks.apiFetch).toHaveBeenCalledWith(`/mi-empresa/webhooks-salientes/${ID}`, { method: "DELETE" });
    mocks.apiFetch.mockClear();
    await quitarWebhookAction("../x");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(404, null, "/x"));
    await expect(quitarWebhookAction(ID)).resolves.toBeUndefined();
  });
});
