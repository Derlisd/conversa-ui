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

/** Para quién se dibujó la pantalla: la persona de la sesión. */
const YO = "e:u";

const form = (campos: [string, string][]) => {
  const f = new FormData();
  for (const [k, v] of campos) f.append(k, v);
  return f;
};
const ID = "33333333-3333-4333-8333-333333333333";
const PLAIN = "Clave-inventada-0000";
beforeEach(() => {
  vi.clearAllMocks();
  mocks.leerSesion.mockResolvedValue({ tenantId: "e", usuarioId: "u" });
});

describe("invitarPersonaAction", () => {
  it("manda email y rol a /mi-empresa/personas y devuelve la contraseña UNA vez", async () => {
    mocks.apiFetch.mockResolvedValue({ usuario_id: ID, email: "a@b.co", rol: "AGENTE", password_generada: PLAIN });
    const r = await invitarPersonaAction(YO, {}, form([["email", "  a@b.co "], ["rol", "AGENTE"]]));
    expect(r).toEqual({ invitada: { email: "a@b.co", rol: "AGENTE", rolPedido: "AGENTE", password: PLAIN } });
    const [ruta, init] = mocks.apiFetch.mock.calls[0];
    expect(ruta).toBe("/mi-empresa/personas");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ email: "a@b.co", rol: "AGENTE" });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/equipo");
  });
  it("una persona que ya tenía cuenta vuelve sin contraseña", async () => {
    mocks.apiFetch.mockResolvedValue({ usuario_id: ID, email: "a@b.co", rol: "ADMIN", creada: false });
    const r = await invitarPersonaAction(YO, {}, form([["email", "a@b.co"], ["rol", "ADMIN"]]));
    expect(r.invitada?.password).toBeUndefined();
    expect(r.invitada?.rol).toBe("ADMIN");
  });
  it("email o rol inválidos no llaman a la API", async () => {
    expect((await invitarPersonaAction(YO, {}, form([["email", "nada"], ["rol", "ADMIN"]]))).error).toContain("email");
    expect((await invitarPersonaAction(YO, {}, form([["email", "a@b.co"], ["rol", "ROOT"]]))).error).toContain("rol");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("un 409 de la API se dice con su texto; un 500 con uno propio, sin el cuerpo", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(409, { message: "Esta persona está bloqueada: pedíselo al soporte" }, "/mi-empresa/personas"));
    expect((await invitarPersonaAction(YO, {}, form([["email", "a@b.co"], ["rol", "ADMIN"]]))).error).toBe("Esta persona está bloqueada: pedíselo al soporte");
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(500, { message: "inventado-detalle" }, "/mi-empresa/personas"));
    const r = await invitarPersonaAction(YO, {}, form([["email", "a@b.co"], ["rol", "ADMIN"]]));
    expect(JSON.stringify(r)).not.toContain("inventado-detalle");
    expect(r.error).toContain("No pudimos");
  });
  it("un 403 del guard (perdió el rol) va a /sin-acceso", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(403, { message: "Rol insuficiente para este endpoint." }, "/mi-empresa/personas"));
    await expect(invitarPersonaAction(YO, {}, form([["email", "a@b.co"], ["rol", "ADMIN"]]))).rejects.toThrow("REDIRECT /sin-acceso");
  });
});

