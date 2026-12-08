import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * El 404 de la colección de operador dentro de una Server Action (P2-G): con sesión viva significa "no es
 * operadora" y va al panel de su empresa. Alcanzable: una Server Action se puede invocar por POST sin pasar por
 * ninguna pantalla de la consola, así que un no-operador sí puede llegar acá.
 */
const mocks = vi.hoisted(() => ({ apiFetch: vi.fn(), leerSesion: vi.fn() }));

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  apiFetch: mocks.apiFetch,
}));
vi.mock("@/lib/sesion", () => ({ leerSesion: mocks.leerSesion }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (destino: string) => {
    throw new Error(`REDIRECT ${destino}`);
  },
}));

import { ErrorApi } from "@/lib/api";
import { altaPersona, crearEmpresa } from "./acciones";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.leerSesion.mockResolvedValue({});
});

const formulario = () => {
  const f = new FormData();
  f.set("nombre", "Una empresa");
  f.set("slug", "una-empresa");
  return f;
};

describe("crearEmpresa", () => {
  it("un 404 de POST /operador/empresas con sesión viva manda al panel, no a /sin-acceso", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(404, null, "/operador/empresas"));
    await expect(crearEmpresa({}, formulario())).rejects.toThrow("REDIRECT /mi-empresa");
  });

  it("un 409 NO redirige: vuelve al formulario con su mensaje", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(409, null, "/operador/empresas"));
    await expect(crearEmpresa({}, formulario())).resolves.toMatchObject({ error: "Ya existe una empresa con ese slug. Elegí otro." });
  });
});

describe("altaPersona", () => {
  const alta = () => {
    const f = new FormData();
    f.set("tenant_id", "11111111-1111-4111-8111-111111111111");
    f.set("email", "ana@ejemplo.com");
    f.set("rol", "AGENTE");
    return f;
  };
  it("una persona bloqueada que vuelve a entrar trae `reactivada` y su contraseña nueva", async () => {
    mocks.apiFetch.mockResolvedValue({ email: "ana@ejemplo.com", rol: "AGENTE", creada: false, reactivada: true, password_generada: "Inventada-1" });
    const r = await altaPersona({}, alta());
    expect(r.resultado).toMatchObject({ creada: false, reactivada: true, passwordGenerada: "Inventada-1" });
  });
  it("una persona que ya estaba no trae `reactivada`", async () => {
    mocks.apiFetch.mockResolvedValue({ email: "ana@ejemplo.com", rol: "ADMIN", creada: false });
    const r = await altaPersona({}, alta());
    expect(r.resultado).not.toHaveProperty("reactivada");
    expect(r.resultado?.rol).toBe("ADMIN");
  });
});
