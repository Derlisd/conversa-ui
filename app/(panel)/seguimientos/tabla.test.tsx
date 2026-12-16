// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }), usePathname: () => "/seguimientos", useSearchParams: () => new URLSearchParams() }));
vi.mock("./acciones", () => ({ cancelarSeguimientoAction: vi.fn(), registrarMarketingAction: vi.fn() }));

import { leerConsulta } from "@/lib/listado";
import { CONFIG_SEGUIMIENTOS, type FilaSeguimiento } from "@/lib/seguimiento";
import { TablaSeguimientos } from "./tabla";

afterEach(cleanup);

const fila = (o: Partial<FilaSeguimiento>): FilaSeguimiento => ({
  id: "s1", contacto_id: "k1", contacto: { nombre: "Ana", telefono: "+595 ••• ••1234" }, conversacion_id: "c1", motivo: "CARRITO", estado: "CERRADO",
  resultado: "SIN_VIA", intentos_hechos: 2, intentos_enviados: 0, proximo_en: null, creado_en: "2026-12-15T14:30:00.000Z", compra_codigo: null, ...o,
});

describe("TablaSeguimientos", () => {
  it("CF1 bug 3: «Enviados» muestra los que salieron, no los intentos hechos (omitidos incluidos)", () => {
    render(<TablaSeguimientos filas={[fila({})]} total={1} consulta={leerConsulta({}, CONFIG_SEGUIMIENTOS)} soloLectura />);
    const tabla = screen.getAllByRole("table")[0];
    const encabezados = within(tabla).getAllByRole("columnheader").map((c) => c.textContent?.trim());
    const col = encabezados.findIndex((t) => t?.startsWith("Enviados"));
    expect(col).toBeGreaterThanOrEqual(0);
    const celdas = within(within(tabla).getAllByRole("row")[1]).getAllByRole("cell");
    expect(celdas[col].textContent?.trim()).toBe("0");
  });
});
