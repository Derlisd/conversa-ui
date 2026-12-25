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

import { crearLlaveAction, revocarLlaveAction } from "./acciones";

/** Los secretos de estos tests son inventados; ninguno puede aparecer en un error. */
const PLAIN = "convk_inventado-0000";

describe("crearLlaveAction", () => {
  it("manda nombre, permisos y tipos, sólo los permitidos y sin repetir, y devuelve el secreto UNA vez", async () => {
    mocks.apiFetch.mockResolvedValue({ id: ID, plaintext: PLAIN });
    const r = await crearLlaveAction(YO, {}, form([["nombre", "  ERP  "], ["scopes", "MENSAJES_ENVIAR"], ["scopes", "ROOT"], ["scopes", "MENSAJES_ENVIAR"], ["tipos_canal", "WHATSAPP"], ["tipos_canal", "FAX"]]));
    expect(r).toEqual({ creada: { nombre: "ERP", plaintext: PLAIN } });
    const [ruta, init] = mocks.apiFetch.mock.calls[0];
    expect(ruta).toBe("/api-keys");
    expect(JSON.parse(init.body)).toEqual({ nombre: "ERP", scopes: ["MENSAJES_ENVIAR"], tipos_canal: ["WHATSAPP"] });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/llaves");
  });

  it("sin nombre o sin permisos no llama a la API", async () => {
    expect((await crearLlaveAction(YO, {}, form([["nombre", "   "], ["scopes", "MENSAJES_ENVIAR"]]))).error).toContain("nombre");
    expect((await crearLlaveAction(YO, {}, form([["nombre", "x"]]))).error).toContain("permiso");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });

  it("un 400 da un texto propio, sin el cuerpo de la API", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(400, { message: ["tipos_canal inventado-detalle"] }, "/api-keys"));
    const r = await crearLlaveAction(YO, {}, form([["nombre", "x"], ["scopes", "MENSAJES_ENVIAR"]]));
    expect(r.error).toContain("tipo de canal");
    expect(JSON.stringify(r)).not.toContain("inventado-detalle");
    expect(r.creada).toBeUndefined();
  });

  it("una respuesta sin secreto no se presenta como creada", async () => {
    mocks.apiFetch.mockResolvedValue({ id: ID });
    const r = await crearLlaveAction(YO, {}, form([["nombre", "x"], ["scopes", "WEBHOOKS_ADMIN"]]));
    expect(r.creada).toBeUndefined();
    expect(r.error).toBeDefined();
  });

  it("no escribe el secreto en ningún log", async () => {
    const espias = (["log", "info", "warn", "error", "debug"] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    mocks.apiFetch.mockResolvedValue({ id: ID, plaintext: PLAIN });
    await crearLlaveAction(YO, {}, form([["nombre", "x"], ["scopes", "WEBHOOKS_ADMIN"]]));
    expect(espias.flatMap((e) => e.mock.calls).flat().join(" ")).not.toContain(PLAIN);
    espias.forEach((e) => e.mockRestore());
  });

  it("sin sesión va a /entrar", async () => {
    mocks.leerSesion.mockResolvedValue(null);
    await expect(crearLlaveAction(YO, {}, form([["nombre", "x"]]))).rejects.toThrow("REDIRECT /entrar");
  });
});

describe("revocarLlaveAction", () => {
  const revocar = (id: string) => revocarLlaveAction(YO, id);
  it("manda DELETE a la llave, relee la lista y dice que revocó", async () => {
    mocks.apiFetch.mockResolvedValue(undefined);
    const r = await revocar(ID);
    expect(mocks.apiFetch).toHaveBeenCalledWith(`/api-keys/${ID}`, { method: "DELETE" });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/llaves");
    expect(r.hecho).toContain("Revocaste");
  });
  it("un id que no es UUID no llega a la API (no arma una ruta con lo que mandó el navegador)", async () => {
    expect((await revocar("../mi-empresa")).error).toBeDefined();
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("un 404 no es un error", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(404, null, "/api-keys/x"));
    expect(await revocar(ID)).toEqual({ hecho: "Esa llave ya no estaba en la lista." });
  });
  it("un 403 manda a /sin-acceso", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(403, null, "/api-keys/x"));
    await expect(revocar(ID)).rejects.toThrow("REDIRECT /sin-acceso");
  });
  it("un 429 y un 500 se dicen en el estado, sin el cuerpo de la API", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(429, { message: "detalle-inventado" }, "/x"));
    const limite = await revocar(ID);
    expect(limite.error).toContain("Demasiados intentos");
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(500, { message: "detalle-inventado" }, "/x"));
    const caido = await revocar(ID);
    expect(caido.error).toContain("No pudimos revocar la llave");
    expect(JSON.stringify([limite, caido])).not.toContain("detalle-inventado");
  });
});
