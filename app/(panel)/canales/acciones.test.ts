import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * La Server Action de renovar del panel, con `apiFetch` simulado y VALORES INVENTADOS. La acción relee el canal
 * (`GET /mi-empresa/canales`) para saber qué claves pide y si es renovable: nada de eso viene del formulario.
 */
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

/** Para quién se dibujó la pantalla: la persona de la sesión. */
const YO = "e:u";

const CANAL = "22222222-2222-4222-8222-222222222222";
const form = (campos: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.set(k, v);
  return f;
};
const meta = { cred_access_token: "token-inventado-AAAA", cred_app_secret: "secreto-inventado-BBBB" };
const twilio = { cred_account_sid: "AC-inventado", cred_auth_token: "auth-inventado", cred_from: "+15550001111" };

const canal = (extra: Record<string, unknown> = {}) => ({
  id: CANAL,
  proveedor: "META_CLOUD",
  credencial_modo: "TENANT",
  renovable: true,
  credenciales_requeridas: ["access_token", "app_secret"],
  credenciales_conservables: ["app_secret"],
  ...extra,
});
/** GET de la lista devuelve `canales`; el PATCH devuelve lo que diga `patch`. */
function api(canales: unknown[], patch: () => unknown = () => undefined) {
  mocks.apiFetch.mockImplementation(async (ruta: string, init?: { method?: string }) => {
    if (init?.method === "PATCH") return patch();
    if (ruta === "/mi-empresa/canales") return canales;
    throw new Error(`ruta inesperada ${ruta}`);
  });
}
const patches = () => mocks.apiFetch.mock.calls.filter(([, init]) => init?.method === "PATCH");

beforeEach(() => {
  vi.clearAllMocks();
  mocks.leerSesion.mockResolvedValue({ tenantId: "e", usuarioId: "u" });
});

