// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { buscarToken, mencionesEn, normalizarArchivo, plazoDeRespuesta, textoDeVentana, useBorradores, validarArchivo, ventanaVigente } from "./redactor";
import type { CapacidadesCanal } from "./tipos";

const WHATSAPP: CapacidadesCanal = { plantillas: true, adjuntos: true, imagenes_salientes: ["image/jpeg", "image/png"], ventana_24h: true };
const archivo = (nombre: string, type: string, tamanio = 10) => {
  const f = new File(["x"], nombre, { type });
  Object.defineProperty(f, "size", { value: tamanio });
  return f;
};
const MB = 1024 * 1024;

describe("useBorradores", () => {
  it("cada conversación conserva su borrador y nunca aparece en otra", () => {
    const { result, rerender } = renderHook(({ id }) => useBorradores(id), { initialProps: { id: "a" } });
    act(() => result.current[1]({ texto: "para a" }));
    rerender({ id: "b" });
    expect(result.current[0]).toEqual({ modo: "respuesta", texto: "", nota: "", archivo: null, clave: null, menciones: [] });
    act(() => result.current[1]({ texto: "para b", modo: "nota" }));
    rerender({ id: "a" });
    expect(result.current[0]).toMatchObject({ texto: "para a", modo: "respuesta" });
  });

  it("al cambiar el texto o el archivo la clave deja de servir; la nota y el modo no la tocan", () => {
    const { result } = renderHook(() => useBorradores("c"));
    act(() => result.current[1]({ texto: "hola", clave: "k1" }));
    expect(result.current[0].clave).toBe("k1");
    act(() => result.current[1]({ nota: "algo", modo: "nota" }));
    expect(result.current[0].clave).toBe("k1");
    act(() => result.current[1]({ texto: "hola!" }));
    expect(result.current[0].clave).toBeNull();
    act(() => result.current[1]({ clave: "k2" }));
    act(() => result.current[1]({ archivo: archivo("a.png", "image/png") }));
    expect(result.current[0].clave).toBeNull();
  });
});

describe("validarArchivo", () => {
  it.each([
    ["foto.jpg", "image/jpeg", 5 * MB],
    ["foto.png", "image/png", 10],
    ["a.pdf", "application/pdf", 16 * MB],
    ["a.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", 10],
    ["a.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", 10],
    ["a.txt", "text/plain", 10],
  ])("admite %s", (n, t, s) => expect(validarArchivo(archivo(n, t, s), WHATSAPP)).toBeNull());

  it("rechaza con un texto claro", () => {
    expect(validarArchivo(archivo("a.webp", "image/webp"), WHATSAPP)).toBe("Este canal no admite ese formato de imagen: mandala en JPG o PNG.");
    expect(validarArchivo(archivo("a.webp", "image/webp"), { ...WHATSAPP, imagenes_salientes: ["image/webp"] })).toBeNull();
    expect(validarArchivo(archivo("a.png", "image/png", 5 * MB + 1), WHATSAPP)).toBe("La imagen supera el máximo de 5 MB.");
    expect(validarArchivo(archivo("a.pdf", "application/pdf", 16 * MB + 1), WHATSAPP)).toBe("El archivo supera el máximo de 16 MB.");
    expect(validarArchivo(archivo("a.exe", "application/x-msdownload"), WHATSAPP)).toBe("Ese tipo de archivo no se puede enviar. Se admiten imágenes, PDF, Word, Excel (docx y xlsx) y texto.");
    expect(validarArchivo(archivo("a.pdf", "application/pdf", 0), WHATSAPP)).toBe("El archivo está vacío.");
    expect(validarArchivo(archivo("a.pdf", "application/pdf"), { ...WHATSAPP, adjuntos: false })).toBe("Este canal no admite archivos.");
  });

  it("si el sistema no dice el tipo lo saca de la extensión", () => {
    expect(normalizarArchivo(archivo("Lista.XLSX", "")).type).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    const f = archivo("a.png", "image/png");
    expect(normalizarArchivo(f)).toBe(f);
  });
});

describe("buscarToken", () => {
  it("«/» al inicio o tras un espacio, hasta el cursor", () => {
    expect(buscarToken("/pre", 4, "respuesta")).toEqual({ tipo: "rapida", inicio: 0, q: "pre" });
    expect(buscarToken("hola\n/pre y más", 9, "respuesta")).toEqual({ tipo: "rapida", inicio: 5, q: "pre" });
    expect(buscarToken("1/2", 3, "respuesta")).toBeNull();
    expect(buscarToken("https://", 8, "respuesta")).toBeNull();
    expect(buscarToken("/pre cio", 8, "respuesta")).toBeNull();
  });
  it("«@» solo en una nota, y «/» solo en una respuesta", () => {
    expect(buscarToken("ver @per", 8, "nota")).toEqual({ tipo: "mencion", inicio: 4, q: "per" });
    expect(buscarToken("ver @per", 8, "respuesta")).toBeNull();
    expect(buscarToken("/pre", 4, "nota")).toBeNull();
    expect(buscarToken("a@b", 3, "nota")).toBeNull();
  });
});

