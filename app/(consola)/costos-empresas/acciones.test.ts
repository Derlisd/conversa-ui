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
import { anularTarifa, borrarClavePropia, completarSinDato, crearTarifa, guardarCondiciones, guardarCuentaMeta } from "./acciones";

const T = "22222222-2222-4222-8222-222222222222";
const C = "33333333-3333-4333-8333-333333333333";
const form = (o: Record<string, string | string[]>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) for (const x of Array.isArray(v) ? v : [v]) f.append(k, x);
  return f;
};
const COND = { origen: "MANUAL", control: "REGISTROS", si_clave_falla: "DERIVAR", techo_inferencia_usd: "" };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.leerSesion.mockResolvedValue({});
});

describe("guardarCondiciones", () => {
  it("sin sesión va a /entrar y no llama a la API", async () => {
    mocks.leerSesion.mockResolvedValue(null);
    await expect(guardarCondiciones(T, {}, form(COND))).rejects.toThrow("REDIRECT /entrar");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("un valor inválido no llega a la API y apunta a su campo", async () => {
    await expect(guardarCondiciones(T, {}, form({ ...COND, cupo_respuestas: "x" }))).resolves.toMatchObject({ campo: "cupo_respuestas" });
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("guarda con PUT a la empresa atada y refresca", async () => {
    mocks.apiFetch.mockResolvedValue({});
    await expect(guardarCondiciones(T, {}, form(COND))).resolves.toEqual({ hecho: "Guardamos las condiciones." });
    expect(mocks.apiFetch).toHaveBeenCalledWith(`/operador/empresas/${T}/costos/condiciones`, expect.objectContaining({ method: "PUT" }));
    expect(mocks.revalidatePath).toHaveBeenCalledWith(`/empresas/${T}/costos`);
  });
  it("un id que no es UUID no llega a la API", async () => {
    await expect(guardarCondiciones("../x", {}, form(COND))).resolves.toMatchObject({ error: expect.stringContaining("ya no existe") });
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("un 400 de la API va junto a su campo, con el texto de la API", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(400, { message: "El precio de la respuesta extra va con su moneda (o los dos vacíos)." }, "/x"));
    await expect(guardarCondiciones(T, {}, form(COND))).resolves.toEqual({ error: "El precio de la respuesta extra va con su moneda (o los dos vacíos).", campo: "precio_extra" });
  });
  it("un 400 de validación (arreglo de mensajes) usa el primero", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(400, { message: ["tope_extra_holding debe ser un entero", "otro"] }, "/x"));
    await expect(guardarCondiciones(T, {}, form(COND))).resolves.toMatchObject({ campo: "tope_extra_holding" });
  });
  it("con una clave propia guardada, pasar a REGISTROS da 409 y se explica qué hacer", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(409, { message: "La empresa tiene una clave propia de IA guardada: con clave propia el control tiene que ser el libro." }, "/x"));
    const r = await guardarCondiciones(T, {}, form(COND));
    expect(r.campo).toBe("control");
    expect(r.error).toContain("clave propia de IA guardada");
    expect(r.error).toContain("la borre");
  });
  it("un 409 del libro apagado va junto al control", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(409, { message: "El libro de costos está apagado en este servidor: la empresa no puede pasar a controlarse por el libro." }, "/x"));
    await expect(guardarCondiciones(T, {}, form({ ...COND, control: "LIBRO" }))).resolves.toMatchObject({ campo: "control", error: expect.stringContaining("apagado") });
  });
  it("un 500 no muestra el cuerpo de la API", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(500, { message: "detalle interno secreto" }, "/x"));
    const r = await guardarCondiciones(T, {}, form(COND));
    expect(JSON.stringify(r)).not.toContain("secreto");
    expect(r.campo).toBeUndefined();
  });
});