describe("cambiarRolAction", () => {
  it("PATCH con el rol", async () => {
    mocks.apiFetch.mockResolvedValue({});
    const r = await cambiarRolAction(YO, ID, {}, form([["rol", "AGENTE"]]));
    expect(r.hecho).toBeDefined();
    expect(mocks.apiFetch.mock.calls[0][0]).toBe(`/mi-empresa/personas/${ID}`);
    expect(JSON.parse(mocks.apiFetch.mock.calls[0][1].body)).toEqual({ rol: "AGENTE" });
  });
  it("«último ADMIN» (409) y «vos mismo» (403 con texto) se muestran, no redirigen", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(409, { message: "La empresa tiene que tener al menos un administrador" }, "x"));
    expect((await cambiarRolAction(YO, ID, {}, form([["rol", "AGENTE"]]))).error).toBe("La empresa tiene que tener al menos un administrador");
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(403, { message: "No podés cambiar tu propio rol" }, "x"));
    expect((await cambiarRolAction(YO, ID, {}, form([["rol", "AGENTE"]]))).error).toBe("No podés cambiar tu propio rol");
  });
  it("si Chatwoot no se enteró (bandeja: 'error') se avisa sin deshacer", async () => {
    mocks.apiFetch.mockResolvedValue({ bandeja: "error" });
    const r = await cambiarRolAction(YO, ID, {}, form([["rol", "AGENTE"]]));
    expect(r.error).toBeUndefined();
    expect(r.hecho).toContain("Chatwoot");
    mocks.apiFetch.mockResolvedValue({ bandeja: "sincronizada" });
    expect((await cambiarRolAction(YO, ID, {}, form([["rol", "AGENTE"]]))).hecho).not.toContain("Chatwoot");
  });
  it("una persona de otra empresa (404) se dice con el texto de la API y relee la lista", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(404, { message: "Esa persona no pertenece a esta empresa" }, "x"));
    expect((await cambiarRolAction(YO, ID, {}, form([["rol", "AGENTE"]]))).error).toBe("Esa persona no pertenece a esta empresa");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/equipo");
  });
  it("id o rol inválidos no llaman a la API", async () => {
    expect((await cambiarRolAction(YO, "no-uuid", {}, form([["rol", "ADMIN"]]))).error).toBeDefined();
    expect((await cambiarRolAction(YO, ID, {}, form([["rol", "X"]]))).error).toBeDefined();
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
});

describe("quitarPersonaAction", () => {
  it("DELETE y relee la lista; avisa si la bandeja falló", async () => {
    mocks.apiFetch.mockResolvedValueOnce({ bandeja: "sin_bandeja" });
    expect((await quitarPersonaAction(YO, ID)).hecho).toContain("Quitaste");
    expect(mocks.apiFetch).toHaveBeenCalledWith(`/mi-empresa/personas/${ID}`, { method: "DELETE" });
    mocks.apiFetch.mockResolvedValueOnce({ bandeja: "error" });
    expect((await quitarPersonaAction(YO, ID)).hecho).toContain("Chatwoot");
  });
  it("el último ADMIN (409) y quitarse a uno mismo (403) se dicen con el texto de la API", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(409, { message: "La empresa tiene que tener al menos un administrador" }, "x"));
    expect((await quitarPersonaAction(YO, ID)).error).toContain("al menos un administrador");
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(403, { message: "No podés quitarte de la empresa: pedíselo a otro administrador" }, "x"));
    expect((await quitarPersonaAction(YO, ID)).error).toContain("No podés quitarte");
  });
  it("una persona de otra empresa (403 con texto) se dice", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(403, { message: "Esa persona no es de tu empresa" }, "x"));
    expect((await quitarPersonaAction(YO, ID)).error).toBe("Esa persona no es de tu empresa");
  });
  it("sin sesión va a /entrar", async () => {
    mocks.leerSesion.mockResolvedValue(null);
    await expect(quitarPersonaAction(YO, ID)).rejects.toThrow("REDIRECT /entrar");
  });
});

describe("restablecerContrasenaAction", () => {
  it("POST a /contrasena y devuelve la contraseña generada", async () => {
    mocks.apiFetch.mockResolvedValue({ password_generada: PLAIN });
    expect(await restablecerContrasenaAction(YO, ID)).toMatchObject({ password: PLAIN });
    expect(mocks.apiFetch).toHaveBeenCalledWith(`/mi-empresa/personas/${ID}/contrasena`, { method: "POST" });
  });
  it("sin contraseña en la respuesta es un error, no un éxito vacío", async () => {
    mocks.apiFetch.mockResolvedValue({});
    expect((await restablecerContrasenaAction(YO, ID)).error).toBeDefined();
  });
  it("una persona del soporte (403 con texto) se dice, no redirige", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(403, { message: "Esta persona es del soporte: su contraseña la cambia el soporte" }, "x"));
    expect((await restablecerContrasenaAction(YO, ID)).error).toContain("del soporte");
  });
  it("la regla «también trabaja en otra empresa» (403) se dice con su texto", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(403, { message: "Esta persona también trabaja en otra empresa: pedíselo al soporte" }, "x"));
    expect((await restablecerContrasenaAction(YO, ID)).error).toContain("otra empresa");
  });
});
