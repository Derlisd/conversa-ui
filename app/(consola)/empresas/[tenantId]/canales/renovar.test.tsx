// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./acciones", () => ({ renovarCredenciales: vi.fn() }));

import { RenovarCredenciales } from "./renovar";
import { CAMPOS, type Proveedor } from "./campos";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let contenedor: HTMLElement;
let raiz: Root;

beforeEach(() => {
  contenedor = document.createElement("div");
  document.body.append(contenedor);
  raiz = createRoot(contenedor);
});
afterEach(() => {
  act(() => raiz.unmount());
  contenedor.remove();
});

const pintar = (proveedor: Proveedor) => act(() => raiz.render(<RenovarCredenciales tenantId="t" canalId="c" proveedor={proveedor} />));

describe("RenovarCredenciales", () => {
  it("Meta: dice que se comprueba antes de guardar y el App secret puede quedar vacío", () => {
    pintar("META_CLOUD");
    expect(contenedor.textContent).toContain("le preguntamos a Meta");
    expect(contenedor.querySelector<HTMLInputElement>("[name=cred_access_token]")!.required).toBe(true);
    expect(contenedor.querySelector<HTMLInputElement>("[name=cred_app_secret]")!.required).toBe(false);
    expect(contenedor.textContent).toContain("Dejalo vacío para conservar el actual.");
  });

  it.each(["META_INSTAGRAM", "META_MESSENGER"] as const)("%s: pide solo el token y avisa que cambia los dos canales de la página", (proveedor) => {
    pintar(proveedor);
    expect([...contenedor.querySelectorAll<HTMLInputElement>("[name^=cred_]")].map((i) => i.name)).toEqual(["cred_access_token"]);
    expect(contenedor.textContent).toContain("para esta página");
    expect(contenedor.textContent).toContain("Instagram y Messenger");
    expect(contenedor.textContent).not.toContain("número");
  });

  it.each((Object.keys(CAMPOS) as Proveedor[]).filter((p) => !p.startsWith("META_")))("%s: pide todos los campos", (proveedor) => {
    pintar(proveedor);
    expect(contenedor.textContent).not.toContain("Meta");
    expect([...contenedor.querySelectorAll<HTMLInputElement>("[name^=cred_]")].every((i) => i.required)).toBe(true);
  });
});