describe("crearTarifa", () => {
  const OK = { tipo: "META", clave: "META_MARKETING", precio_entrada: "0,0350", moneda: "usd", vigente_desde: "2026-12-01", prefijos: "595, 54" };
  it("valida antes de llamar y manda decimales como texto", async () => {
    await expect(crearTarifa({}, form({ ...OK, precio_entrada: "abc" }))).resolves.toMatchObject({ campo: "precio_entrada" });
    expect(mocks.apiFetch).not.toHaveBeenCalled();
    mocks.apiFetch.mockResolvedValue({});
    await expect(crearTarifa({}, form(OK))).resolves.toMatchObject({ hecho: expect.any(String) });
    const cuerpo = JSON.parse(mocks.apiFetch.mock.calls[0][1].body);
    expect(cuerpo).toMatchObject({ tipo: "META", clave: "META_MARKETING", precio_entrada: "0.0350", moneda: "USD", prefijos: ["595", "54"] });
    expect(typeof cuerpo.precio_entrada).toBe("string");
  });
  it("un 409 por tarifa repetida va junto a la fecha", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(409, { message: "Ya hay una tarifa vigente para eso desde la misma fecha. Anulala antes de cargar la nueva." }, "/x"));
    await expect(crearTarifa({}, form(OK))).resolves.toMatchObject({ campo: "vigente_desde" });
  });
  it("prefijos repetidos o con letras se rechazan", async () => {
    await expect(crearTarifa({}, form({ ...OK, prefijos: "595, 595" }))).resolves.toMatchObject({ campo: "prefijos" });
    await expect(crearTarifa({}, form({ ...OK, prefijos: "59a" }))).resolves.toMatchObject({ campo: "prefijos" });
  });
});

describe("anularTarifa", () => {
  it("anula con POST y un id que no es UUID no sale", async () => {
    await expect(anularTarifa("x", {}, form({}))).resolves.toMatchObject({ error: expect.any(String) });
    mocks.apiFetch.mockResolvedValue({ anulada: true });
    await expect(anularTarifa(T, {}, form({}))).resolves.toEqual({ ok: true });
    expect(mocks.apiFetch).toHaveBeenCalledWith(`/operador/tarifas/${T}/anular`, { method: "POST" });
  });
});

