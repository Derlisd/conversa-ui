import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const apiFetch = vi.hoisted(() => vi.fn());
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("next/navigation", () => ({ redirect: vi.fn(), useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/api", async (original) => ({ ...(await original<typeof import("@/lib/api")>()), apiFetch }));
vi.mock("../../pantalla-de-la-persona", () => ({ PantallaDeLaPersona: ({ children }: { children: ReactNode }) => children }));
vi.mock("./pantalla", () => ({ PantallaGuia: () => null }));

import Pagina from "./page";

describe("página de la guía de venta", () => {
  it("lee la guía y enlaza de vuelta al bot", async () => {
    apiFetch.mockResolvedValue({});
    const html = renderToStaticMarkup(await Pagina());
    expect(apiFetch).toHaveBeenCalledWith("/panel/bot/guia");
    expect(html).toContain('href="/bot"');
    expect(html).toContain("Guía de venta");
  });
});
