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
import { borrarClaveAction, guardarClaveAction, guardarTopesAction, probarClaveAction } from "./acciones";

/** Para quién se dibujó la pantalla: la persona de la sesión. */
const YO = "e:u";

const form = (campos: [string, string][]) => {
  const f = new FormData();
  for (const [k, v] of campos) f.append(k, v);
  return f;
};
const CLAVE = "sk-or-v1-inventada-0123456789abcdef";
beforeEach(() => {
  vi.clearAllMocks();
  mocks.leerSesion.mockResolvedValue({ tenantId: "e", usuarioId: "u" });
});

describe("deuda 80: lo que dice la API en los errores de la clave", () => {
  it("un 400 con cuerpo de texto (JSON mal formado) muestra su primera línea sin etiquetas, no el genérico", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(400, "<pre>SyntaxError: Unexpected token } in JSON at position 5<br> &nbsp; &nbsp;at JSON.parse (&lt;anonymous&gt;)</pre>", "/panel/costos/clave-ia"));
    const r = await guardarClaveAction(YO, {}, form([["clave", CLAVE]]));
    expect(r.error).toBe("SyntaxError: Unexpected token } in JSON at position 5");
  });

  it("un cuerpo de texto que repite la clave se descarta (genérico)", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(400, `<pre>SyntaxError: ${CLAVE}</pre>`, "/x"));
    expect((await guardarClaveAction(YO, {}, form([["clave", CLAVE]]))).error).toMatch(/No pudimos guardar la clave/);
  });

  it("el tope de 5 pruebas por hora por empresa dice lo que dijo la API; otro 429 sigue con el genérico", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(429, { codigo: "CLAVE_DEMASIADAS_PRUEBAS", message: "Se probó la clave demasiadas veces en la última hora (máximo 5). Probá de nuevo en 42 minutos." }, "/x"));
    expect((await guardarClaveAction(YO, {}, form([["clave", CLAVE]]))).error).toContain("42 minutos");
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(429, {}, "/x"));
    expect((await probarClaveAction(YO)).error).toMatch(/Demasiados intentos seguidos/);
  });
});

describe("guardarTopesAction", () => {
  it("manda solo lo que cambia y trata vacío como «sin tope» (null)", async () => {
    mocks.apiFetch.mockResolvedValue({});
    const r = await guardarTopesAction(YO, {}, form([["al_agotar", "EXTRA"], ["tope_extra_empresa", " "], ["tope_clave_propia_usd", "25,5"], ["campos", "extra,clave"]]));
    expect(r.hecho).toBeTruthy();
    const [ruta, init] = mocks.apiFetch.mock.calls[0];
    expect(ruta).toBe("/panel/costos/topes");
    expect(init.method).toBe("PUT");
    expect(JSON.parse(init.body)).toEqual({ al_agotar: "EXTRA", tope_extra_empresa: null, tope_clave_propia_usd: "25.5" });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/costos");
  });
  it("sin el campo no lo manda (queda igual)", async () => {
    mocks.apiFetch.mockResolvedValue({});
    await guardarTopesAction(YO, {}, form([["al_agotar", "DERIVAR"]]));
    expect(JSON.parse(mocks.apiFetch.mock.calls[0][1].body)).toEqual({ al_agotar: "DERIVAR" });
  });
  it.each([
    [[["al_agotar", "OTRO"]]],
    [[["tope_extra_empresa", "-1"], ["campos", "extra"]]],
    [[["tope_extra_empresa", "1.5"], ["campos", "extra"]]],
    [[["tope_clave_propia_usd", "0"], ["campos", "clave"]]],
    [[["tope_clave_propia_usd", "abc"], ["campos", "clave"]]],
    [[["tope_clave_propia_usd", "1.23456"], ["campos", "clave"]]],
  ] as [[string, string][]][])("un valor inválido no llega a la API: %j", async (campos) => {
    const r = await guardarTopesAction(YO, {}, form(campos));
    expect(r.error).toBeTruthy();
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("400 por encima del máximo: dice el texto de la API; 409 sin permiso también", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(400, { message: "El máximo de respuestas extra que permite tu plan es 100", tope_extra_maximo: 100 }, "/panel/costos/topes"));
    expect((await guardarTopesAction(YO, {}, form([["tope_extra_empresa", "500"], ["campos", "extra"]]))).error).toContain("100");
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(409, { message: "Tu plan no permite respuestas extra" }, "/panel/costos/topes"));
    expect((await guardarTopesAction(YO, {}, form([["al_agotar", "EXTRA"]]))).error).toBe("Tu plan no permite respuestas extra");
  });
  it("403 va a /sin-acceso", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(403, { message: "Rol insuficiente para este endpoint." }, "/panel/costos/topes"));
    await expect(guardarTopesAction(YO, {}, form([["al_agotar", "DERIVAR"]]))).rejects.toThrow("REDIRECT /sin-acceso");
  });
  it("un 500 no filtra el cuerpo", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(500, { message: "detalle-interno" }, "/panel/costos/topes"));
    const r = await guardarTopesAction(YO, {}, form([["al_agotar", "DERIVAR"]]));
    expect(JSON.stringify(r)).not.toContain("detalle-interno");
  });
  it("sin sesión va a /entrar", async () => {
    mocks.leerSesion.mockResolvedValue(null);
    await expect(guardarTopesAction(YO, {}, form([["al_agotar", "DERIVAR"]]))).rejects.toThrow("REDIRECT /entrar");
  });
});

