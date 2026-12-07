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

describe("RenovarCredenciales: ayuda del alta guiada", () => {
  it("aparece para META_CLOUD y manda a repetir el alta guiada", () => {
    pintar("META_CLOUD");
    const ayuda = contenedor.querySelector('[data-testid="ayuda-alta-guiada"]');
    expect(ayuda?.textContent).toContain("repetí el alta guiada con los mismos ids");
    expect(ayuda?.textContent).toContain("App secret");
  });

  it.each(Object.keys(CAMPOS).filter((p) => p !== "META_CLOUD") as Proveedor[])("no aparece para %s", (proveedor) => {
    pintar(proveedor);
    expect(contenedor.querySelector('[data-testid="ayuda-alta-guiada"]')).toBeNull();
  });
});
