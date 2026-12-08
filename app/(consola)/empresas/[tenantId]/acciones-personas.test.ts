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
import { bloquearPersona, cambiarRol, desbloquearPersona, quitarPersona, restablecerContrasena } from "./acciones-personas";

const T = "11111111-1111-4111-8111-111111111111";
const U = "22222222-2222-4222-8222-222222222222";
const form = (campos: Record<string, string> = {}) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.set(k, v);
  return f;
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.leerSesion.mockResolvedValue({});
  mocks.apiFetch.mockResolvedValue(undefined);
});

describe("cambiarRol", () => {
  it("rechaza un rol que no existe sin llamar a la API", async () => {
    await expect(cambiarRol(T, U, {}, form({ rol: "DIOS" }))).resolves.toMatchObject({ error: "Elegí un rol." });
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("hace PATCH con el rol y refresca la ficha", async () => {
    await expect(cambiarRol(T, U, {}, form({ rol: "AGENTE" }))).resolves.toEqual({ ok: true });
    expect(mocks.apiFetch).toHaveBeenCalledWith(`/operador/empresas/${T}/personas/${U}`, { method: "PATCH", body: JSON.stringify({ rol: "AGENTE" }) });
    expect(mocks.revalidatePath).toHaveBeenCalledWith(`/empresas/${T}`);
  });
  it("el 409 del último administrador se muestra con el mensaje de la API", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(409, { message: "La empresa tiene que tener al menos un administrador" }, "/x"));
    await expect(cambiarRol(T, U, {}, form({ rol: "AGENTE" }))).resolves.toEqual({ error: "La empresa tiene que tener al menos un administrador" });
  });
  it("ids que no son UUID no llegan a la API", async () => {
    await expect(cambiarRol(T, "../../x", {}, form({ rol: "ADMIN" }))).resolves.toMatchObject({ error: expect.stringContaining("ya no está") });
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
});

describe("la bandeja que no se sincronizó", () => {
  it("el cambio queda hecho pero se avisa (ok + aviso), sin cerrar en silencio", async () => {
    mocks.apiFetch.mockResolvedValue({ usuario_id: U, bandeja: "error" });
    const r = await quitarPersona(T, U, {}, form());
    expect(r.ok).toBe(true);
    expect(r.aviso).toContain("bandeja");
    mocks.apiFetch.mockResolvedValue({ usuario_id: U, bandeja: "sincronizada" });
    await expect(quitarPersona(T, U, {}, form())).resolves.toEqual({ ok: true });
  });
});

describe("quitarPersona", () => {
  it("hace DELETE de la membresía", async () => {
    await expect(quitarPersona(T, U, {}, form())).resolves.toEqual({ ok: true });
    expect(mocks.apiFetch).toHaveBeenCalledWith(`/operador/empresas/${T}/personas/${U}`, { method: "DELETE" });
  });
  it("un 404 dice que la persona ya no está", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(404, { message: "Not Found" }, "/x"));
    await expect(quitarPersona(T, U, {}, form())).resolves.toMatchObject({ error: expect.stringContaining("ya no está") });
  });
});

describe("restablecerContrasena", () => {
  it("devuelve la contraseña generada SÓLO en el estado, y no la manda a revalidate ni a ningún otro lado", async () => {
    mocks.apiFetch.mockResolvedValue({ password_generada: "Secreta-123" });
    const r = await restablecerContrasena(T, U, {}, form());
    expect(r).toEqual({ ok: true, secreto: "Secreta-123" });
    expect(JSON.stringify(mocks.revalidatePath.mock.calls)).not.toContain("Secreta");
    expect(mocks.apiFetch).toHaveBeenCalledWith(`/operador/empresas/${T}/personas/${U}/contrasena`, { method: "POST" });
  });
  it("si la API no devuelve contraseña, es un error (no un ok vacío)", async () => {
    mocks.apiFetch.mockResolvedValue({});
    await expect(restablecerContrasena(T, U, {}, form())).resolves.toMatchObject({ error: expect.stringContaining("no devolvió") });
  });
  it("un 403 (persona en otra empresa) muestra el mensaje de la API", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(403, { message: "Esta persona también trabaja en otra empresa" }, "/x"));
    await expect(restablecerContrasena(T, U, {}, form())).resolves.toEqual({ error: "Esta persona también trabaja en otra empresa" });
  });
});

describe("bloquear y desbloquear", () => {
  it("usan las rutas globales de la persona", async () => {
    await bloquearPersona(T, U, {}, form());
    await desbloquearPersona(T, U, {}, form());
    expect(mocks.apiFetch).toHaveBeenNthCalledWith(1, `/operador/personas/${U}/bloquear`, { method: "POST" });
    expect(mocks.apiFetch).toHaveBeenNthCalledWith(2, `/operador/personas/${U}/desbloquear`, { method: "POST" });
  });
});
