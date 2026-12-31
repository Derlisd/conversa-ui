import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ leerMiBot: vi.fn(), leerPlantillasDelBot: vi.fn(), leerPagosDelBot: vi.fn() }));

vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("next/navigation", () => ({ unstable_rethrow: () => {}, redirect: vi.fn() }));
vi.mock("@/lib/panel", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/panel")>()), leerMiBot: mocks.leerMiBot, leerPlantillasDelBot: mocks.leerPlantillasDelBot, leerPagosDelBot: mocks.leerPagosDelBot }));
vi.mock("@/lib/alcance-servidor", () => ({ leerCanalesSiSePuede: async () => null, leerSiSePuede: async () => null }));
vi.mock("./acciones", () => ({ guardarBotAction: vi.fn(), probarBotAction: vi.fn() }));
vi.mock("@/lib/sesion", () => ({ leerSesion: async () => ({ tenantId: "e", usuarioId: "u" }) }));
// Es asíncrona, y `renderToStaticMarkup` no espera: acá importa el formulario.
vi.mock("../pantalla-de-la-persona", () => ({ PantallaDeLaPersona: ({ children }: { children: ReactNode }) => children }));

import { ErrorApi } from "@/lib/api";
import Bot from "./page";

const BOT = { activo: true, rubro: "OTRO", instrucciones: "", informacion: "", herramientas: [], herramientas_disponibles: [], erp_vinculado: false, horario: {} };
const render = async () => renderToStaticMarkup(await Bot());

beforeEach(() => {
  vi.clearAllMocks();
  mocks.leerMiBot.mockResolvedValue(BOT);
  mocks.leerPagosDelBot.mockResolvedValue({ pagos: [] });
});

describe("pantalla Bot", () => {
  it("si fallan las plantillas, la pantalla se muestra y «Escribir los textos por mí» queda deshabilitado", async () => {
    mocks.leerPlantillasDelBot.mockRejectedValue(new Error("500"));
    const html = await render();
    expect(html).toContain("Escribir los textos por mí");
    expect(html).toMatch(/<button[^>]*disabled[^>]*>\s*Escribir los textos por mí/);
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
  it("muestra el máximo de fotos con su sugerencia; sin el campo en la respuesta (API vieja) no muestra nada", async () => {
    mocks.leerPlantillasDelBot.mockResolvedValue({});
    let html = await render();
    expect(html).not.toContain("max_fotos");
    mocks.leerMiBot.mockResolvedValue({ ...BOT, max_fotos: 4 });
    html = await render();
    expect(html).toContain("Fotos de productos por respuesta");
    expect(html).toContain("Cada foto es un mensaje más");
    expect(html).toMatch(/<input[^>]*name="max_fotos"[^>]*value="4"/);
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
  describe("Pago en el chat", () => {
    const PAGOS = {
      pagos: [
        { id: "m1", nombre: "Pagopar", tipo: "online", metodos: ["qr", "tarjeta", "transferencia"] },
        { id: "m2", nombre: "Efectivo", tipo: "manual" },
      ],
    };
    beforeEach(() => mocks.leerPlantillasDelBot.mockResolvedValue({}));
    it("con medio online muestra los dos selectores, sólo con las formas del medio, y los ocultos", async () => {
      mocks.leerPagosDelBot.mockResolvedValue(PAGOS);
      mocks.leerMiBot.mockResolvedValue({ ...BOT, pago_sugerido: { medio_id: "m1", metodo: "qr" } });
      const html = await render();
      expect(html).toContain("Pago en el chat");
      expect(html).toContain("Medio de pago que sugiere el bot");
      expect(html).toContain("Forma de pago online que recomienda");
      expect(html).toMatch(/<input[^>]*name="pago_medio"[^>]*value="m1"/);
      expect(html).toMatch(/<input[^>]*name="pago_metodo"[^>]*value="qr"/);
    });
    it("con medio manual, ninguno o desconocido no muestra la forma y la manda vacía", async () => {
      mocks.leerPagosDelBot.mockResolvedValue(PAGOS);
      for (const medio_id of ["m2", null]) {
        mocks.leerMiBot.mockResolvedValue({ ...BOT, pago_sugerido: { medio_id, metodo: "qr" } });
        const html = await render();
        expect(html).not.toContain("Forma de pago online que recomienda");
        expect(html).toMatch(/<input[^>]*name="pago_metodo"[^>]*value=""/);
        expect(html).toMatch(medio_id === "m2" ? /name="pago_medio"[^>]*value="m2"/ : /name="pago_medio"[^>]*value=""/);
      }
    });
    it("si /pagos falla avisa y no envía pago_sugerido; sin el campo en la API tampoco", async () => {
      mocks.leerPagosDelBot.mockRejectedValue(new Error("503"));
      mocks.leerMiBot.mockResolvedValue({ ...BOT, pago_sugerido: { medio_id: "m1", metodo: null } });
      let html = await render();
      expect(html).toContain("No pudimos leer los medios de pago de la tienda.");
      expect(html).not.toContain('name="pago_medio"');
      mocks.leerPagosDelBot.mockResolvedValue(PAGOS);
      mocks.leerMiBot.mockResolvedValue(BOT);
      html = await render();
      expect(html).toContain("Medio de pago que sugiere el bot");
      expect(html).not.toContain('name="pago_medio"');
    });
    it("sin ERP (409 SIN_ERP) muestra el aviso de la API como nota neutra y no envía pago_sugerido", async () => {
      mocks.leerPagosDelBot.mockRejectedValue(new ErrorApi(409, { codigo: "SIN_ERP", message: "Conectá tu tienda para elegir el medio de pago que sugiere el bot." }, "/panel/bot/pagos"));
      mocks.leerMiBot.mockResolvedValue({ ...BOT, pago_sugerido: { medio_id: "m1", metodo: null } });
      const html = await render();
      expect(html).toContain("Conectá tu tienda para elegir el medio de pago que sugiere el bot.");
      expect(html).not.toContain("No pudimos leer");
      expect(html).not.toContain('name="pago_medio"');
    });
    it("un medio guardado que ya no está se muestra como ninguno con su nota y se sigue enviando tal cual", async () => {
      mocks.leerPagosDelBot.mockResolvedValue(PAGOS);
      mocks.leerMiBot.mockResolvedValue({ ...BOT, pago_sugerido: { medio_id: "borrado", metodo: "qr" } });
      const html = await render();
      expect(html).toContain("El medio guardado ya no está en la tienda.");
      expect(html).toMatch(/<input[^>]*name="pago_medio"[^>]*value="borrado"/);
      expect(html).toMatch(/<input[^>]*name="pago_metodo"[^>]*value="qr"/);
    });
  });
  it("con habilidades_disponibles muestra las tarjetas y los campos; una API vieja no muestra nada ni envía el campo", async () => {
    mocks.leerPlantillasDelBot.mockResolvedValue({});
    mocks.leerMiBot.mockResolvedValue({ ...BOT, habilidades: { condiciones_comerciales: { activa: true, libertad: "HACE" }, cuotas: { activa: false, libertad: "INFORMA" } }, habilidades_disponibles: [
      { clave: "condiciones_comerciales", nombre: "Condiciones comerciales", libertades: ["INFORMA", "HACE"], falta: null },
      { clave: "cuotas", nombre: "Cuotas", libertades: ["INFORMA", "PROPONE"], falta: null },
    ] });
    let html = await render();
    expect(html).toContain("Habilidades");
    expect(html).toContain("Lo hace");
    expect(html).toMatch(/<input[^>]*name="hab_condiciones_comerciales_libertad"[^>]*value="HACE"/);
    expect(html).toContain('name="hab_cuotas_libertad"');
    mocks.leerMiBot.mockResolvedValue(BOT);
    html = await render();
    expect(html).not.toContain("Habilidades");
    expect(html).not.toContain('name="hab_');
  });
});
