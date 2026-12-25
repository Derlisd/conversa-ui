// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { atajoDe, ATAJOS, crearRafaga } from "./atajos";

afterEach(() => void (document.body.innerHTML = ""));

const tecla = (key: string, init: KeyboardEventInit = {}, html = "", selector = "[data-foco]") => {
  document.body.innerHTML = html;
  const destino = document.querySelector(selector) ?? document.body;
  let leido: ReturnType<typeof atajoDe> = null;
  window.addEventListener("keydown", (e) => (leido = atajoDe(e)), { once: true });
  destino.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init }));
  return leido;
};

describe("atajoDe", () => {
  it.each([
    ["j", "siguiente"],
    ["k", "anterior"],
    ["Enter", "abrir"],
    ["r", "responder"],
    ["n", "nota"],
    ["/", "rapida"],
    ["e", "resolver"],
    ["a", "asignar"],
    ["p", "posponer"],
    ["?", "ayuda"],
    ["x", null],
    ["Tab", null],
  ])("%s es %s", (k, atajo) => expect(tecla(k)).toBe(atajo));

  it("vale con el bloqueo de mayúsculas y donde «/» o «?» llevan Mayús; una letra con Mayús, no", () => {
    expect(tecla("J")).toBe("siguiente");
    expect(tecla("/", { shiftKey: true })).toBe("rapida");
    expect(tecla("?", { shiftKey: true })).toBe("ayuda");
    expect(tecla("E", { shiftKey: true })).toBeNull();
  });

  it.each([
    ["ctrlKey", ""],
    ["metaKey", ""],
    ["ctrlKey", "<textarea data-foco></textarea>"],
    ["ctrlKey", '<div role="dialog"><input data-foco></div>'],
  ] as const)("%s+K abre la paleta siempre (%s)", (modificador, html) => {
    expect(tecla("k", { [modificador]: true }, html)).toBe("paleta");
    expect(tecla("K", { [modificador]: true }, html)).toBe("paleta");
  });

  it("Ctrl+K también con un teclado de otro alfabeto, sin confundir una letra corrida de lugar", () => {
    expect(tecla("л", { ctrlKey: true, code: "KeyK" })).toBe("paleta");
    expect(tecla("t", { ctrlKey: true, code: "KeyK" })).toBeNull();
  });

  it("Ctrl+J o ⌘+J pide una sugerencia también mientras se escribe, pero no con algo abierto encima ni repetida", () => {
    expect(tecla("j", { ctrlKey: true }, "<textarea data-foco></textarea>")).toBe("sugerir");
    expect(tecla("J", { metaKey: true })).toBe("sugerir");
    expect(tecla("о", { ctrlKey: true, code: "KeyJ" })).toBe("sugerir");
    expect(tecla("j", { ctrlKey: true }, '<div role="dialog"><input data-foco></div>')).toBeNull();
    expect(tecla("j", { ctrlKey: true, repeat: true })).toBeNull();
    expect(tecla("j", { ctrlKey: true, shiftKey: true })).toBeNull();
  });

  it.each([
    "<input data-foco>",
    "<textarea data-foco></textarea>",
    "<select data-foco></select>",
    '<div contenteditable="true"><b data-foco></b></div>',
    '<div role="dialog"></div>',
    '<div role="alertdialog"></div>',
    '<div role="menu"></div>',
  ])("escribiendo o con algo abierto encima no hace nada: %s", (html) => {
    for (const { tecla: k } of ATAJOS) if (k.length === 1) expect(tecla(k, {}, html), k).toBeNull();
    expect(tecla("Enter", {}, html)).toBeNull();
  });

  it("con Ctrl, Alt o Meta, en composición, o si otro ya atendió la tecla, tampoco", () => {
    for (const m of ["ctrlKey", "altKey", "metaKey"]) expect(tecla("e", { [m]: true })).toBeNull();
    expect(tecla("k", { ctrlKey: true, altKey: true })).toBeNull();
    expect(tecla("e", { isComposing: true })).toBeNull();
    const atendida = new KeyboardEvent("keydown", { key: "e", cancelable: true });
    atendida.preventDefault();
    expect(atajoDe(atendida)).toBeNull();
  });

  it("con la tecla apretada solo se sigue moviendo", () => {
    expect(tecla("j", { repeat: true })).toBe("siguiente");
    expect(tecla("e", { repeat: true })).toBeNull();
  });

  it("Enter sobre un botón o un enlace es de ese botón", () => {
    expect(tecla("Enter", {}, "<button data-foco></button>")).toBeNull();
    expect(tecla("Enter", {}, '<a href="#" data-foco></a>')).toBeNull();
    expect(tecla("r", {}, "<button data-foco></button>")).toBe("responder");
  });
});

it("«j j j» a propósito después de que el campo se fue solo se mueve por la lista; escribir una palabra sigue sin ser atajo", () => {
  const rafaga = crearRafaga();
  const campo = document.body.appendChild(document.createElement("textarea"));
  const tecla = (key: string, en: Element) => {
    const e = new KeyboardEvent("keydown", { key, bubbles: true });
    Object.defineProperty(e, "target", { value: en });
    return rafaga.sigue(e);
  };
  tecla("a", campo);
  expect([..."arriba"].map((k) => tecla(k, document.body))).toEqual(Array(6).fill(true));
  expect(["j", "j", "j"].map((k) => tecla(k, document.body))).toEqual([true, false, false]);
  tecla("a", campo);
  expect(["k", "k"].map((k) => tecla(k, document.body))).toEqual([true, false]);
  campo.remove();
});
