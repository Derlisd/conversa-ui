import { beforeEach, describe, expect, it, vi } from "vitest";

/** La Server Action de renovar del panel, con `apiFetch` simulado y VALORES INVENTADOS. */
const mocks = vi.hoisted(() => ({ apiFetch: vi.fn(), leerSesion: vi.fn() }));

vi.mock("@/lib/api", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/api")>()), apiFetch: mocks.apiFetch }));
vi.mock("@/lib/sesion", () => ({ leerSesion: mocks.leerSesion }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (destino: string) => {
    throw new Error(`REDIRECT ${destino}`);
  },
}));

import { ErrorApi } from "@/lib/api";
import { renovarCredencialesAction } from "./acciones";

const CANAL = "22222222-2222-4222-8222-222222222222";
const form = (campos: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.set(k, v);
  return f;
};
const meta = { proveedor: "META_CLOUD", cred_access_token: "token-inventado-AAAA", cred_app_secret: "secreto-inventado-BBBB" };
const twilio = { proveedor: "TWILIO_SMS", cred_account_sid: "AC-inventado", cred_auth_token: "auth-inventado", cred_from: "+15550001111" };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.leerSesion.mockResolvedValue({ exp: 1 });
});

describe("renovarCredencialesAction", () => {
  it("manda PATCH al canal con TODAS las claves del proveedor", async () => {
    mocks.apiFetch.mockResolvedValue(undefined);
    await expect(renovarCredencialesAction(CANAL, {}, form(meta))).resolves.toEqual({ hecho: true });
    const [ruta, init] = mocks.apiFetch.mock.calls[0];
    expect(ruta).toBe(`/mi-empresa/canales/${CANAL}/credenciales`);
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(init.body)).toEqual({ credenciales: { access_token: "token-inventado-AAAA", app_secret: "secreto-inventado-BBBB" } });
  });

  it("Twilio manda sus tres claves, `from` incluido", async () => {
    mocks.apiFetch.mockResolvedValue(undefined);
    await renovarCredencialesAction(CANAL, {}, form(twilio));
    expect(JSON.parse(mocks.apiFetch.mock.calls[0][1].body)).toEqual({
      credenciales: { account_sid: "AC-inventado", auth_token: "auth-inventado", from: "+15550001111" },
    });
  });

  it("con una clave sin llenar NO llama a la API y dice cuál falta", async () => {
    const r = await renovarCredencialesAction(CANAL, {}, form({ proveedor: "META_CLOUD", cred_access_token: "token-inventado-AAAA", cred_app_secret: "   " }));
    expect(mocks.apiFetch).not.toHaveBeenCalled();
    expect(r.error).toContain("App secret");
  });

  it("el error de una clave faltante no repite ningún valor escrito", async () => {
    const r = await renovarCredencialesAction(CANAL, {}, form({ proveedor: "META_CLOUD", cred_access_token: "token-inventado-AAAA" }));
    expect(JSON.stringify(r).includes("token-inventado-AAAA")).toBe(false);
  });

  it("el formulario vacío no llama a la API", async () => {
    const r = await renovarCredencialesAction(CANAL, {}, form({ proveedor: "META_CLOUD" }));
    expect(mocks.apiFetch).not.toHaveBeenCalled();
    expect(r.error).toBeTruthy();
  });

  it.each(["SMTP", "EVOLUTION_CLOUD", "EVOLUTION_BAILEYS", "OTRO"])("un proveedor que no se renueva desde el panel (%s) no llama a la API", async (proveedor) => {
    const r = await renovarCredencialesAction(CANAL, {}, form({ proveedor, cred_smtp_host: "x", cred_base_url: "x" }));
    expect(mocks.apiFetch).not.toHaveBeenCalled();
    expect(r.error).toBeTruthy();
  });

  it("un id que no es UUID no llama a la API", async () => {
    await renovarCredencialesAction("../../operador", {}, form(meta));
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });

  it("sin sesión va a /entrar y no llama a la API", async () => {
    mocks.leerSesion.mockResolvedValue(null);
    await expect(renovarCredencialesAction(CANAL, {}, form(meta))).rejects.toThrow("REDIRECT /entrar");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });

  it.each([
    [409, "administra Conversa"],
    [404, "ya no existe"],
    [400, "no falte"],
    [500, "Probá de nuevo"],
  ])("un %i se explica con texto propio", async (status, fragmento) => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(status, { message: "cuerpo-ajeno-ZZZ" }, `/mi-empresa/canales/${CANAL}/credenciales`));
    const r = await renovarCredencialesAction(CANAL, {}, form(meta));
    expect(r.error).toContain(fragmento);
    expect(r.hecho).toBeUndefined();
    expect(JSON.stringify(r).includes("cuerpo-ajeno-ZZZ")).toBe(false);
  });
});
