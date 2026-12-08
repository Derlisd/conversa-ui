import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ apiFetch: vi.fn(), leerSesion: vi.fn(), revalidatePath: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/api", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/api")>()), apiFetch: mocks.apiFetch }));
vi.mock("@/lib/sesion", () => ({ leerSesion: mocks.leerSesion }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({
  redirect: (destino: string) => {
    throw new Error(`REDIRECT ${destino}`);
  },
}));

import { ErrorApi } from "@/lib/api";
import { cambiarRolAction, invitarPersonaAction, quitarPersonaAction, restablecerContrasenaAction } from "./acciones";

const form = (campos: [string, string][]) => {
  const f = new FormData();
  for (const [k, v] of campos) f.append(k, v);
  return f;
};
const ID = "33333333-3333-4333-8333-333333333333";
const PLAIN = "Clave-inventada-0000";
beforeEach(() => {
  vi.clearAllMocks();
  mocks.leerSesion.mockResolvedValue({ exp: 1 });
});

describe("invitarPersonaAction", () => {
  it("manda email y rol a /mi-empresa/personas y devuelve la contraseña UNA vez", async () => {
    mocks.apiFetch.mockResolvedValue({ usuario_id: ID, email: "a@b.co", rol: "AGENTE", password_generada: PLAIN });
    const r = await invitarPersonaAction({}, form([["email", "  a@b.co "], ["rol", "AGENTE"]]));
    expect(r).toEqual({ invitada: { email: "a@b.co", rol: "AGENTE", password: PLAIN } });
    const [ruta, init] = mocks.apiFetch.mock.calls[0];
    expect(ruta).toBe("/mi-empresa/personas");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ email: "a@b.co", rol: "AGENTE" });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/equipo");
  });
  it("una persona que ya tenía cuenta vuelve sin contraseña", async () => {
    mocks.apiFetch.mockResolvedValue({ usuario_id: ID, email: "a@b.co", rol: "ADMIN" });
    const r = await invitarPersonaAction({}, form([["email", "a@b.co"], ["rol", "ADMIN"]]));
    expect(r.invitada?.password).toBeUndefined();
  });
  it("email o rol inválidos no llaman a la API", async () => {
    expect((await invitarPersonaAction({}, form([["email", "nada"], ["rol", "ADMIN"]]))).error).toContain("email");
    expect((await invitarPersonaAction({}, form([["email", "a@b.co"], ["rol", "ROOT"]]))).error).toContain("rol");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("un 409 de la API se dice con su texto; un 500 con uno propio, sin el cuerpo", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(409, { message: "Esa persona ya está en tu empresa." }, "/mi-empresa/personas"));
    expect((await invitarPersonaAction({}, form([["email", "a@b.co"], ["rol", "ADMIN"]]))).error).toBe("Esa persona ya está en tu empresa.");
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(500, { message: "inventado-detalle" }, "/mi-empresa/personas"));
    const r = await invitarPersonaAction({}, form([["email", "a@b.co"], ["rol", "ADMIN"]]));
    expect(JSON.stringify(r)).not.toContain("inventado-detalle");
    expect(r.error).toContain("No pudimos");
  });
  it("un 403 del guard (perdió el rol) va a /sin-acceso", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(403, { message: "Forbidden resource" }, "/mi-empresa/personas"));
    await expect(invitarPersonaAction({}, form([["email", "a@b.co"], ["rol", "ADMIN"]]))).rejects.toThrow("REDIRECT /sin-acceso");
  });
});

describe("cambiarRolAction", () => {
  it("PATCH con el rol", async () => {
    mocks.apiFetch.mockResolvedValue({});
    const r = await cambiarRolAction(ID, {}, form([["rol", "AGENTE"]]));
    expect(r.hecho).toBeDefined();
    expect(mocks.apiFetch.mock.calls[0][0]).toBe(`/mi-empresa/personas/${ID}`);
    expect(JSON.parse(mocks.apiFetch.mock.calls[0][1].body)).toEqual({ rol: "AGENTE" });
  });
  it("«último ADMIN» (409) y «vos mismo» (403 con texto) se muestran, no redirigen", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(409, { message: "La empresa tiene que tener al menos un administrador" }, "x"));
    expect((await cambiarRolAction(ID, {}, form([["rol", "AGENTE"]]))).error).toBe("La empresa tiene que tener al menos un administrador");
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(403, { message: "No podés cambiar tu propio rol" }, "x"));
    expect((await cambiarRolAction(ID, {}, form([["rol", "AGENTE"]]))).error).toBe("No podés cambiar tu propio rol");
  });
  it("id o rol inválidos no llaman a la API", async () => {
    expect((await cambiarRolAction("no-uuid", {}, form([["rol", "ADMIN"]]))).error).toBeDefined();
    expect((await cambiarRolAction(ID, {}, form([["rol", "X"]]))).error).toBeDefined();
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
});

describe("quitarPersonaAction", () => {
  it("DELETE y relee la lista; un 404 no es un error", async () => {
    mocks.apiFetch.mockResolvedValueOnce(undefined);
    expect((await quitarPersonaAction(ID)).hecho).toContain("Quitaste");
    expect(mocks.apiFetch).toHaveBeenCalledWith(`/mi-empresa/personas/${ID}`, { method: "DELETE" });
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(404, null, "x"));
    expect((await quitarPersonaAction(ID)).hecho).toContain("ya no estaba");
  });
  it("una persona de otra empresa (403 con texto) se dice", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(403, { message: "Esa persona no es de tu empresa" }, "x"));
    expect((await quitarPersonaAction(ID)).error).toBe("Esa persona no es de tu empresa");
  });
  it("sin sesión va a /entrar", async () => {
    mocks.leerSesion.mockResolvedValue(null);
    await expect(quitarPersonaAction(ID)).rejects.toThrow("REDIRECT /entrar");
  });
});

describe("restablecerContrasenaAction", () => {
  it("POST a /contrasena y devuelve la contraseña generada", async () => {
    mocks.apiFetch.mockResolvedValue({ password_generada: PLAIN });
    expect(await restablecerContrasenaAction(ID)).toMatchObject({ password: PLAIN });
    expect(mocks.apiFetch).toHaveBeenCalledWith(`/mi-empresa/personas/${ID}/contrasena`, { method: "POST" });
  });
  it("sin contraseña en la respuesta es un error, no un éxito vacío", async () => {
    mocks.apiFetch.mockResolvedValue({});
    expect((await restablecerContrasenaAction(ID)).error).toBeDefined();
  });
  it("la regla «también trabaja en otra empresa» (403) se dice con su texto", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(403, { message: "Esta persona también trabaja en otra empresa: pedíselo al soporte" }, "x"));
    expect((await restablecerContrasenaAction(ID)).error).toContain("otra empresa");
  });
});
