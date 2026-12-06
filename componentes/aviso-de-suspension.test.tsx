import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AvisoDeSuspension } from "./aviso-de-suspension";

const render = (estado: "ACTIVO" | "SUSPENDIDO") => renderToStaticMarkup(<AvisoDeSuspension empresa={{ estado }} />);

describe("AvisoDeSuspension", () => {
  it("una empresa suspendida lo dice, en un role=status, sin prometer un contacto", () => {
    const html = render("SUSPENDIDO");
    expect(html).toContain('role="status"');
    expect(html).toContain("Tu empresa está suspendida.");
    expect(html).toContain("tus llaves de API no funcionan");
    expect(html).toContain("sólo podés ver esta pantalla");
    expect(html).not.toMatch(/escribinos|contactanos|@/i);
  });
  it("una activa no dice nada", () => {
    expect(render("ACTIVO")).toBe("");
  });
});