describe("renovarCredencialesAction", () => {
  it("manda PATCH al canal con TODAS las claves que la API dice que pide", async () => {
    api([canal()]);
    await expect(renovarCredencialesAction(YO, CANAL, {}, form(meta))).resolves.toEqual({ hecho: true, avisos: [] });
    const [ruta, init] = patches()[0];
    expect(ruta).toBe(`/mi-empresa/canales/${CANAL}/credenciales`);
    expect(JSON.parse(init.body)).toEqual({ credenciales: { access_token: "token-inventado-AAAA", app_secret: "secreto-inventado-BBBB" } });
  });

  it("Twilio manda sus tres claves, `from` incluido", async () => {
    api([canal({ proveedor: "TWILIO_SMS", credenciales_requeridas: ["account_sid", "auth_token", "from"] })]);
    await renovarCredencialesAction(YO, CANAL, {}, form(twilio));
    expect(JSON.parse(patches()[0][1].body)).toEqual({ credenciales: { account_sid: "AC-inventado", auth_token: "auth-inventado", from: "+15550001111" } });
  });

  it("una clave nueva que la API agrega se pide y se manda, sin tocar la consola", async () => {
    api([canal({ credenciales_requeridas: ["access_token", "app_secret", "clave_nueva"] })]);
    const sin = await renovarCredencialesAction(YO, CANAL, {}, form(meta));
    expect(sin.error).toContain("clave_nueva");
    expect(patches()).toHaveLength(0);
    await renovarCredencialesAction(YO, CANAL, {}, form({ ...meta, cred_clave_nueva: "valor-inventado" }));
    expect(JSON.parse(patches()[0][1].body).credenciales.clave_nueva).toBe("valor-inventado");
  });

  it("el `proveedor` del formulario no manda: las claves salen del canal", async () => {
    api([canal()]);
    await renovarCredencialesAction(YO, CANAL, {}, form({ ...meta, proveedor: "SMTP", cred_smtp_host: "evil.example" }));
    expect(Object.keys(JSON.parse(patches()[0][1].body).credenciales)).toEqual(["access_token", "app_secret"]);
  });

  it("con una clave sin llenar NO llama al PATCH y dice cuál falta, por su etiqueta", async () => {
    api([canal()]);
    const r = await renovarCredencialesAction(YO, CANAL, {}, form({ cred_access_token: "  ", cred_app_secret: "secreto-inventado-BBBB" }));
    expect(patches()).toHaveLength(0);
    expect(r.error).toContain("Access token");
  });

  it("sin App secret manda solo el token: la API conserva el guardado", async () => {
    api([canal()]);
    expect((await renovarCredencialesAction(YO, CANAL, {}, form({ cred_access_token: "token-inventado-AAAA", cred_app_secret: " " }))).hecho).toBe(true);
    expect(JSON.parse(patches()[0][1].body)).toEqual({ credenciales: { access_token: "token-inventado-AAAA" } });
  });

  it("una clave sin etiqueta se nombra por la clave, no se esconde", async () => {
    api([canal({ credenciales_requeridas: ["access_token", "clave_nueva"] })]);
    const r = await renovarCredencialesAction(YO, CANAL, {}, form({ cred_access_token: "x" }));
    expect(r.error).toContain("clave_nueva");
  });

  it("el error de una clave faltante no repite ningún valor escrito", async () => {
    api([canal()]);
    const r = await renovarCredencialesAction(YO, CANAL, {}, form({ cred_app_secret: "secreto-inventado-BBBB" }));
    expect(r.error).toBeTruthy();
    expect(JSON.stringify(r).includes("secreto-inventado-BBBB")).toBe(false);
  });

  it("el formulario vacío no llama al PATCH", async () => {
    api([canal()]);
    const r = await renovarCredencialesAction(YO, CANAL, {}, form({}));
    expect(patches()).toHaveLength(0);
    expect(r.error).toBeTruthy();
  });

  it("un proveedor que no se renueva desde el panel no llama al PATCH y dice a quién escribir", async () => {
    api([canal({ proveedor: "SMTP", renovable: false, credenciales_requeridas: ["smtp_host"] })]);
    const r = await renovarCredencialesAction(YO, CANAL, {}, form({ cred_smtp_host: "x" }));
    expect(patches()).toHaveLength(0);
    expect(r.error).toContain("equipo de Novasis Conecta");
  });

  it("un canal en modo PLATAFORMA no llama al PATCH y dice que lo administra Novasis Conecta", async () => {
    api([canal({ renovable: false, credencial_modo: "PLATAFORMA" })]);
    const r = await renovarCredencialesAction(YO, CANAL, {}, form(meta));
    expect(patches()).toHaveLength(0);
    expect(r.error).toContain("administra Novasis Conecta");
  });

  it("un canal que no está en la lista de la empresa no llama al PATCH", async () => {
    api([canal({ id: "33333333-3333-4333-8333-333333333333" })]);
    const r = await renovarCredencialesAction(YO, CANAL, {}, form(meta));
    expect(patches()).toHaveLength(0);
    expect(r.error).toContain("ya no existe");
  });

  it("un id que no es UUID no llama a la API", async () => {
    await renovarCredencialesAction(YO, "../../operador", {}, form(meta));
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });

  it("sin sesión va a /entrar y no llama a la API", async () => {
    mocks.leerSesion.mockResolvedValue(null);
    await expect(renovarCredencialesAction(YO, CANAL, {}, form(meta))).rejects.toThrow("REDIRECT /entrar");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });

  it.each([
    [409, "cambió"],
    [404, "ya no existe"],
    [400, "no falte"],
    [500, "Probá de nuevo"],
  ])("un %i del PATCH se explica con texto propio", async (status, fragmento) => {
    api([canal()], () => {
      throw new ErrorApi(status, { message: "cuerpo-ajeno-ZZZ" }, `/mi-empresa/canales/${CANAL}/credenciales`);
    });
    const r = await renovarCredencialesAction(YO, CANAL, {}, form(meta));
    expect(r.error).toContain(fragmento);
    expect(r.hecho).toBeUndefined();
    expect(JSON.stringify(r).includes("cuerpo-ajeno-ZZZ")).toBe(false);
  });
});
