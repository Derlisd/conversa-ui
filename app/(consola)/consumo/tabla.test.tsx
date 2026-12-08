import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("next/link", () => ({ default: ({ children, ...p }: { children: React.ReactNode }) => <a {...p}>{children}</a> }));

import { leerConsulta } from "@/lib/listado";
import { CONFIG_CONSUMO } from "./config";
import { TablaConsumo } from "./tabla";

const fila = (o: Partial<Parameters<typeof TablaConsumo>[0]["filas"][number]>) => ({ tenant_id: "t1", nombre: "Acme", slug: "acme", enviados_mes: 50, techo_mensual: 100, porcentaje_techo: 50, ...o });
const dibujar = (filas: ReturnType<typeof fila>[], q: Record<string, string> = {}) =>
  renderToStaticMarkup(<TablaConsumo filas={filas} consulta={leerConsulta(q, CONFIG_CONSUMO)} total={filas.length} />);

describe("TablaConsumo", () => {
  it("dibuja una fila por empresa con su barra, y un enlace por empresa a su ficha", () => {
    const h = dibujar([fila({}), fila({ tenant_id: "t2", nombre: "Beta", slug: "beta", techo_mensual: null, porcentaje_techo: null })]);
    expect(h).toContain("Consumo del techo mensual de Acme");
    expect(h).toContain("Sin techo");
    expect(h).toContain('href="/consumo?empresa=t1"');
    expect(h).toContain('href="/consumo?empresa=t2"');
  });
  it("una empresa pasada del techo llena la barra al 100 % pero dice su porcentaje real", () => {
    const h = dibujar([fila({ enviados_mes: 250, porcentaje_techo: 250 })]);
    expect(h).toContain('aria-valuenow="100"');
    expect(h).toContain('aria-valuetext="250%"');
    expect(h).toContain('data-nivel="alta"');
  });
  it("sin resultados con una búsqueda activa ofrece limpiarla; sin búsqueda dice que no hay empresas", () => {
    expect(dibujar([], { q: "zzz" })).toContain("Ninguna empresa coincide");
    expect(dibujar([])).toContain("Todavía no hay ninguna empresa");
  });
});
