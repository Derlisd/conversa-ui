import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("../acciones", () => ({ completarSinDato: vi.fn(), anularTarifa: vi.fn(), crearTarifa: vi.fn() }));
vi.mock("next/link", () => ({ default: ({ children, ...p }: { children: React.ReactNode }) => <a {...p}>{children}</a> }));

import { Faltantes } from "./faltantes";

const pagina = (items: Parameters<typeof Faltantes>[0]["pagina"]["items"], total = items.length, p = 1) => ({ items, total, pagina: p, tamanio: 10 });
const dib = (pg: ReturnType<typeof pagina>, q = "") => renderToStaticMarkup(<Faltantes pagina={pg} mes="2026-11" actual="2026-12" q={q} parametrosDeLista={[]} />);

describe("Faltantes", () => {
  it("dice qué falta, cuántos eventos y empresas, y si ya se puede completar", () => {
    const h = dib(pagina([{ tipo: "META", clave: "META_MARKETING", moneda: "USD", prefijo: "595", eventos: 40, empresas: 3, tiene_tarifa: false }, { tipo: "IA", clave: "openai/x", moneda: "USD", prefijo: null, eventos: 5, empresas: 1, tiene_tarifa: true }]));
    expect(h).toContain("Meta · marketing, destino +595");
    expect(h).toContain("Falta cargar la tarifa");
    expect(h).toContain("Hay tarifa: se puede completar");
    expect(h).toContain("Completar lo que está sin dato");
  });
  it("el estado va en la URL: el siguiente conserva mes y búsqueda; el mes en curso no se escribe", () => {
    const h = dib(pagina([{ tipo: "IA", clave: "a", moneda: "USD", prefijo: null, eventos: 1, empresas: 1, tiene_tarifa: false }], 25, 1), "gpt");
    expect(h).toContain("mes=2026-11");
    expect(h).toContain("fq=gpt");
    expect(h).toContain("fpagina=2");
    expect(h).toContain("Página 1 de 3");
  });
  it("sin nada pendiente lo dice", () => {
    expect(dib(pagina([]))).toContain("No hay nada sin dato por falta de tarifa");
    expect(dib(pagina([]), "zzz")).toContain("Nada coincide");
  });
});
