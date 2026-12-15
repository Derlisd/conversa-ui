import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ leerEmpresa: vi.fn(), leerBot: vi.fn(), leerPagos: vi.fn(), leerPlantillas: vi.fn() }));
vi.mock("next/navigation", () => ({ unstable_rethrow: () => {}, redirect: vi.fn(), notFound: vi.fn() }));
vi.mock("@/lib/operador", () => ({ leerEmpresa: mocks.leerEmpresa, leerBotDeEmpresa: mocks.leerBot, leerPagosDelBotDeEmpresa: mocks.leerPagos, leerPlantillasDelBotDeEmpresa: mocks.leerPlantillas }));
vi.mock("./acciones", () => ({ guardarBotDeEmpresa: vi.fn() }));

import { ErrorApi } from "@/lib/api";
import BotDeEmpresa from "./page";

const T = "11111111-1111-4111-8111-111111111111";
const BOT = { activo: true, rubro: "OTRO", instrucciones: "", informacion: "", herramientas: [], herramientas_disponibles: [], erp_vinculado: false, horario: {}, max_pedidos_24h: 7 };
const render = async () => renderToStaticMarkup(await BotDeEmpresa({ params: Promise.resolve({ tenantId: T }) }));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.leerEmpresa.mockResolvedValue({ id: T, nombre: "Kiosco Demo", slug: "kiosco-demo", ruc: null });
  mocks.leerBot.mockResolvedValue(BOT);
  mocks.leerPlantillas.mockResolvedValue({});
  mocks.leerPagos.mockResolvedValue({ pagos: [] });
});

describe("pestaña Bot de la empresa", () => {
  it("muestra el nombre de la empresa, la pestaña activa y el tope guardado", async () => {
    const html = await render();
    expect(html).toContain("Kiosco Demo");
    expect(html).toMatch(/aria-current="page"[^>]*>Bot</);
    expect(html).toMatch(/<input[^>]*name="max_pedidos_24h"[^>]*value="7"/);
  });
  it("sin tienda vinculada (409 SIN_ERP) muestra el aviso y no envía el pago sugerido", async () => {
    mocks.leerPagos.mockRejectedValue(new ErrorApi(409, { codigo: "SIN_ERP", message: "Conectá la tienda para elegir el medio de pago." }, "/x"));
    const html = await render();
    expect(html).toContain("Conectá la tienda para elegir el medio de pago.");
    expect(html).not.toContain('name="pago_medio"');
  });
  it("si no se pueden leer los medios de pago (503) la pantalla sigue, sin pago sugerido", async () => {
    mocks.leerPagos.mockRejectedValue(new ErrorApi(503, null, "/x"));
    const html = await render();
    expect(html).toContain("Pedidos por cliente en 24 horas");
    expect(html).not.toContain('name="pago_medio"');
  });
  it("si fallan las plantillas la pantalla sigue", async () => {
    mocks.leerPlantillas.mockRejectedValue(new Error("x"));
    expect(await render()).toContain("Kiosco Demo");
  });
  it("con habilidades_disponibles muestra las tarjetas y los campos; una API vieja no muestra nada ni envía el campo", async () => {
    mocks.leerBot.mockResolvedValue({ ...BOT, habilidades: { condiciones_comerciales: { activa: true, libertad: "HACE" }, cuotas: { activa: false, libertad: "INFORMA" } }, habilidades_disponibles: [
      { clave: "condiciones_comerciales", nombre: "Condiciones comerciales", libertades: ["INFORMA", "HACE"], falta: null },
      { clave: "cuotas", nombre: "Cuotas", libertades: ["INFORMA", "PROPONE"], falta: null },
    ] });
    let html = await render();
    expect(html).toContain("Habilidades");
    expect(html).toContain("Lo hace");
    expect(html).toMatch(/<input[^>]*name="hab_condiciones_comerciales_libertad"[^>]*value="HACE"/);
    expect(html).toContain('name="hab_cuotas_libertad"');
    mocks.leerBot.mockResolvedValue(BOT);
    html = await render();
    expect(html).not.toContain("Habilidades");
    expect(html).not.toContain('name="hab_');
  });
});
