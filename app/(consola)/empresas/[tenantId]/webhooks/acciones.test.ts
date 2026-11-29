import { beforeEach, describe, expect, it, vi } from "vitest";

/** La Server Action de la baja, con `apiFetch` simulado. Sin navegador ni API. */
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
import { darDeBajaAction } from "./acciones";
import { avisoDeBaja, motivoValido } from "./motivo";

const TENANT = "11111111-1111-4111-8111-111111111111";
const WEBHOOK = "22222222-2222-4222-8222-222222222222";
const formulario = (motivo: string | null) => {
  const f = new FormData();
  if (motivo !== null) f.append("motivo", motivo);
  return f;
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.leerSesion.mockResolvedValue({ exp: 1 });
});

describe("motivoValido", () => {
  it.each([
    ["", null],
    ["  ", null],
    ["ab", null],
    ["  ab  ", null],
    ["abc", "abc"],
    ["  el cliente cerró el endpoint  ", "el cliente cerró el endpoint"],
    ["a".repeat(200), "a".repeat(200)],
    ["a".repeat(201), null],
  ])("%j -> %j", (entrada, esperado) => {
    expect(motivoValido(entrada)).toBe(esperado);
  });
});

describe("avisoDeBaja", () => {
  it("dice cuántas se cancelaron, con singular y plural", () => {
    expect(avisoDeBaja("3")).toBe("Endpoint dado de baja. 3 entregas canceladas.");
    expect(avisoDeBaja("1")).toBe("Endpoint dado de baja. 1 entrega cancelada.");
    expect(avisoDeBaja("0")).toBe("Endpoint dado de baja. No había entregas para cancelar.");
  });
  it("cualquier otra cosa en la URL no dibuja nada", () => {
    for (const r of [undefined, "", "x", "-1", "1.5", "1234567", "<b>1</b>"]) expect(avisoDeBaja(r)).toBeNull();
  });
});

describe("darDeBajaAction", () => {
  it("sin motivo NO llama a la API y pide el motivo", async () => {
    for (const m of [null, "", "   ", "ab"]) {
      const r = await darDeBajaAction(TENANT, WEBHOOK, {}, formulario(m));
      expect(r.error).toMatch(/motivo/i);
    }
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });

  it("un motivo de más de 200 caracteres tampoco llega a la API", async () => {
    const r = await darDeBajaAction(TENANT, WEBHOOK, {}, formulario("a".repeat(201)));
    expect(r.error).toMatch(/200/);
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });

  it("ids que no son UUID no llegan a la API", async () => {
    expect((await darDeBajaAction("x", WEBHOOK, {}, formulario("un motivo"))).error).toBeTruthy();
    expect((await darDeBajaAction(TENANT, "../x", {}, formulario("un motivo"))).error).toBeTruthy();
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });

  it("sin sesión manda a entrar y no llama a la API", async () => {
    mocks.leerSesion.mockResolvedValue(null);
    await expect(darDeBajaAction(TENANT, WEBHOOK, {}, formulario("un motivo"))).rejects.toThrow("REDIRECT /entrar");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });

  it("manda el motivo SIN espacios de los bordes a la baja de ese webhook", async () => {
    mocks.apiFetch.mockResolvedValue({ entregas_canceladas: 4 });
    await expect(darDeBajaAction(TENANT, WEBHOOK, {}, formulario("  endpoint muerto  "))).rejects.toThrow();
    const [ruta, init] = mocks.apiFetch.mock.calls[0];
    expect(ruta).toBe(`/operador/empresas/${TENANT}/webhooks-salientes/${WEBHOOK}/baja`);
    expect(JSON.parse(init.body)).toEqual({ motivo: "endpoint muerto" });
  });

  it("el éxito vuelve a la pantalla con la cuenta que la API devolvió", async () => {
    mocks.apiFetch.mockResolvedValue({ entregas_canceladas: 4 });
    await expect(darDeBajaAction(TENANT, WEBHOOK, {}, formulario("endpoint muerto"))).rejects.toThrow(`REDIRECT /empresas/${TENANT}/webhooks?baja=4`);
  });

  it("si la API no devuelve un entero, no se inventa la cuenta", async () => {
    mocks.apiFetch.mockResolvedValue({ entregas_canceladas: "<script>" });
    await expect(darDeBajaAction(TENANT, WEBHOOK, {}, formulario("endpoint muerto"))).rejects.toThrow(`REDIRECT /empresas/${TENANT}/webhooks?baja=0`);
  });

  it.each([
    [400, /motivo/i],
    [404, /ya no existe/i],
    [500, /no pudimos/i],
  ])("un %i de la API da un mensaje propio", async (status, patron) => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(status, null, "x"));
    const r = await darDeBajaAction(TENANT, WEBHOOK, {}, formulario("endpoint muerto"));
    expect(r.error).toMatch(patron);
  });
});
