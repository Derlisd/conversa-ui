import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ apiFetch: vi.fn(), leerSesion: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/api", async (o) => ({ ...(await o<typeof import("@/lib/api")>()), apiFetch: mocks.apiFetch }));
vi.mock("@/lib/sesion", () => ({ leerSesion: mocks.leerSesion }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: (d: string) => { throw new Error(`REDIRECT ${d}`); } }));

import { diaEnParaguay } from "@/lib/ruteo-fechas";
import { crearAusenciaAction, editarAusenciaAction } from "./acciones";

/** Para quién se dibujó la pantalla: la persona de la sesión. */
const YO = "e:u";

const ID = "33333333-3333-4333-8333-333333333333";
const form = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.append(k, v); return f; };
beforeEach(() => { vi.clearAllMocks(); mocks.leerSesion.mockResolvedValue({ tenantId: "e", usuarioId: "u" }); mocks.apiFetch.mockResolvedValue({}); });

describe("ausencias: fechas en -03:00", () => {
  it("crear manda el día entero en hora de Paraguay", async () => {
    await crearAusenciaAction(YO, {}, form({ desde: "2026-12-31", hasta: "2026-12-31" }));
    const c = JSON.parse(mocks.apiFetch.mock.calls[0][1].body);
    expect(c.desde).toBe("2026-12-31T03:00:00.000Z");
    expect(c.hasta).toBe("2027-01-01T02:59:59.000Z");
  });
  it("editar sin tocar las fechas las deja igual (ida y vuelta por el límite del día)", async () => {
    await crearAusenciaAction(YO, {}, form({ desde: "2026-12-20", hasta: "2026-12-27" }));
    const guardada = JSON.parse(mocks.apiFetch.mock.calls[0][1].body);
    const alEditar = { desde: diaEnParaguay(guardada.desde), hasta: diaEnParaguay(guardada.hasta) };
    expect(alEditar).toEqual({ desde: "2026-12-20", hasta: "2026-12-27" });
    mocks.apiFetch.mockClear();
    await editarAusenciaAction(YO, ID, {}, form(alEditar));
    expect(JSON.parse(mocks.apiFetch.mock.calls[0][1].body)).toMatchObject(guardada.desde ? { desde: guardada.desde, hasta: guardada.hasta } : {});
  });
  it("hasta anterior a desde se rechaza", async () => {
    expect((await crearAusenciaAction(YO, {}, form({ desde: "2026-12-10", hasta: "2026-12-09" }))).error).toBeTruthy();
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
});
