// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Resultado } from "./resultado";

/**
 * Lo que la pantalla hace con la contraseña generada, probado ACÁ y no en el
 * e2e: en el e2e el valor es real, y Playwright fotografía la pantalla al
 * terminar un test fallado (`error-context.md`), así que cualquier fallo con la
 * contraseña a la vista la escribiría en disco. Acá la contraseña es inventada.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const INVENTADA = "contrasena-inventada-1";
const nueva = { email: "ana@ejemplo.com", rol: "ADMIN", rolPedido: "ADMIN", creada: true, passwordGenerada: INVENTADA };

let contenedor: HTMLElement;
let raiz: Root;

function dibujar(r: Parameters<typeof Resultado>[0]["r"], oculta = false, alOcultar = () => {}) {
  act(() => raiz.render(<Resultado r={r} oculta={oculta} alOcultar={alOcultar} />));
}
const boton = (nombre: string) => [...contenedor.querySelectorAll("button")].find((b) => b.textContent === nombre);

beforeEach(() => {
  contenedor = document.createElement("div");
  document.body.append(contenedor);
  raiz = createRoot(contenedor);
});
afterEach(() => {
  act(() => raiz.unmount());
  contenedor.remove();
  vi.restoreAllMocks();
});

describe("Resultado: persona nueva", () => {
  it("muestra la contraseña una vez, con la advertencia de que no se vuelve a ver", () => {
    dibujar(nueva);
    expect(contenedor.querySelector("code")?.textContent).toBe(INVENTADA);
    expect(contenedor.textContent).toContain("única vez");
    expect(contenedor.textContent).toContain("no se va a poder volver a ver");
  });

  it("Copiar la manda al portapapeles y lo dice", async () => {
    const escribir = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText: escribir }, configurable: true });
    dibujar(nueva);
    await act(async () => boton("Copiar")!.click());
    expect(escribir).toHaveBeenCalledWith(INVENTADA);
    expect(contenedor.textContent).toContain("Copiado");
  });

  it("si el portapapeles falla, no dice 'Copiada': pide copiarla a mano", async () => {
    Object.defineProperty(navigator, "clipboard", { value: { writeText: vi.fn().mockRejectedValue(new Error("x")) }, configurable: true });
    dibujar(nueva);
    await act(async () => boton("Copiar")!.click());
    expect(contenedor.textContent).not.toContain("Copiado");
    expect(contenedor.textContent).toContain("copialo a mano");
  });

  it("'Ya la guardé' avisa a quien la guarda, y con `oculta` la contraseña ya no está en el DOM", () => {
    const alOcultar = vi.fn();
    dibujar(nueva, false, alOcultar);
    act(() => boton("Ya la guardé")!.click());
    expect(alOcultar).toHaveBeenCalledTimes(1);

    dibujar(nueva, true);
    expect(contenedor.innerHTML.includes(INVENTADA)).toBe(false);
    expect(contenedor.querySelector("code")).toBeNull();
    expect(contenedor.textContent).toContain("ya se mostró y no se puede volver a ver");
  });
});

describe("Resultado: persona que ya existía", () => {
  const existente = { email: "ana@ejemplo.com", rol: "ADMIN", rolPedido: "AGENTE", creada: false };

  it("muestra el rol que QUEDÓ, avisa que el pedido no se aplicó y no inventa un lugar para la contraseña", () => {
    dibujar(existente);
    const texto = contenedor.textContent ?? "";
    expect(texto).toContain("ya existía");
    expect(texto).toContain("con el rol ADMIN");
    expect(texto).toContain("Pediste AGENTE, pero ya tenía ADMIN");
    expect(texto).toContain("Cambiar rol");
    expect(contenedor.querySelector("code")).toBeNull();
    expect(boton("Copiar")).toBeUndefined();
  });

  it("si el rol coincide con el pedido, no avisa de nada que no pasó", () => {
    dibujar({ ...existente, rolPedido: "ADMIN" });
    expect(contenedor.textContent).not.toContain("Pediste");
  });
});

describe("Resultado: persona bloqueada que vuelve a entrar", () => {
  it("muestra la contraseña nueva (una vez) aunque no sea una persona creada", () => {
    dibujar({ email: "ana@ejemplo.com", rol: "AGENTE", rolPedido: "AGENTE", creada: false, reactivada: true, passwordGenerada: INVENTADA });
    const texto = contenedor.textContent ?? "";
    expect(texto).toContain("Persona reactivada");
    expect(texto).toContain("Estaba bloqueada");
    expect(contenedor.querySelector("code")?.textContent).toBe(INVENTADA);
  });
});
