import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("./acciones", () => ({ generarEnlaceAction: vi.fn() }));

import { EnlaceUnaVez, GenerarEnlace } from "./enlace";

const sinEtiquetas = (h: string) => h.replace(/<[^>]*>/g, "");

describe("GenerarEnlace", () => {
  const h = renderToStaticMarkup(<GenerarEnlace tenantId="t1" usuarioId="u1" email="ana@cliente.example" />);

  it("empieza con el botón y SIN ningún enlace en pantalla", () => {
    expect(sinEtiquetas(h)).toContain("Generar enlace de ingreso");
    expect(h).not.toContain("<code");
  });
  it("el nombre accesible del botón distingue a cada administrador", () => {
    expect(sinEtiquetas(h)).toContain("(ana@cliente.example)");
  });
});

describe("EnlaceUnaVez", () => {
  const h = renderToStaticMarkup(<EnlaceUnaVez url="https://bandeja.example/login?t=inventado" email="ana@cliente.example" alOcultar={() => {}} />);
  it("dice que es de un solo uso y que se mande por un canal privado", () => {
    expect(sinEtiquetas(h)).toContain("Es de un solo uso. Mandáselo por un canal privado.");
  });
  it("muestra el enlace y ofrece copiarlo y ocultarlo", () => {
    expect(h).toContain("https://bandeja.example/login?t=inventado");
    expect(sinEtiquetas(h)).toContain("Copiar");
    expect(sinEtiquetas(h)).toContain("Ya lo mandé");
  });
});