describe("completarSinDato", () => {
  it("manda el mes (y la empresa si está atada) y cuenta lo completado", async () => {
    mocks.apiFetch.mockResolvedValue({ completados: 7 });
    const r = await completarSinDato("", {}, form({ mes: "2026-11" }));
    expect(r).toMatchObject({ ok: true, aviso: expect.stringContaining("7 costos") });
    expect(JSON.parse(mocks.apiFetch.mock.calls[0][1].body)).toEqual({ mes: "2026-11" });
    await completarSinDato(T, {}, form({ mes: "2026-11" }));
    expect(JSON.parse(mocks.apiFetch.mock.calls[1][1].body)).toEqual({ mes: "2026-11", tenant_id: T });
  });
  it("si no había nada, no dice que completó algo", async () => {
    mocks.apiFetch.mockResolvedValue({ completados: 0 });
    const r = await completarSinDato("", {}, form({ mes: "2026-11" }));
    expect(r.aviso).toContain("No hay nada para completar");
    expect(r.aviso).not.toContain("tarifa");
  });
  it("si quedan costos sin tarifa lo dice con la cantidad, también cuando completó otros", async () => {
    mocks.apiFetch.mockResolvedValue({ completados: 0, pendientes: 3 });
    expect((await completarSinDato("", {}, form({ mes: "2026-11" }))).aviso).toContain("Quedan 3 costos sin dato. Casi siempre falta la tarifa vigente");
    mocks.apiFetch.mockResolvedValue({ completados: 2, pendientes: 1 });
    const { aviso } = await completarSinDato("", {}, form({ mes: "2026-11" }));
    expect(aviso).toContain("Completamos 2 costos");
    expect(aviso).toContain("Queda 1 costo sin dato");
  });
  it("un mes inválido no llega a la API", async () => {
    await expect(completarSinDato("", {}, form({ mes: "2026-13" }))).resolves.toMatchObject({ error: expect.any(String) });
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
});

describe("guardarCuentaMeta", () => {
  const cuerpo = (n: number) => JSON.parse(mocks.apiFetch.mock.calls[n][1].body);
  it("valida la forma y no llama a la API si algo está mal", async () => {
    await expect(guardarCuentaMeta(T, C, {}, form({ zona_horaria: "Asuncion", moneda: "" }))).resolves.toMatchObject({ campo: "zona_horaria" });
    await expect(guardarCuentaMeta(T, C, {}, form({ zona_horaria: "", moneda: "dolar" }))).resolves.toMatchObject({ campo: "moneda" });
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("manda siempre los dos campos (la API los exige): lo precargado más lo cambiado; guardar la moneda no borra la zona", async () => {
    mocks.apiFetch.mockResolvedValue({});
    await guardarCuentaMeta(T, C, {}, form({ zona_horaria: "America/Asuncion", zona_horaria_guardada: "America/Asuncion", moneda: "usd", moneda_guardada: "" }));
    expect(cuerpo(0)).toMatchObject({ zona_horaria: "America/Asuncion", moneda: "USD" });
    await guardarCuentaMeta(T, C, {}, form({ zona_horaria: "America/Sao_Paulo", zona_horaria_guardada: "America/Asuncion", moneda: "USD", moneda_guardada: "USD" }));
    expect(cuerpo(1)).toMatchObject({ zona_horaria: "America/Sao_Paulo", moneda: "USD" });
    // Lo que nunca se cargó y sigue vacío viaja como null (no informado), igual que hoy.
    await guardarCuentaMeta(T, C, {}, form({ zona_horaria: "America/Sao_Paulo", zona_horaria_guardada: "", moneda: "", moneda_guardada: "" }));
    expect(cuerpo(2)).toMatchObject({ zona_horaria: "America/Sao_Paulo", moneda: null });
  });
  it("sin cambios no llama a la API", async () => {
    await expect(guardarCuentaMeta(T, C, {}, form({ zona_horaria: "America/Asuncion", zona_horaria_guardada: "America/Asuncion", moneda: "USD", moneda_guardada: "USD" }))).resolves.toMatchObject({ error: expect.stringMatching(/no cambiaste/i) });
    await expect(guardarCuentaMeta(T, C, {}, form({ zona_horaria: "", zona_horaria_guardada: "", moneda: "", moneda_guardada: "" }))).resolves.toMatchObject({ error: expect.any(String) });
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("vaciar un campo que tenía valor lo borra (null) y el otro viaja con lo guardado", async () => {
    mocks.apiFetch.mockResolvedValue({});
    await guardarCuentaMeta(T, C, {}, form({ zona_horaria: "", zona_horaria_guardada: "America/Asuncion", moneda: "USD", moneda_guardada: "USD" }));
    expect(cuerpo(0)).toMatchObject({ zona_horaria: null, moneda: "USD" });
  });
  it("manda la versión leída (lo guardado al cargar la pantalla) como anterior, con vacío = null", async () => {
    mocks.apiFetch.mockResolvedValue({});
    await guardarCuentaMeta(T, C, {}, form({ zona_horaria: "America/Sao_Paulo", zona_horaria_guardada: "America/Asuncion", moneda: "USD", moneda_guardada: "" }));
    expect(cuerpo(0)).toEqual({ zona_horaria: "America/Sao_Paulo", moneda: "USD", anterior: { zona_horaria: "America/Asuncion", moneda: null } });
  });
  it("un 409 (otro operador la cambió) avisa que hay que recargar, fuera de los campos", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(409, { statusCode: 409, message: "Otro operador cambió esta cuenta; recargá para ver los datos nuevos." }, "/operador/canales/x/cuenta-meta"));
    const r = await guardarCuentaMeta(T, C, {}, form({ zona_horaria: "America/Sao_Paulo", zona_horaria_guardada: "America/Asuncion", moneda: "USD", moneda_guardada: "USD" }));
    expect(r).toEqual({ error: "Otro operador cambió esta cuenta; recargá para ver los datos nuevos." });
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
    mocks.apiFetch.mockRejectedValue(new ErrorApi(409, { statusCode: 409, message: "Solo los canales de WhatsApp con Meta tienen cuenta de Meta." }, "/x"));
    expect(await guardarCuentaMeta(T, C, {}, form({ zona_horaria: "America/Sao_Paulo", zona_horaria_guardada: "", moneda: "", moneda_guardada: "" }))).toEqual({ error: "Solo los canales de WhatsApp con Meta tienen cuenta de Meta." });
  });
});

describe("borrarClavePropia (deuda 80)", () => {
  it("sin sesión va a /entrar y no llama a la API", async () => {
    mocks.leerSesion.mockResolvedValue(null);
    await expect(borrarClavePropia(T, {}, form({}))).rejects.toThrow("REDIRECT /entrar");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("borra con DELETE a la empresa atada, confirmando, y refresca su pantalla", async () => {
    mocks.apiFetch.mockResolvedValue({ usa_clave_propia: false });
    const r = await borrarClavePropia(T, {}, form({}));
    expect(mocks.apiFetch).toHaveBeenCalledWith(`/operador/empresas/${T}/costos/clave-ia?confirmar=true`, { method: "DELETE" });
    expect(r).toMatchObject({ ok: true });
    expect(mocks.revalidatePath).toHaveBeenCalledWith(`/empresas/${T}/costos`);
  });
  it("un id que no es uuid no llega a la API", async () => {
    expect(await borrarClavePropia("no-es-uuid", {}, form({}))).toMatchObject({ error: expect.stringContaining("ya no existe") });
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("si la API falla, lo dice sin devolver su cuerpo", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(500, { message: "detalle-interno" }, "/x"));
    const r = await borrarClavePropia(T, {}, form({}));
    expect(r.error).toMatch(/No pudimos borrar la clave/);
    expect(r.error).not.toContain("detalle-interno");
  });
});
