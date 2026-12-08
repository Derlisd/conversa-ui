import { beforeEach, describe, expect, it, vi } from "vitest";

/** Las guardas y los mapeos de `acciones.ts`, con `apiFetch` simulado. Sin navegador ni API. */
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
import { reintentarLote, reintentarUna } from "./acciones";
import { textoDeAviso } from "./aviso";
import { prepararLote, TOPE_LOTE } from "./lote";

const TENANT = "11111111-1111-4111-8111-111111111111";
const id = (n: number) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12, "0")}`;
const formulario = (campos: Record<string, string | string[]>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) for (const x of Array.isArray(v) ? v : [v]) f.append(k, x);
  return f;
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.leerSesion.mockResolvedValue({ exp: 1 });
});

describe("prepararLote", () => {
  it("manda como mucho el tope, los primeros, y cuenta lo que queda afuera", () => {
    const ids = Array.from({ length: 130 }, (_, i) => id(i));
    const { enviar, omitidas } = prepararLote(ids);
    expect(enviar).toHaveLength(TOPE_LOTE);
    expect(TOPE_LOTE).toBe(100);
    expect(enviar).toEqual(ids.slice(0, 100));
    expect(omitidas).toBe(30);
  });
  it("exactamente el tope no omite nada", () => {
    expect(prepararLote(Array.from({ length: 100 }, (_, i) => id(i)))).toMatchObject({ omitidas: 0 });
  });
  it("descarta repetidos y lo que no es UUID, y no los cuenta como omitidos", () => {
    expect(prepararLote([id(1), id(1), "no-es-uuid", id(2)])).toEqual({ enviar: [id(1), id(2)], omitidas: 0 });
  });
});

describe("reintentar en lote", () => {
  it("manda los ids en UN pedido a la ruta del lote y vuelve con lo que la API contó", async () => {
    mocks.apiFetch.mockResolvedValue({ reintentadas: 2, no_aplicables: 1 });
    await expect(reintentarLote({}, formulario({ tenant_id: TENANT, estado: "RENDIDA", entrega_ids: [id(1), id(2), id(3)] }))).rejects.toThrow(
      `REDIRECT /empresas/${TENANT}/entregas?estado=RENDIDA&r=lote.2.1.0`,
    );
    expect(mocks.apiFetch).toHaveBeenCalledTimes(1);
    const [ruta, init] = mocks.apiFetch.mock.calls[0];
    expect(ruta).toBe(`/operador/empresas/${TENANT}/entregas/reintentar`);
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ entrega_ids: [id(1), id(2), id(3)] });
  });

  it("con más de 100 manda las primeras 100 y lo dice en la vuelta", async () => {
    mocks.apiFetch.mockResolvedValue({ reintentadas: 100, no_aplicables: 0 });
    const ids = Array.from({ length: 112 }, (_, i) => id(i));
    await expect(reintentarLote({}, formulario({ tenant_id: TENANT, estado: "RENDIDA", entrega_ids: ids }))).rejects.toThrow("r=lote.100.0.12");
    expect(JSON.parse(mocks.apiFetch.mock.calls[0][1].body).entrega_ids).toEqual(ids.slice(0, 100));
  });

  it("sin ids no llama a la API", async () => {
    expect(await reintentarLote({}, formulario({ tenant_id: TENANT, estado: "RENDIDA" }))).toEqual({ error: "No hay ninguna entrega para reintentar." });
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });

  it("una empresa que no es UUID no llama a la API", async () => {
    expect(await reintentarLote({}, formulario({ tenant_id: "x", entrega_ids: [id(1)] }))).toEqual({ error: "Esa empresa no existe." });
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });

  it("sin sesión (cookie vencida) va a entrar, sin llamar a la API", async () => {
    mocks.leerSesion.mockResolvedValue(null);
    await expect(reintentarLote({}, formulario({ tenant_id: TENANT, entrega_ids: [id(1)] }))).rejects.toThrow("REDIRECT /entrar");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });

  it.each([
    [404, "no se reintentó ninguna"],
    [400, "no se reintentó ninguna"],
    [503, "cola de entregas"],
    [500, "No pudimos reintentar"],
  ])("un %i da un mensaje propio y nunca el cuerpo de la API", async (status, fragmento) => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(status, { message: "cuerpo-crudo-que-no-debe-salir" }, "/operador/x"));
    const r = await reintentarLote({}, formulario({ tenant_id: TENANT, entrega_ids: [id(1)] }));
    expect(r.error).toContain(fragmento);
    expect(r.error).not.toContain("cuerpo-crudo");
  });

  it("un número raro en la respuesta no llega a la URL", async () => {
    mocks.apiFetch.mockResolvedValue({ reintentadas: "<script>", no_aplicables: -4 });
    await expect(reintentarLote({}, formulario({ tenant_id: TENANT, entrega_ids: [id(1)] }))).rejects.toThrow("r=lote.0.0.0");
  });

  it("un filtro inventado vuelve al filtro por defecto, no a la URL del atacante", async () => {
    mocks.apiFetch.mockResolvedValue({ reintentadas: 1, no_aplicables: 0 });
    await expect(reintentarLote({}, formulario({ tenant_id: TENANT, estado: "../../x", entrega_ids: [id(1)] }))).rejects.toThrow(`REDIRECT /empresas/${TENANT}/entregas?estado=RENDIDA&`);
  });
});

describe("reintentar una", () => {
  it("POST a la ruta de la entrega y vuelve con ?r=una", async () => {
    mocks.apiFetch.mockResolvedValue(undefined);
    await expect(reintentarUna({}, formulario({ tenant_id: TENANT, entrega_id: id(1), estado: "todas" }))).rejects.toThrow(`REDIRECT /empresas/${TENANT}/entregas?estado=todas&r=una`);
    expect(mocks.apiFetch).toHaveBeenCalledWith(`/operador/empresas/${TENANT}/entregas/${id(1)}/reintentar`, { method: "POST" });
  });
  it("una entrega que no es UUID no llama a la API", async () => {
    expect(await reintentarUna({}, formulario({ tenant_id: TENANT, entrega_id: "../x" }))).toEqual({ error: "Esa entrega no existe." });
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("sin sesión (cookie vencida) va a entrar, sin llamar a la API", async () => {
    mocks.leerSesion.mockResolvedValue(null);
    await expect(reintentarUna({}, formulario({ tenant_id: TENANT, entrega_id: id(1) }))).rejects.toThrow("REDIRECT /entrar");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("un 409 dice que alguien la movió", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(409, { message: "x" }, "/operador/x"));
    expect((await reintentarUna({}, formulario({ tenant_id: TENANT, entrega_id: id(1) }))).error).toContain("alguien la movió");
  });
  it("un 503 dice que la cola no responde", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(503, null, "/operador/x"));
    expect((await reintentarUna({}, formulario({ tenant_id: TENANT, entrega_id: id(1) }))).error).toContain("cola de entregas");
  });
  it("un 404 dice que ya no existe", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(404, null, "/operador/x"));
    expect((await reintentarUna({}, formulario({ tenant_id: TENANT, entrega_id: id(1) }))).error).toContain("ya no existe");
  });
});

describe("textoDeAviso", () => {
  it("dice lo que pasó, con los números de la API", () => {
    expect(textoDeAviso("lote.23.0.0")).toBe("23 entregas encoladas para reintentar.");
    expect(textoDeAviso("lote.1.2.0")).toContain("1 entrega encolada");
    expect(textoDeAviso("lote.1.2.0")).toContain("2 ya no estaban rendidas");
    expect(textoDeAviso("lote.100.0.12")).toContain(`Quedaron 12 sin mandar: el tope por pedido es ${TOPE_LOTE}.`);
    expect(textoDeAviso("lote.100.0.12")).toContain("es 100.");
    expect(textoDeAviso("una")).toContain("Entrega encolada");
  });
  it("cualquier otra cosa en la URL no dibuja nada", () => {
    for (const raro of [undefined, "", "lote.1.2", "lote.a.b.c", "lote.1.2.3.4", "<b>x</b>", "lote.99999.0.0"]) expect(textoDeAviso(raro), String(raro)).toBeNull();
  });
});

describe("los otros filtros de la lista vuelven en la URL tras reintentar", () => {
  it("reenvía endpoint y días válidos, y descarta lo inválido", async () => {
    const W = "33333333-3333-4333-8333-333333333333";
    mocks.apiFetch.mockResolvedValue({});
    await expect(
      reintentarUna({}, formulario({ tenant_id: TENANT, entrega_id: id(1), estado: "todas", webhook_id: W, desde: "2026-12-01", hasta: "mañana" })),
    ).rejects.toThrow(`REDIRECT /empresas/${TENANT}/entregas?estado=todas&webhook_id=${W}&desde=2026-12-01&r=una`);
  });
});