describe("guardarClaveAction: la clave entra y nunca vuelve", () => {
  it("la manda en el cuerpo y el estado devuelto no la contiene", async () => {
    mocks.apiFetch.mockResolvedValue({ usa_clave_propia: true, terminada_en: "cdef", estado: "ACTIVA", motivo: null, probada_en: "2026-12-14T10:00:00Z" });
    const r = await guardarClaveAction(YO, {}, form([["clave", `  ${CLAVE} `]]));
    expect(JSON.parse(mocks.apiFetch.mock.calls[0][1].body)).toEqual({ clave: CLAVE });
    expect(mocks.apiFetch.mock.calls[0][0]).toBe("/panel/costos/clave-ia");
    expect(JSON.stringify(r)).not.toContain(CLAVE);
    expect(r.hecho).toBeTruthy();
  });
  it("tras un error el estado no trae la clave, ni siquiera dentro del texto de la API", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(400, { codigo: "CLAVE_INVALIDA", message: `La clave ${CLAVE} no sirve` }, "/panel/costos/clave-ia"));
    const r = await guardarClaveAction(YO, {}, form([["clave", CLAVE]]));
    expect(r.error).toBeTruthy();
    expect(JSON.stringify(r)).not.toContain(CLAVE);
  });
  it.each([["", "vacía"], ["con espacios en medio", "espacios"], ["x".repeat(201), "larga"]])("forma inválida (%s) no llega a la API", async (valor) => {
    const r = await guardarClaveAction(YO, {}, form([["clave", valor]]));
    expect(r.error).toBeTruthy();
    expect(JSON.stringify(r)).not.toContain(valor.length > 10 ? valor : "\u0000");
    expect(mocks.apiFetch).not.toHaveBeenCalled();
  });
  it("sin saldo, de administración y sin conexión se dicen con el texto de la API; 503 y 409 también", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(400, { codigo: "CLAVE_SIN_SALDO", message: "La clave no tiene saldo. Cargá saldo en tu cuenta del proveedor y probá de nuevo." }, "/x"));
    expect((await guardarClaveAction(YO, {}, form([["clave", CLAVE]]))).error).toContain("saldo");
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(503, { codigo: "PRUEBA_NO_DISPONIBLE", message: "No pudimos probar la clave ahora. Probá de nuevo en unos minutos." }, "/x"));
    expect((await guardarClaveAction(YO, {}, form([["clave", CLAVE]]))).error).toContain("No pudimos probar");
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(409, { codigo: "CONTROL_DE_COSTOS_APAGADO", message: "La clave propia todavía no está disponible para tu empresa." }, "/x"));
    expect((await guardarClaveAction(YO, {}, form([["clave", CLAVE]]))).error).toContain("todavía no está disponible");
  });
  it("429 se dice con un texto propio", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(429, {}, "/x"));
    expect((await guardarClaveAction(YO, {}, form([["clave", CLAVE]]))).error).toContain("Demasiados");
  });
  it("403 va a /sin-acceso", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(403, { message: "Forbidden resource" }, "/x"));
    await expect(guardarClaveAction(YO, {}, form([["clave", CLAVE]]))).rejects.toThrow("REDIRECT /sin-acceso");
  });
});

