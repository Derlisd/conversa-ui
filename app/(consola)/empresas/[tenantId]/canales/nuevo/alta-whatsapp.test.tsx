// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ altaWhatsapp: vi.fn() }));
vi.mock("../acciones", () => ({ altaWhatsapp: mocks.altaWhatsapp }));
vi.mock("next/link", () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));

import { AltaWhatsapp } from "./alta-whatsapp";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let contenedor: HTMLElement;
let raiz: Root;

async function montar(estadoInicial?: unknown) {
  mocks.altaWhatsapp.mockReset();
  if (estadoInicial) {
    // La acción se invoca al enviar; el envío devuelve el estado inicial pedido.
    mocks.altaWhatsapp.mockResolvedValue(estadoInicial);
  }
  await act(async () => raiz.render(<AltaWhatsapp tenantId="t1" />));
  if (estadoInicial) {
    // Los campos son `required`: sin valores el navegador (y jsdom) no deja enviar.
    for (const n of ["waba_id", "phone_number_id", "access_token"]) contenedor.querySelector<HTMLInputElement>(`input[name="${n}"]`)!.value = "1";
    await act(async () => {
      contenedor.querySelector<HTMLButtonElement>("button[type=submit]")!.click();
    });
  }
}

beforeEach(() => {
  contenedor = document.createElement("div");
  document.body.append(contenedor);
  raiz = createRoot(contenedor);
});
afterEach(() => {
  act(() => raiz.unmount());
  contenedor.remove();
});

describe("AltaWhatsapp", () => {
  it("muestra los tres campos y el token como contraseña", async () => {
    await montar();
    expect(contenedor.querySelector<HTMLInputElement>('input[name="waba_id"]')).not.toBeNull();
    expect(contenedor.querySelector<HTMLInputElement>('input[name="phone_number_id"]')).not.toBeNull();
    expect(contenedor.querySelector<HTMLInputElement>('input[name="access_token"]')?.type).toBe("password");
    expect(contenedor.querySelector<HTMLInputElement>('input[name="tenant_id"]')?.value).toBe("t1");
  });

  it("con hecho muestra el teléfono, el resultado y los avisos", async () => {
    await montar({
      hecho: { telefono: "+595981000000", nombre_verificado: "Tienda Uno", resultado: "REACTIVADO", avisos: ["Aviso A", "Aviso B"] },
    });
    const t = contenedor.textContent ?? "";
    expect(t).toContain("Conectado: +595981000000");
    expect(t).toContain("Tienda Uno");
    expect(t).toContain("(reactivado)");
    expect([...contenedor.querySelectorAll("li")].map((l) => l.textContent)).toEqual(["Aviso A", "Aviso B"]);
    expect(contenedor.querySelector("a")?.getAttribute("href")).toBe("/empresas/t1/canales");
  });

  it("ACTUALIZADO dice que ya estaba conectado", async () => {
    await montar({ hecho: { telefono: "+1", nombre_verificado: null, resultado: "ACTUALIZADO", avisos: [] } });
    expect(contenedor.textContent).toContain("(ya estaba conectado; se actualizó)");
    expect(contenedor.querySelector("li")).toBeNull();
  });

  it("un error se dice en un alert y conserva los ids escritos", async () => {
    await montar({ error: "Meta no respondió.", campo: "access_token", valores: { waba_id: "11", phone_number_id: "22" } });
    expect(contenedor.querySelector('[role="alert"]')?.textContent).toContain("Meta no respondió.");
    expect(contenedor.querySelector<HTMLInputElement>('input[name="waba_id"]')?.defaultValue).toBe("11");
    expect(contenedor.querySelector<HTMLInputElement>('input[name="access_token"]')?.value).toBe("");
  });
});
