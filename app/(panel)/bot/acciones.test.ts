import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ apiFetch: vi.fn(), leerSesion: vi.fn(), revalidatePath: vi.fn() }));

vi.mock("@/lib/api", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/api")>()), apiFetch: mocks.apiFetch }));
vi.mock("@/lib/sesion", () => ({ leerSesion: mocks.leerSesion }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({
  redirect: (destino: string) => {
    throw new Error(`REDIRECT ${destino}`);
  },
  unstable_rethrow: (error: unknown) => {
    if (error instanceof Error && error.message.startsWith("REDIRECT")) throw error;
  },
}));

import { ErrorApi } from "@/lib/api";
import { guardarBotAction } from "./acciones";

/** Para quién se dibujó la pantalla: la persona de la sesión. */
const YO = "e:u";

const form = (campos: [string, string][]) => {
  const f = new FormData();
  for (const [k, v] of campos) f.append(k, v);
  return f;
};
const ABIERTO_LUN: [string, string][] = [["lun_desde", "08:00"], ["lun_hasta", "17:00"], ["mar_cerrado", "on"], ["mar_desde", "08:00"], ["mar_hasta", "17:00"]];

beforeEach(() => {
  vi.clearAllMocks();
  mocks.leerSesion.mockResolvedValue({ tenantId: "e", usuarioId: "u" });
});

describe("guardarBotAction", () => {
  it("arma el PUT con el horario del día abierto y omite los cerrados", async () => {
    mocks.apiFetch.mockResolvedValue({});
    const r = await guardarBotAction(YO, {}, form([["activo", "on"], ["instrucciones", "Sé amable"], ...ABIERTO_LUN]));
    expect(r).toEqual({ guardado: true });
    expect(mocks.apiFetch).toHaveBeenCalledWith("/panel/bot", {
      method: "PUT",
      body: JSON.stringify({ activo: true, rubro: "OTRO", instrucciones: "Sé amable", informacion: "", horario: { lun: [{ desde: "08:00", hasta: "17:00" }] }, herramientas: [] }),
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/bot");
  });
  it("sin casilla activo manda activo false", async () => {
    mocks.apiFetch.mockResolvedValue({});
    await guardarBotAction(YO, {}, form([["instrucciones", ""]]));
    expect(JSON.parse(mocks.apiFetch.mock.calls[0][1].body)).toEqual({ activo: false, rubro: "OTRO", instrucciones: "", informacion: "", horario: {}, herramientas: [] });
  });
  it("el PUT incluye rubro, información y herramientas; una no disponible pero prendida (campo oculto) se conserva", async () => {
    mocks.apiFetch.mockResolvedValue({});
    await guardarBotAction(YO, {}, form([["rubro", "SALUD"], ["informacion", "Dirección: Centro"], ["herramienta", "buscar_productos"], ["herramienta", "consultar_stock"], ["herramienta", "consultar_stock"]]));
    expect(JSON.parse(mocks.apiFetch.mock.calls[0][1].body)).toMatchObject({ rubro: "SALUD", informacion: "Dirección: Centro", herramientas: ["buscar_productos", "consultar_stock"] });
  });
  it("rechaza rubro desconocido e información larga sin llamar a la API", async () => {
    expect((await guardarBotAction(YO, {}, form([["rubro", "XX"]]))).error).toBeDefined();
    expect((await guardarBotAction(YO, {}, form([["informacion", "x".repeat(20_001)]]))).error).toContain("20000");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("el tope de pedidos viaja como número en el PUT, y si el formulario no lo manda no viaja", async () => {
    mocks.apiFetch.mockResolvedValue({});
    await guardarBotAction(YO, {}, form([["max_pedidos_24h", "5"]]));
    expect(JSON.parse(mocks.apiFetch.mock.calls[0][1].body).max_pedidos_24h).toBe(5);
    await guardarBotAction(YO, {}, form([]));
    expect(JSON.parse(mocks.apiFetch.mock.calls[1][1].body)).not.toHaveProperty("max_pedidos_24h");
  });
  it("el máximo de fotos viaja como número (0 incluido) y, si el formulario no lo manda (API vieja), no viaja", async () => {
    mocks.apiFetch.mockResolvedValue({});
    await guardarBotAction(YO, {}, form([["max_fotos", "3"]]));
    expect(JSON.parse(mocks.apiFetch.mock.calls[0][1].body).max_fotos).toBe(3);
    await guardarBotAction(YO, {}, form([["max_fotos", "0"]]));
    expect(JSON.parse(mocks.apiFetch.mock.calls[1][1].body).max_fotos).toBe(0);
    await guardarBotAction(YO, {}, form([]));
    expect(JSON.parse(mocks.apiFetch.mock.calls[2][1].body)).not.toHaveProperty("max_fotos");
  });
  it.each(["6", "-1", "2.5", "abc", ""])("rechaza el máximo de fotos «%s» con el texto de la API, sin llamar a la API", async (valor) => {
    mocks.apiFetch.mockClear();
    const r = await guardarBotAction(YO, {}, form([["max_fotos", valor]]));
    expect(r.error).toBe("El máximo de fotos por respuesta debe ser un número entero entre 0 y 5.");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("los datos que pide al cliente viajan completos si el formulario los trae, y si no, no viajan", async () => {
    mocks.apiFetch.mockResolvedValue({});
    await guardarBotAction(YO, {}, form([["dc_cedula", "on"], ["dc_factura", "preguntar"], ["dc_ubicacion", "obligatoria"]]));
    expect(JSON.parse(mocks.apiFetch.mock.calls[0][1].body).datos_cliente).toEqual({ cedula: true, factura: "preguntar", ubicacion: "obligatoria" });
    await guardarBotAction(YO, {}, form([["dc_factura", "si_pide"], ["dc_ubicacion", "no"]]));
    expect(JSON.parse(mocks.apiFetch.mock.calls[1][1].body).datos_cliente).toEqual({ cedula: false, factura: "si_pide", ubicacion: "no" });
    await guardarBotAction(YO, {}, form([["instrucciones", ""]]));
    expect(JSON.parse(mocks.apiFetch.mock.calls[2][1].body)).not.toHaveProperty("datos_cliente");
  });
  it("rechaza opciones inválidas de datos del cliente sin llamar a la API", async () => {
    mocks.apiFetch.mockClear();
    expect((await guardarBotAction(YO, {}, form([["dc_factura", "xx"], ["dc_ubicacion", "no"]]))).error).toBeDefined();
    expect((await guardarBotAction(YO, {}, form([["dc_factura", "si_pide"], ["dc_ubicacion", "xx"]]))).error).toBeDefined();
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it.each(["0", "21", "2.5", "abc", "", "-1"])("rechaza el tope «%s» con el texto de la API, sin llamar a la API", async (valor) => {
    const r = await guardarBotAction(YO, {}, form([["max_pedidos_24h", valor]]));
    expect(r.error).toBe("El tope de pedidos por cliente debe ser un número entero entre 1 y 20.");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("un 400 de la API devuelve su mensaje", async () => {
    mocks.apiFetch.mockRejectedValue(new ErrorApi(400, { message: "Herramienta desconocida." }, "/panel/bot"));
    expect((await guardarBotAction(YO, {}, form([["herramienta", "zzz"]]))).error).toBe("Herramienta desconocida.");
  });
  it("rechaza horas inválidas o invertidas y instrucciones largas, sin llamar a la API", async () => {
    expect((await guardarBotAction(YO, {}, form([["lun_desde", "17:00"], ["lun_hasta", "08:00"]]))).error).toBeDefined();
    expect((await guardarBotAction(YO, {}, form([["lun_desde", "8"], ["lun_hasta", "17:00"]]))).error).toBeDefined();
    expect((await guardarBotAction(YO, {}, form([["instrucciones", "x".repeat(2001)]]))).error).toContain("2000");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("un día con dos tramos viaja completo en el PUT", async () => {
    mocks.apiFetch.mockResolvedValue({});
    await guardarBotAction(YO, {}, form([["lun_desde", "08:00"], ["lun_hasta", "12:00"], ["lun_desde", "14:00"], ["lun_hasta", "18:00"]]));
    expect(JSON.parse(mocks.apiFetch.mock.calls[0][1].body).horario).toEqual({ lun: [{ desde: "08:00", hasta: "12:00" }, { desde: "14:00", hasta: "18:00" }] });
  });
  it("sin sesión va a /entrar; 403 a /sin-acceso; 401 y 500 dan texto propio sin el cuerpo", async () => {
    mocks.leerSesion.mockResolvedValueOnce(null);
    await expect(guardarBotAction(YO, {}, form([]))).rejects.toThrow("REDIRECT /entrar");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(403, null, "/x"));
    await expect(guardarBotAction(YO, {}, form([]))).rejects.toThrow("REDIRECT /sin-acceso");
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(401, { message: "detalle-inventado" }, "/x"));
    const r = await guardarBotAction(YO, {}, form([]));
    expect(r.error).toContain("No pudimos guardar");
    expect(JSON.stringify(r)).not.toContain("detalle-inventado");
  });
  it("el pago sugerido viaja completo sólo si el formulario lo trae; sin medio, la forma va en null", async () => {
    mocks.apiFetch.mockResolvedValue({});
    await guardarBotAction(YO, {}, form([["pago_medio", "m1"], ["pago_metodo", "qr"]]));
    expect(JSON.parse(mocks.apiFetch.mock.calls[0][1].body).pago_sugerido).toEqual({ medio_id: "m1", metodo: "qr" });
    await guardarBotAction(YO, {}, form([["pago_medio", ""], ["pago_metodo", "qr"]]));
    expect(JSON.parse(mocks.apiFetch.mock.calls[1][1].body).pago_sugerido).toEqual({ medio_id: null, metodo: null });
    await guardarBotAction(YO, {}, form([["pago_medio", "m2"], ["pago_metodo", ""]]));
    expect(JSON.parse(mocks.apiFetch.mock.calls[2][1].body).pago_sugerido).toEqual({ medio_id: "m2", metodo: null });
    await guardarBotAction(YO, {}, form([["instrucciones", ""]]));
    expect(JSON.parse(mocks.apiFetch.mock.calls[3][1].body)).not.toHaveProperty("pago_sugerido");
  });
  it("rechaza una forma de pago online desconocida sin llamar a la API", async () => {
    mocks.apiFetch.mockClear();
    expect((await guardarBotAction(YO, {}, form([["pago_medio", "m1"], ["pago_metodo", "cheque"]]))).error).toBeDefined();
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("las habilidades viajan con activa y libertad sólo si el formulario las trae; sin ellas no viajan", async () => {
    mocks.apiFetch.mockResolvedValue({});
    await guardarBotAction(YO, {}, form([["hab_condiciones_comerciales_activa", "on"], ["hab_condiciones_comerciales_libertad", "HACE"], ["hab_cuotas_libertad", "PROPONE"]]));
    expect(JSON.parse(mocks.apiFetch.mock.calls[0][1].body).habilidades).toEqual({ condiciones_comerciales: { activa: true, libertad: "HACE" }, cuotas: { activa: false, libertad: "PROPONE" } });
    await guardarBotAction(YO, {}, form([["instrucciones", ""]]));
    expect(JSON.parse(mocks.apiFetch.mock.calls[1][1].body)).not.toHaveProperty("habilidades");
  });
  it("rechaza una libertad desconocida, cuotas sin condiciones y cuotas en «Lo hace», sin llamar a la API", async () => {
    mocks.apiFetch.mockClear();
    expect((await guardarBotAction(YO, {}, form([["hab_condiciones_comerciales_libertad", "XX"]]))).error).toBeDefined();
    expect((await guardarBotAction(YO, {}, form([["hab_cuotas_activa", "on"], ["hab_cuotas_libertad", "PROPONE"]]))).error).toContain("Condiciones comerciales");
    expect((await guardarBotAction(YO, {}, form([["hab_condiciones_comerciales_activa", "on"], ["hab_condiciones_comerciales_libertad", "INFORMA"], ["hab_cuotas_activa", "on"], ["hab_cuotas_libertad", "HACE"]]))).error).toBeDefined();
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("la consola y el panel arman el mismo cuerpo", async () => {
    const { armarCuerpoBot } = await import("@/lib/bot-cuerpo");
    const campos: [string, string][] = [["activo", "on"], ["hab_condiciones_comerciales_activa", "on"], ["hab_condiciones_comerciales_libertad", "INFORMA"], ["hab_cuotas_libertad", "INFORMA"]];
    mocks.apiFetch.mockResolvedValue({});
    await guardarBotAction(YO, {}, form(campos));
    const armado = armarCuerpoBot(form(campos));
    expect("cuerpo" in armado && JSON.parse(mocks.apiFetch.mock.calls.at(-1)![1].body)).toEqual("cuerpo" in armado && armado.cuerpo);
  });
  it("un 400 con código HABILIDADES va a su tarjeta aunque el texto no las nombre; con otro código, no", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(400, { codigo: "HABILIDADES", message: "La tienda está en dólares." }, "/panel/bot"));
    expect(await guardarBotAction(YO, {}, form([["hab_condiciones_comerciales_libertad", "INFORMA"]]))).toMatchObject({ campo: "habilidades", error: "La tienda está en dólares." });
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(400, { codigo: "OTRO", message: "Para usar «Cuotas» primero activá «Condiciones comerciales»." }, "/panel/bot"));
    expect((await guardarBotAction(YO, {}, form([["hab_condiciones_comerciales_libertad", "INFORMA"]]))).campo).toBeUndefined();
  });
  it("un 400 que habla de habilidades se marca para mostrarlo en su tarjeta; otro 400 no", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(400, { message: "Para usar «Cuotas» primero activá «Condiciones comerciales»." }, "/panel/bot"));
    expect(await guardarBotAction(YO, {}, form([["hab_condiciones_comerciales_libertad", "INFORMA"]]))).toMatchObject({ campo: "habilidades" });
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(400, { message: "Herramienta desconocida." }, "/panel/bot"));
    expect((await guardarBotAction(YO, {}, form([["hab_condiciones_comerciales_libertad", "INFORMA"]]))).campo).toBeUndefined();
    expect((await guardarBotAction(YO, {}, form([["hab_cuotas_activa", "on"], ["hab_cuotas_libertad", "PROPONE"]]))).campo).toBe("habilidades");
  });
  it("un 409 REQUIERE_SEGUIMIENTO se muestra en la tarjeta con el enlace a Recordatorios", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(409, { codigo: "REQUIERE_SEGUIMIENTO", message: "x" }, "/panel/bot"));
    expect(await guardarBotAction(YO, {}, form([["hab_condiciones_comerciales_libertad", "INFORMA"]]))).toMatchObject({ campo: "habilidades", enlace: "/seguimientos", error: expect.stringContaining("Recordatorios") });
  });
  it("descuento especial sin condiciones comerciales se rechaza sin llamar a la API", async () => {
    mocks.apiFetch.mockClear();
    expect((await guardarBotAction(YO, {}, form([["hab_descuento_especial_activa", "on"], ["hab_descuento_especial_libertad", "PROPONE"]]))).error).toContain("descuento especial");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
});
