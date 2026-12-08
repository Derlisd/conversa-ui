// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Lo que el panel del verify token hace con el valor, probado ACÁ con un valor INVENTADO y no en
 * el e2e (donde el valor es real y un fallo con él en pantalla lo escribiría en `test-results/`).
 */

const mocks = vi.hoisted(() => ({ leerVerifyToken: vi.fn() }));
vi.mock("./acciones", () => ({ leerVerifyToken: mocks.leerVerifyToken }));

import { VerifyToken } from "./verify-token";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const INVENTADO = "verify-inventado-1234";
let contenedor: HTMLElement;
let raiz: Root;
const boton = (nombre: string) => [...contenedor.querySelectorAll("button")].find((b) => b.textContent === nombre);

async function pedir() {
  await act(async () => boton("Mostrar verify token")!.click());
}

beforeEach(() => {
  mocks.leerVerifyToken.mockReset();
  contenedor = document.createElement("div");
  document.body.append(contenedor);
  raiz = createRoot(contenedor);
  act(() => raiz.render(<VerifyToken tenantId="t" canalId="c" />));
});
afterEach(() => {
  act(() => raiz.unmount());
  contenedor.remove();
  vi.restoreAllMocks();
});

describe("VerifyToken", () => {
  it("al montarse NO pide el token ni lo muestra: cada lectura es una fila de auditoría", () => {
    expect(mocks.leerVerifyToken).not.toHaveBeenCalled();
    expect(contenedor.querySelector("code")).toBeNull();
    expect(boton("Mostrar verify token")).toBeDefined();
    expect(contenedor.textContent).toContain("queda registrado en la auditoría");
  });

  it("al pedirlo lo muestra, y Ocultar lo saca del DOM", async () => {
    mocks.leerVerifyToken.mockResolvedValue({ token: INVENTADO });
    await pedir();
    expect(mocks.leerVerifyToken).toHaveBeenCalledTimes(1);
    expect(contenedor.querySelector("code")?.textContent).toBe(INVENTADO);
    await act(async () => boton("Ocultar")!.click());
    expect(contenedor.innerHTML.includes(INVENTADO)).toBe(false);
    expect(boton("Mostrar verify token")).toBeDefined();
  });

  it("pedirlo otra vez después de ocultarlo lo vuelve a mostrar (otra lectura)", async () => {
    // Una Server Action devuelve un objeto NUEVO por cada respuesta: el mock también (no el mismo objeto).
    mocks.leerVerifyToken.mockImplementation(async () => ({ token: INVENTADO }));
    await pedir();
    await act(async () => boton("Ocultar")!.click());
    await pedir();
    expect(mocks.leerVerifyToken).toHaveBeenCalledTimes(2);
    expect(contenedor.querySelector("code")?.textContent).toBe(INVENTADO);
  });

  it("Copiar lo manda al portapapeles y lo dice; si falla, no dice 'Copiado'", async () => {
    mocks.leerVerifyToken.mockResolvedValue({ token: INVENTADO });
    await pedir();
    const escribir = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText: escribir }, configurable: true });
    await act(async () => boton("Copiar")!.click());
    expect(escribir).toHaveBeenCalledWith(INVENTADO);
    expect(contenedor.textContent).toContain("Copiado");

    Object.defineProperty(navigator, "clipboard", { value: { writeText: vi.fn().mockRejectedValue(new Error("x")) }, configurable: true });
    await act(async () => boton("Copiado")!.click()); // el botón ya dice «Copiado»
    expect(contenedor.textContent).not.toContain("Copiado");
    expect(contenedor.textContent).toContain("copialo a mano");
  });

  it("un error se dice y no inventa un token", async () => {
    mocks.leerVerifyToken.mockResolvedValue({ error: "No pudimos leer el verify token ahora. Probá de nuevo en un momento." });
    await pedir();
    expect(contenedor.querySelector('[role="alert"]')?.textContent).toContain("No pudimos leer");
    expect(contenedor.querySelector("code")).toBeNull();
  });

  it("un canal sin verify token (null) lo dice en vez de mostrar un hueco", async () => {
    mocks.leerVerifyToken.mockResolvedValue({ token: null });
    await pedir();
    expect(contenedor.textContent).toContain("Este canal no tiene verify token.");
    expect(contenedor.querySelector("code")).toBeNull();
  });
});
