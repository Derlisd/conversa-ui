// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ paginaDeRedes: vi.fn() }));
vi.mock("../acciones", () => ({ paginaDeRedes: mocks.paginaDeRedes }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("next/link", () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));

import { ConectarRedes } from "./conectar-redes";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let contenedor: HTMLElement;
let raiz: Root;

const ENCONTRADO = {
  pagina: { id: "900", nombre: "Tienda Demo" },
  instagram: { id: "178", usuario: "tienda.demo" },
  permisos_faltan_instagram: [] as string[],
  instagram_anterior: null,
  conectados: { messenger: false, instagram: false },
  avisos: [],
};

beforeEach(async () => {
  mocks.paginaDeRedes.mockReset();
  contenedor = document.createElement("div");
  document.body.append(contenedor);
  raiz = createRoot(contenedor);
  await act(async () => raiz.render(<ConectarRedes tenantId="t1" nombreEmpresa="Tienda" slug="tienda" ruc={null} />));
});
afterEach(() => {
  act(() => raiz.unmount());
  contenedor.remove();
});

const campo = (nombre: string) => contenedor.querySelector<HTMLInputElement>(`input[name="${nombre}"]`)!;
/** React sigue el valor de un input controlado: hay que escribirlo con el setter nativo y avisar. */
function escribir(nombre: string, valor: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(campo(nombre), valor);
    campo(nombre).dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function enviar(respuesta: unknown) {
  mocks.paginaDeRedes.mockResolvedValue(respuesta);
  await act(async () => {
    contenedor.querySelector<HTMLButtonElement>("button[type=submit]")!.click();
  });
}
async function comprobar(extra: Partial<typeof ENCONTRADO> | object = {}) {
  escribir("pagina_id", "900");
  escribir("access_token", "token-inventado");
  await enviar({ encontrado: { ...ENCONTRADO, ...extra } });
}
const casillas = () => [...contenedor.querySelectorAll<HTMLInputElement>('input[name="canales"]')].map((c) => [c.value, c.checked, c.disabled]);

describe("ConectarRedes", () => {
  it("pide la página y el token como contraseña, y explica que primero se comprueba", () => {
    expect(campo("access_token").type).toBe("password");
    expect(campo("paso").value).toBe("comprobar");
    expect(casillas()).toEqual([]);
  });

  it("con la página encontrada deja elegir los dos, conserva el token y aconseja apagar las respuestas automáticas", async () => {
    await comprobar();
    expect(contenedor.textContent).toContain("Tienda Demo");
    expect(contenedor.textContent).toContain("@tienda.demo");
    expect(casillas()).toEqual([["MESSENGER", true, false], ["INSTAGRAM", true, false]]);
    expect(campo("access_token").value).toBe("token-inventado");
    expect(campo("paso").value).toBe("conectar");
    expect(contenedor.textContent).toContain("respuestas automáticas");
  });

  it("si cambia el token, hay que volver a comprobar", async () => {
    await comprobar();
    escribir("access_token", "otro");
    expect(casillas()).toEqual([]);
    expect(campo("paso").value).toBe("comprobar");
  });

  it("si se cambia la página mientras se comprueba, lo comprobado se descarta: no se conecta otra que la mostrada", async () => {
    escribir("pagina_id", "900");
    escribir("access_token", "token-inventado");
    let responder!: (v: unknown) => void;
    mocks.paginaDeRedes.mockReturnValue(new Promise((ok) => (responder = ok)));
    await act(async () => contenedor.querySelector<HTMLButtonElement>("button[type=submit]")!.click());
    escribir("pagina_id", "901");
    await act(async () => responder({ encontrado: ENCONTRADO }));
    expect(casillas()).toEqual([]);
    expect(campo("paso").value).toBe("comprobar");
    await enviar({ encontrado: { ...ENCONTRADO, pagina: { id: "901", nombre: "Otra" } } });
    expect(campo("paso").value).toBe("conectar");
  });

  it("si la página cambió de Instagram, avisa antes de conectar que el canal viejo se da de baja", async () => {
    await comprobar({ instagram_anterior: { identificador: "@vieja" } });
    expect(contenedor.textContent).toContain("@vieja");
    expect(contenedor.textContent).toContain("se da de baja");
  });

  it("si el Instagram solo se desvinculó, dice que su canal queda sin renovar", async () => {
    await comprobar({ instagram: null, instagram_anterior: { identificador: "@vieja" } });
    expect(contenedor.textContent).toContain("El canal de @vieja queda sin renovar");
    expect(contenedor.textContent).not.toContain("se da de baja");
  });

  it("sin Instagram vinculado lo dice y explica cómo vincularlo", async () => {
    await comprobar({ instagram: null });
    expect(casillas()).toEqual([["MESSENGER", true, false], ["INSTAGRAM", false, true]]);
    expect(contenedor.textContent).toContain("no tiene una cuenta de Instagram vinculada");
    expect(contenedor.textContent).toContain("Cuentas vinculadas");
  });

  it("sin permisos de Instagram los nombra, sin afirmar que no está vinculado", async () => {
    await comprobar({ instagram: null, permisos_faltan_instagram: ["instagram_manage_messages"] });
    expect(contenedor.textContent).toContain("instagram_manage_messages");
    expect(contenedor.textContent).not.toContain("no tiene una cuenta de Instagram vinculada");
  });

  it("al conectar dice qué quedó conectado y borra el token", async () => {
    await comprobar();
    await enviar({ hecho: { canales: [{ proveedor: "META_INSTAGRAM", identificador: "@tienda.demo", resultado: "CREADO" }], avisos: ["Aviso A"] } });
    expect(contenedor.textContent).toContain("Instagram: @tienda.demo");
    expect(contenedor.textContent).toContain("Aviso A");
    expect(contenedor.textContent).toContain("respuestas automáticas");
    expect(contenedor.querySelector('input[name="access_token"]')).toBeNull();
  });
});