describe("probar y borrar la clave", () => {
  it("probar llama a POST …/probar y dice cómo quedó", async () => {
    mocks.apiFetch.mockResolvedValue({ usa_clave_propia: true, terminada_en: "cdef", estado: "RECHAZADA", motivo: "SIN_SALDO", probada_en: "2026-12-14T10:00:00Z" });
    const r = await probarClaveAction(YO);
    expect(mocks.apiFetch).toHaveBeenCalledWith("/panel/costos/clave-ia/probar", { method: "POST" });
    expect(r.error ?? r.hecho).toBeTruthy();
  });
  it("borrar llama a DELETE y relee la pantalla", async () => {
    mocks.apiFetch.mockResolvedValue({ usa_clave_propia: false, aviso: "x" });
    const r = await borrarClaveAction(YO);
    expect(mocks.apiFetch).toHaveBeenCalledWith("/panel/costos/clave-ia", { method: "DELETE" });
    expect(r.hecho).toContain("plan de Novasis");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/costos");
  });
});

describe("ronda 1 de la revisión", () => {
  it("el texto de la API que repite la clave pasado el carácter 240 tampoco sale", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(400, { message: `${"x".repeat(300)} ${CLAVE}` }, "/x"));
    const r = await guardarClaveAction(YO, {}, form([["clave", CLAVE]]));
    expect(JSON.stringify(r)).not.toContain(CLAVE);
    expect(r.error).toContain("No pudimos guardar");
  });
  it("el tope de la clave acepta «1.000,50» y «25,5», y no confunde «25.5»", async () => {
    mocks.apiFetch.mockResolvedValue({});
    for (const [entrada, salida] of [["1.000,50", "1000.50"], ["25,5", "25.5"], ["25.5", "25.5"], ["1.250.000", "1250000"]]) {
      await guardarTopesAction(YO, {}, form([["tope_clave_propia_usd", entrada], ["campos", "clave"]]));
      expect(JSON.parse(mocks.apiFetch.mock.calls.at(-1)![1].body)).toEqual({ tope_clave_propia_usd: salida });
    }
  });
  it("un 400 por encima del máximo marca el campo, dice el máximo y devuelve lo escrito", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(400, { message: "El máximo es 100", tope_extra_maximo: 100 }, "/x"));
    const r = await guardarTopesAction(YO, {}, form([["al_agotar", "EXTRA"], ["tope_extra_empresa", "500"], ["tope_clave_propia_usd", "7,5"], ["campos", "extra,clave"]]));
    expect(r.campo).toBe("extra");
    expect(r.error).toBe("Tu plan permite hasta 100 respuestas extra por mes.");
    expect(r.valores).toEqual({ al_agotar: "EXTRA", tope_extra_empresa: "500", tope_clave_propia_usd: "7,5" });
  });
  it("un 409 marca la opción de qué hacer al agotar", async () => {
    mocks.apiFetch.mockRejectedValueOnce(new ErrorApi(409, { message: "Tu plan no permite respuestas extra" }, "/x"));
    const r = await guardarTopesAction(YO, {}, form([["al_agotar", "EXTRA"]]));
    expect(r.campo).toBe("al_agotar");
  });
  it("un valor inválido marca su campo y conserva lo escrito", async () => {
    const r = await guardarTopesAction(YO, {}, form([["tope_clave_propia_usd", "abc"], ["tope_extra_empresa", "5"], ["campos", "extra,clave"]]));
    expect(r.campo).toBe("clave");
    expect(r.valores?.tope_extra_empresa).toBe("5");
    expect((await guardarTopesAction(YO, {}, form([["tope_extra_empresa", "x"], ["campos", "extra"]]))).campo).toBe("extra");
  });
});
