import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ apiFetch: vi.fn(), leerSesion: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/api", async (o) => ({ ...(await o<typeof import("@/lib/api")>()), apiFetch: mocks.apiFetch }));
vi.mock("@/lib/sesion", () => ({ leerSesion: mocks.leerSesion }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: (d: string) => { throw new Error(`REDIRECT ${d}`); } }));

import { darAccesoAction, enviarAccesoAction, vincularAction } from "./acciones";

/** Para quién se dibujó la pantalla: la persona de la sesión. */
const YO = "e:u";

const ANA = "11111111-1111-4111-8111-111111111111";
const EQ = "33333333-3333-4333-8333-333333333333";
const form = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.append(k, v); return f; };
beforeEach(() => { vi.clearAllMocks(); mocks.leerSesion.mockResolvedValue({ tenantId: "e", usuarioId: "u" }); mocks.apiFetch.mockResolvedValue({}); });

describe("vincularAction", () => {
  it("manda la política y el equipo de respaldo que el formulario reenvía (el PUT reemplaza)", async () => {
    await vincularAction(YO, "V1", {}, form({ usuario_id: ANA, politica: "RESPALDO", respaldo_equipo_id: EQ }));
    expect(JSON.parse(mocks.apiFetch.mock.calls[0][1].body)).toEqual({ usuario_id: ANA, respaldo_usuario_id: null, respaldo_equipo_id: EQ, politica: "RESPALDO" });
  });
  it("sin política ni equipo manda null, no omite", async () => {
    await vincularAction(YO, "V1", {}, form({ usuario_id: ANA }));
    expect(JSON.parse(mocks.apiFetch.mock.calls[0][1].body)).toEqual({ usuario_id: ANA, respaldo_usuario_id: null, respaldo_equipo_id: null, politica: null });
  });
  it("respaldo igual a la persona o equipo inválido no llaman a la API", async () => {
    expect((await vincularAction(YO, "V1", {}, form({ usuario_id: ANA, respaldo_usuario_id: ANA }))).error).toBeTruthy();
    expect((await vincularAction(YO, "V1", {}, form({ usuario_id: ANA, respaldo_equipo_id: "x" }))).error).toBeTruthy();
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
});

describe("darAccesoAction", () => {
  it("hace POST a dar-acceso de esa persona", async () => {
    const r = await darAccesoAction(YO, ANA);
    expect(mocks.apiFetch.mock.calls[0][0]).toBe(`/mi-empresa/ruteo/personas/${ANA}/dar-acceso`);
    expect(mocks.apiFetch.mock.calls[0][1].method).toBe("POST");
    expect(r.hecho).toBeTruthy();
  });
  it("un id inválido no llama a la API", async () => {
    expect((await darAccesoAction(YO, "x")).error).toBeTruthy();
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
});

describe("enviarAccesoAction", () => {
  it("hace POST a enviar-acceso de esa persona", async () => {
    const r = await enviarAccesoAction(YO, ANA);
    expect(mocks.apiFetch.mock.calls[0][0]).toBe(`/mi-empresa/ruteo/personas/${ANA}/enviar-acceso`);
    expect(r.hecho).toContain("Le enviamos un correo");
  });
});
