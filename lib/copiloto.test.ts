// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { TEXTOS, copiarTexto, parsearContextoChatwoot, textoDeErrorCopiloto } from "./copiloto";

const ORIGEN = "https://chat.example.com";
const evento = (data: unknown, origin = ORIGEN) => new MessageEvent("message", { data, origin });
const CONTEXTO = { event: "appContext", data: { conversation: { id: 77, account_id: 5 }, currentAgent: { id: 9, name: "Ana" } } };

describe("parsearContextoChatwoot", () => {
  it("acepta un appContext válido (objeto o string JSON) del origen permitido", () => {
    expect(parsearContextoChatwoot(evento(CONTEXTO), ORIGEN)).toEqual({ cuenta: 5, cwId: 77, agente: 9 });
    expect(parsearContextoChatwoot(evento(JSON.stringify(CONTEXTO)), ORIGEN)).toEqual({ cuenta: 5, cwId: 77, agente: 9 });
  });
  it("rechaza otro origen", () => {
    expect(parsearContextoChatwoot(evento(CONTEXTO, "https://malo.example"), ORIGEN)).toBeNull();
  });
  it("rechaza si no hay origen permitido configurado", () => {
    expect(parsearContextoChatwoot(evento(CONTEXTO, ""), "")).toBeNull();
  });
  it.each([
    ["otro evento", { event: "otra", data: CONTEXTO.data }],
    ["sin conversación", { event: "appContext", data: { currentAgent: { id: 9 } } }],
    ["ids no enteros", { event: "appContext", data: { conversation: { id: "x", account_id: 5 }, currentAgent: { id: 9 } } }],
    ["ids no positivos", { event: "appContext", data: { conversation: { id: 0, account_id: 5 }, currentAgent: { id: 9 } } }],
    ["texto que no es JSON", "hola"],
    ["null", null],
  ])("rechaza %s", (_n, data) => {
    expect(parsearContextoChatwoot(evento(data), ORIGEN)).toBeNull();
  });
});

describe("copiarTexto", () => {
  afterEach(() => vi.restoreAllMocks());

  it("usa navigator.clipboard", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    expect(await copiarTexto("hola")).toBe(true);
    expect(writeText).toHaveBeenCalledWith("hola");
  });
  it("usa el fallback execCommand si clipboard falla", async () => {
    Object.defineProperty(navigator, "clipboard", { value: { writeText: vi.fn().mockRejectedValue(new Error("denegado")) }, configurable: true });
    const exec = vi.fn().mockReturnValue(true);
    Object.defineProperty(document, "execCommand", { value: exec, configurable: true });
    expect(await copiarTexto("hola")).toBe(true);
    expect(exec).toHaveBeenCalledWith("copy");
    expect(document.querySelector("textarea")).toBeNull();
  });
  it("devuelve false si nada funciona", async () => {
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
    Object.defineProperty(document, "execCommand", { value: vi.fn().mockReturnValue(false), configurable: true });
    expect(await copiarTexto("hola")).toBe(false);
  });
});

describe("textoDeErrorCopiloto", () => {
  it("un 404 al enviar no dice «pedile acceso»", () => {
    expect(textoDeErrorCopiloto(404, null, "x")).toBe(TEXTOS.sinAcceso);
    expect(textoDeErrorCopiloto(404, null, "x", "enviar")).toBe(TEXTOS.noEncontrada);
  });
  it("un 429 sin código pide esperar; con TOPE_DIARIO, el tope", () => {
    expect(textoDeErrorCopiloto(429, null, "x")).toBe(TEXTOS.espera);
    expect(textoDeErrorCopiloto(429, "TOPE_DIARIO", "x")).toBe(TEXTOS.topeDiario);
  });
  it("errores de «Enviar»: en curso, fallido e incierto", () => {
    expect(textoDeErrorCopiloto(409, "ENVIO_EN_CURSO", "x", "enviar")).toBe("Ya se está enviando…");
    expect(textoDeErrorCopiloto(502, "ENVIO_FALLIDO", "x", "enviar")).toBe("No se pudo enviar, probá de nuevo");
    expect(textoDeErrorCopiloto(409, "ENVIO_INCIERTO", "x", "enviar")).toBe("No sabemos si salió: revisá la conversación antes de reintentar");
  });
});
