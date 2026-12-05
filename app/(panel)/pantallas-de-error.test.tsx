import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import ErrorPanel from "./error";
import NoEncontrado from "./not-found";

describe("la red de error del panel", () => {
  it("error.tsx avisa con role=alert, no dice 'vacío' y ofrece reintentar, sin mostrar el mensaje del error", () => {
    const html = renderToStaticMarkup(<ErrorPanel error={Object.assign(new Error("ECONNREFUSED http://interno:3100/x"), { digest: "d" })} reset={() => {}} />);
    expect(html).toContain('role="alert"');
    expect(html).toContain("Probar de nuevo");
    expect(html).toContain("NO significa que no tengas nada");
    expect(html).not.toContain("ECONNREFUSED");
  });
  it("not-found.tsx dice que no existe y vuelve al panel", () => {
    const html = renderToStaticMarkup(<NoEncontrado />);
    expect(html).toContain("No encontramos eso");
    expect(html).toContain('href="/mi-empresa"');
  });
});
