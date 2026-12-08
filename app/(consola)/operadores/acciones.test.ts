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
import { agregarOperador, quitarOperador } from "./acciones";

const U = "22222222-2222-4222-8222-222222222222";
const form = (email: string) => {
  const f = new FormData();
  f.set("email", email);
  return f;
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.leerSesion.mockResolvedValue({});
});

describe("agregarOperador", () => {
  it("sin sesión va a /entrar", async () => {
    mocks.leerSesion.mockResolvedValue(null);
    await expect(agregarOperador({}, form("a@x.com"))).rejects.toThrow("REDIRECT /entrar");
  });
  it("valida el email antes de llamar a la API", async () => {
    await expect(agregarOperador({}, form(""))).resolves.toMatchObject({ error: expect.stringContaining("email") });
    await expect(agregarOperador({}, form("sin-arroba"))).resolves.toMatchObject({ error: expect.stringContaining("válido") });
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("una persona nueva vuelve con su contraseña, una sola vez y sólo en el estado", async () => {
    mocks.apiFetch.mockResolvedValue({ password_generada: "Clave-Nueva-1" });
    const r = await agregarOperador({}, form(" ana@x.com "));
    expect(r).toEqual({ ok: true, email: "ana@x.com", creada: true, secreto: "Clave-Nueva-1" });
    expect(mocks.apiFetch).toHaveBeenCalledWith("/operador/operadores", { method: "POST", body: JSON.stringify({ email: "ana@x.com" }) });
    expect(JSON.stringify(mocks.revalidatePath.mock.calls)).not.toContain("Clave");
  });
  it("una persona que ya existía se promueve sin contraseña", async () => {
    mocks.apiFetch.mockResolvedValue({ usuario_id: U });
    await expect(agregarOperador({}, form("ana@x.com"))).resolves.toEqual({ ok: true, email: "ana@x.com", creada: false });
  });
  it("un 409 muestra el mensaje de la API y conserva lo escrito", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(409, { message: "Esa persona ya es operadora" }, "/x"));
    await expect(agregarOperador({}, form("ana@x.com"))).resolves.toEqual({ email: "ana@x.com", error: "Esa persona ya es operadora" });
  });
});

describe("quitarOperador", () => {
  it("hace DELETE y devuelve ok", async () => {
    mocks.apiFetch.mockResolvedValue(undefined);
    await expect(quitarOperador(U, {}, new FormData())).resolves.toEqual({ ok: true });
    expect(mocks.apiFetch).toHaveBeenCalledWith(`/operador/operadores/${U}`, { method: "DELETE" });
  });
  it("no se puede quitar a sí mismo ni dejar cero: se muestra el mensaje de la API", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(409, { message: "Tiene que quedar al menos un operador" }, "/x"));
    await expect(quitarOperador(U, {}, new FormData())).resolves.toEqual({ error: "Tiene que quedar al menos un operador" });
  });
  it("un id que no es UUID no llega a la API", async () => {
    await expect(quitarOperador("../x", {}, new FormData())).resolves.toMatchObject({ error: expect.stringContaining("ya no existe") });
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
});
