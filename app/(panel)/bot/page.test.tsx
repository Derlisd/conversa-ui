import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ leerMiBot: vi.fn(), leerPlantillasDelBot: vi.fn() }));

vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("next/navigation", () => ({ unstable_rethrow: () => {}, redirect: vi.fn() }));
vi.mock("@/lib/panel", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/panel")>()), leerMiBot: mocks.leerMiBot, leerPlantillasDelBot: mocks.leerPlantillasDelBot }));
vi.mock("./acciones", () => ({ guardarBotAction: vi.fn(), MAX_INFORMACION: 8000, MAX_INSTRUCCIONES: 2000 }));
vi.mock("@/componentes/boton-envio", () => ({ BotonEnvio: ({ children }: { children: unknown }) => <button>{children as string}</button> }));

import Bot from "./page";

const BOT = { activo: true, rubro: "OTRO", instrucciones: "", informacion: "", herramientas: [], herramientas_disponibles: [], erp_vinculado: false, horario: {} };
const render = async () => renderToStaticMarkup(await Bot());

beforeEach(() => {
  vi.clearAllMocks();
  mocks.leerMiBot.mockResolvedValue(BOT);
});

describe("pantalla Bot", () => {
  it("si fallan las plantillas, la pantalla se muestra y «Usar plantilla» queda deshabilitado", async () => {
    mocks.leerPlantillasDelBot.mockRejectedValue(new Error("500"));
    const html = await render();
    expect(html).toContain("Usar plantilla");
    expect(html).toMatch(/<button[^>]*disabled[^>]*>\s*Usar plantilla/);
  });
  it("sin días cargados avisa que el bot considera que siempre hay alguien", async () => {
    mocks.leerPlantillasDelBot.mockResolvedValue({});
    expect(await render()).toContain("Sin días cargados, el bot considera que siempre hay alguien del equipo.");
  });
  it("un día con dos tramos muestra los dos pares de horas", async () => {
    mocks.leerPlantillasDelBot.mockResolvedValue({});
    mocks.leerMiBot.mockResolvedValue({ ...BOT, horario: { lun: [{ desde: "08:00", hasta: "12:00" }, { desde: "14:00", hasta: "18:00" }] } });
    const html = await render();
    expect(html).toContain('value="14:00"');
    expect(html).toContain('value="18:00"');
    expect(html).not.toContain("Sin días cargados");
  });
});
