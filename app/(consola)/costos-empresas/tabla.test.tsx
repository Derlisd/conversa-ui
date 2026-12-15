import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("next/link", () => ({ default: ({ children, ...p }: { children: React.ReactNode }) => <a {...p}>{children}</a> }));

import { CONFIG_COSTOS_EMPRESAS, type FilaCostosEmpresa } from "@/lib/costos-operador";
import { leerConsulta } from "@/lib/listado";
import { TablaCostosEmpresas } from "./tabla";

const usd = (importe: string | null, sin_dato = 0) => ({ importe, moneda: "USD", sin_dato });
const fila = (o: Partial<FilaCostosEmpresa> = {}): FilaCostosEmpresa => ({
  tenant_id: "t1", nombre: "Acme", costo: [usd("3.80")], venta: [usd("3.80")], margen: usd("0"), clave_propia: false, clave_estado: null,
  usadas: 862, incluidas: 1000, extra_usadas: 0, alerta: null, sin_dato: 0, estimados: 0, ...o,
});
const dibujar = (filas: FilaCostosEmpresa[], q: Record<string, string> = {}) =>
  renderToStaticMarkup(<TablaCostosEmpresas filas={filas} consulta={leerConsulta(q, CONFIG_COSTOS_EMPRESAS)} total={filas.length} mes="2026-12" />);

describe("TablaCostosEmpresas", () => {
  it("un margen nulo dice «Sin dato», nunca cero", () => {
    const h = dibujar([fila({ margen: null, costo: [usd(null, 4)] })]);
    expect(h).toContain("Sin dato");
    expect(h).not.toMatch(/Margen[^<]*<\/[^>]+>\s*<[^>]+>\s*(US\$ )?0[,<]/);
  });
  it("un margen en cero se dice «Margen cero», no «Sin costo»", () => {
    const h = dibujar([fila({ margen: usd("0"), venta: [] })]);
    expect(h).toContain("Margen cero");
    expect(h).toContain("Sin venta");
  });
  it("un costo parcial dice cuántos faltan y lo estimado se marca", () => {
    const h = dibujar([fila({ costo: [usd("1.20", 3)], estimados: 2 })]);
    expect(h).toContain("US$ 1,20 + 3 sin dato");
    expect(h).toContain("(estimado)");
  });
  it("las monedas no se suman: cada una va aparte", () => {
    const h = dibujar([fila({ venta: [usd("2"), { importe: "45000", moneda: "PYG", sin_dato: 0 }] })]);
    expect(h).toContain("US$ 2,00 · Gs. 45.000");
  });
  it("cada empresa enlaza a su detalle del mes, y la alerta y la clave propia se dicen con palabras", () => {
    const h = dibujar([fila({ alerta: 100, clave_propia: true, clave_estado: "RECHAZADA" })]);
    expect(h).toContain('href="/empresas/t1/costos?mes=2026-12"');
    expect(h).toContain("Cupo agotado");
    expect(h).toContain("Clave rechazada");
  });
  it("sin tope de respuestas no inventa un porcentaje", () => {
    const h = dibujar([fila({ incluidas: null })]);
    expect(h).toContain("862");
    expect(h).not.toContain("NaN");
  });
  it("sin resultados con filtros ofrece limpiarlos; sin ellos dice que no hay empresas", () => {
    expect(dibujar([], { en_alerta: "true" })).toContain("Ninguna empresa coincide");
    expect(dibujar([])).toContain("Todavía no hay ninguna empresa");
  });
});
