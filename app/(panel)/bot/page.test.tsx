import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ leerMiBot: vi.fn(), leerPlantillasDelBot: vi.fn() }));

vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("next/navigation", () => ({ unstable_rethrow: () => {}, redirect: vi.fn() }));
vi.mock("@/lib/panel", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/panel")>()), leerMiBot: mocks.leerMiBot, leerPlantillasDelBot: mocks.leerPlantillasDelBot }));
vi.mock("./acciones", () => ({ guardarBotAction: vi.fn() }));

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
  it("muestra el tope de pedidos por cliente con su ayuda; sin el campo en la respuesta toma 3", async () => {
    mocks.leerPlantillasDelBot.mockResolvedValue({});
    let html = await render();
    expect(html).toContain("Pedidos por cliente en 24 horas");
    expect(html).toContain("el bot lo pasa con una persona.");
    expect(html).toMatch(/<input[^>]*name="max_pedidos_24h"[^>]*value="3"/);
    mocks.leerMiBot.mockResolvedValue({ ...BOT, max_pedidos_24h: 7 });
    html = await render();
    expect(html).toMatch(/<input[^>]*name="max_pedidos_24h"[^>]*value="7"/);
  });
  it("muestra «Datos que pide al cliente» con sus valores y los campos ocultos; sin el campo en la respuesta no los envía", async () => {
    mocks.leerPlantillasDelBot.mockResolvedValue({});
    mocks.leerMiBot.mockResolvedValue({ ...BOT, datos_cliente: { cedula: true, factura: "preguntar", ubicacion: "pedir" } });
    let html = await render();
    expect(html).toContain("Datos que pide al cliente");
    expect(html).toContain("Pedir la cédula a todos");
    expect(html).toContain("Factura con RUC");
    expect(html).toContain("Ubicación para delivery");
    expect(html).toMatch(/<input[^>]*type="hidden"[^>]*name="dc_cedula"/);
    expect(html).toMatch(/<input[^>]*name="dc_factura"[^>]*value="preguntar"/);
    expect(html).toMatch(/<input[^>]*name="dc_ubicacion"[^>]*value="pedir"/);
    mocks.leerMiBot.mockResolvedValue(BOT);
    html = await render();
    expect(html).toContain("Datos que pide al cliente");
    expect(html).not.toContain('name="dc_factura"');
    expect(html).not.toContain('name="dc_ubicacion"');
    expect(html).not.toContain('name="dc_cedula"');
  });
  it("agrupa las herramientas y deja las no disponibles apagadas bajo «Necesitan el ERP vinculado»", async () => {
    mocks.leerPlantillasDelBot.mockResolvedValue({});
    mocks.leerMiBot.mockResolvedValue({
      ...BOT,
      herramientas: ["buscar_productos"],
      herramientas_disponibles: [
        { nombre: "buscar_productos", etiqueta: "Buscar productos", descripcion: "Busca en el catálogo.", requiere: [], disponible: true },
        { nombre: "consultar_stock", etiqueta: "Consultar stock", descripcion: "Mira el stock.", requiere: ["erp"], disponible: false },
      ],
    });
    const html = await render();
    expect(html).toContain("Busca en el catálogo.");
    expect(html).toContain("Mira el stock.");
    expect(html).toContain("Necesitan el ERP vinculado");
  });
  it("cada día tiene un interruptor «Abierto»: el día cerrado viaja como <dia>_cerrado y el abierto no", async () => {
    mocks.leerPlantillasDelBot.mockResolvedValue({});
    mocks.leerMiBot.mockResolvedValue({ ...BOT, horario: { lun: [{ desde: "08:00", hasta: "12:00" }] } });
    const html = await render();
    expect(html).not.toContain("Cerrado");
    expect(html.match(/>Abierto</g)).toHaveLength(7);
    expect(html).not.toContain('name="lun_cerrado"');
    expect(html).toContain('name="mar_cerrado"');
  });
  it("el HTML del servidor ya trae los campos ocultos de activo, rubro y herramientas prendidas, y el botón de guardar deshabilitado", async () => {
    mocks.leerPlantillasDelBot.mockResolvedValue({});
    mocks.leerMiBot.mockResolvedValue({
      ...BOT,
      rubro: "SALUD",
      herramientas: ["buscar_productos", "consultar_stock"],
      herramientas_disponibles: [
        { nombre: "buscar_productos", etiqueta: "Buscar productos", descripcion: "a", requiere: [], disponible: true },
        { nombre: "otra", etiqueta: "Otra", descripcion: "b", requiere: [], disponible: true },
        { nombre: "consultar_stock", etiqueta: "Consultar stock", descripcion: "c", requiere: ["erp"], disponible: false },
      ],
    });
    const html = await render();
    expect(html).toMatch(/<input[^>]*type="hidden"[^>]*name="activo"/);
    expect(html).toMatch(/<input[^>]*type="hidden"[^>]*name="rubro"[^>]*value="SALUD"/);
    expect(html).toMatch(/name="herramienta"[^>]*value="buscar_productos"/);
    expect(html).toMatch(/name="herramienta"[^>]*value="consultar_stock"/);
    expect(html).not.toMatch(/name="herramienta"[^>]*value="otra"/);
    expect(html).toMatch(/<button[^>]*disabled[^>]*>\s*Guardar cambios/);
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
