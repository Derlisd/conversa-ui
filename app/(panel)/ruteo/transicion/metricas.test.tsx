import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Metricas } from "@/lib/ruteo-tipos";
import { MetricasDeTransicion } from "./metricas";

const dia = (d: string, n: number) => ({ dia: d, vinculoId: "v", vendedorNombre: "A", con_codigo: n, ya_clientes: 0, nuevos: n, enlace_descartado: 0 });
const metricas = (dias: Metricas["dias"]): Metricas => ({ desde: "2026-12-01T03:00:00.000Z", hasta: "2026-12-08T03:00:00.000Z", dias, cartera: null });

describe("gráfico de la transición", () => {
  it("con un solo día la barra no ocupa todo el ancho: tiene tope de ancho, número y fecha", () => {
    const html = renderToStaticMarkup(<MetricasDeTransicion metricas={metricas([dia("2026-12-08", 3)])} />);
    expect(html).toContain("max-w-12");
    expect(html).toMatch(/tabular-nums[^>]*>3</);
    expect(html).toContain("08/12");
  });
});
