import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("./acciones", () => ({ elegirEmpresa: vi.fn() }));
const { ElegirEmpresa } = await import("./elegir-empresa");

describe("ElegirEmpresa", () => {
  it("una empresa suspendida se ofrece, y dice que está suspendida antes de elegirla (deuda 33)", () => {
    const html = renderToStaticMarkup(
      <ElegirEmpresa
        tokenSeleccion="t"
        empresas={[
          { tenant_id: "a", nombre: "Activa SA", slug: "a", rol: "ADMIN", estado: "ACTIVO" },
          { tenant_id: "s", nombre: "Parada SA", slug: "s", rol: "ADMIN", estado: "SUSPENDIDO" },
        ]}
      />,
    );
    // El rol viaja para elegir destino (quien autoriza es la API).
    expect(html).toContain('type="hidden" name="rol_a" value="ADMIN"');
    const botones = html.split("<button").slice(1);
    expect(botones).toHaveLength(2);
    expect(botones[0]).toContain("Activa SA");
    expect(botones[0]).not.toContain("Suspendida");
    expect(botones[1]).toContain("Parada SA");
    expect(botones[1]).toContain("ADMIN · Suspendida");
  });
});