describe("mencionesEn", () => {
  const ana = { usuario_id: "1", nombre: "Ana" };
  const anaMaria = { usuario_id: "2", nombre: "Ana María" };
  const otraAna = { usuario_id: "3", nombre: "Ana" };
  it("solo los nombres que siguen en el texto", () => {
    expect(mencionesEn("@Ana mirá", [ana, anaMaria])).toEqual([ana]);
    expect(mencionesEn("@Ana María mirá", [ana, anaMaria])).toEqual([anaMaria]);
    expect(mencionesEn("@Ana y @Ana María", [ana, anaMaria])).toEqual([anaMaria, ana]);
    expect(mencionesEn("nadie", [ana])).toEqual([]);
    expect(mencionesEn("@Anabel", [ana])).toEqual([]);
  });
  it("dos personas con el mismo nombre: tantas como veces aparece", () => {
    expect(mencionesEn("@Ana", [ana, otraAna])).toEqual([ana]);
    expect(mencionesEn("@Ana @Ana", [ana, otraAna])).toEqual([ana, otraAna]);
    expect(mencionesEn("@Ana @Ana", [ana])).toEqual([ana]);
  });
});

describe("textoDeVentana", () => {
  const ahora = new Date("2026-12-01T10:00:00.000Z");
  const en = (min: number) => new Date(ahora.getTime() + min * 60_000).toISOString();
  it.each([
    ["el canal no tiene ventana", { aplica: false, abierta: true, vence_en: null }, null],
    ["abierta", { aplica: true, abierta: true, vence_en: en(310) }, { texto: "Ventana de 24 h: quedan 5 h 10 min", corto: "5 h 10 min", tono: "neutro" }],
    ["horas justas", { aplica: true, abierta: true, vence_en: en(180) }, { texto: "Ventana de 24 h: quedan 3 h", corto: "3 h", tono: "neutro" }],
    ["menos de 2 h", { aplica: true, abierta: true, vence_en: en(119) }, { texto: "Ventana de 24 h: quedan 1 h 59 min", corto: "1 h 59 min", tono: "warn" }],
    ["menos de 1 h", { aplica: true, abierta: true, vence_en: en(40) }, { texto: "Ventana de 24 h: quedan 40 min", corto: "40 min", tono: "warn" }],
    ["el último minuto", { aplica: true, abierta: true, vence_en: en(0.5) }, { texto: "Ventana de 24 h: queda menos de 1 min", corto: "< 1 min", tono: "warn" }],
    ["llegó a cero y la API todavía no dijo nada", { aplica: true, abierta: true, vence_en: en(-5) }, { texto: "Ventana de 24 h: queda menos de 1 min", corto: "< 1 min", tono: "warn" }],
    ["el cliente nunca escribió", { aplica: true, abierta: false, vence_en: null }, { texto: "Ventana cerrada", corto: "Cerrada", tono: "bad" }],
  ])("%s", (_, v, r) => expect(textoDeVentana(v, ahora)).toEqual(r));
});

describe("las dos fechas de la ventana", () => {
  const ahora = new Date("2026-12-01T12:00:00.000Z");
  const en = (horas: number) => new Date(ahora.getTime() + horas * 3_600_000).toISOString();
  const red = (libre: number, humana: number) => ({ aplica: true, abierta: libre > 0, vence_en: en(libre), libre_hasta: en(libre), humana_hasta: en(humana) });

  it("libre, solo una persona, o cerrada", () => {
    expect(plazoDeRespuesta(red(5, 149), ahora)).toBe("libre");
    expect(plazoDeRespuesta(red(-1, 143), ahora)).toBe("persona");
    expect(plazoDeRespuesta(red(-145, -1), ahora)).toBe("cerrada");
    // WhatsApp: las dos fechas son la misma. Una API anterior no manda la segunda.
    expect(plazoDeRespuesta(red(-1, -1), ahora)).toBe("cerrada");
    expect(plazoDeRespuesta({ aplica: true, abierta: false, vence_en: en(-1) }, ahora)).toBe("cerrada");
    expect(plazoDeRespuesta({ aplica: false, abierta: true, vence_en: null }, ahora)).toBe("libre");
  });

  it("entre las dos dice hasta cuándo se puede responder", () => {
    const t = textoDeVentana(red(-1, 143), ahora)!;
    expect(t.texto).toMatch(/^Podés responder hasta el 07 dic 2026 a las \d\d:\d\d$/);
    expect(t.corto).toBe("Hasta el 07 dic");
    expect(t.tono).toBe("warn");
  });
});

describe("ventanaVigente", () => {
  const v = (vence_en: string | null) => ({ aplica: true, abierta: vence_en !== null, vence_en });
  it("manda la que vence más tarde: cada mensaje del cliente la corre para adelante", () => {
    const [vieja, nueva] = [v("2026-12-01T10:00:00.000Z"), v("2026-12-01T12:00:00.000Z")];
    expect(ventanaVigente(vieja, nueva)).toBe(nueva);
    expect(ventanaVigente(nueva, vieja)).toBe(nueva);
    expect(ventanaVigente(v(null), nueva)).toBe(nueva);
    expect(ventanaVigente(null, vieja)).toBe(vieja);
    // El mismo vencimiento: cerrada es más nueva que abierta.
    const cerrada = { ...vieja, abierta: false };
    expect(ventanaVigente(cerrada, vieja)).toBe(cerrada);
    expect(ventanaVigente(vieja, cerrada)).toBe(cerrada);
    const sin = { aplica: false, abierta: true, vence_en: null };
    expect(ventanaVigente(sin, vieja)).toBe(sin);
  });
});
