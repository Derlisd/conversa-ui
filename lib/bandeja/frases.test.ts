import { beforeEach, describe, expect, it, vi } from "vitest";
import { autorVisible, fraseDeEvento, idsDeEventos } from "./frases";
import { crearNombres, type Nombres } from "./nombres";
import type { EventoHilo, TipoEventoHilo } from "./tipos";

const mocks = vi.hoisted(() => ({ pedir: vi.fn() }));
vi.mock("./cliente", () => ({ pedir: mocks.pedir }));

const catalogo: Record<string, Record<string, string>> = { personas: { p2: "Persona dos" }, equipos: { e1: "Equipo uno" }, resultados: { r1: "Venta" }, etiquetas: { t1: "Reclamo" } };
const nombre: Nombres["nombre"] = (clase, id) => catalogo[clase][id] ?? null;
const evento = (tipo: TipoEventoHilo, detalle: unknown = {}, usuario: EventoHilo["usuario"] = { usuario_id: "p1", nombre: "Persona uno" }): EventoHilo => ({ clase: "evento", id: "1", conversacion_id: "c", fecha: "2026-12-01T10:00:00.000Z", tipo, usuario, detalle });

describe("fraseDeEvento", () => {
  it.each<[string, EventoHilo, string]>([
    ["derivada", evento("DERIVADA", { motivo: "PEDIDO_CLIENTE" }, null), "El bot derivó la conversación · Motivo: el cliente pidió hablar con una persona"],
    ["derivada con un motivo desconocido", evento("DERIVADA", { motivo: "OTRO" }, null), "El bot derivó la conversación"],
    ["asignada por una persona", evento("ASIGNADA", { a: "p2", equipo_id: null, por: "persona" }), "Persona uno asignó la conversación a Persona dos"],
    ["asignada a un equipo", evento("ASIGNADA", { a: null, equipo_id: "e1", por: "persona" }), "Persona uno asignó la conversación al equipo Equipo uno"],
    ["asignada a persona y equipo", evento("ASIGNADA", { a: "p2", equipo_id: "e1", por: "ruteo" }, null), "Asignación automática a Persona dos (equipo Equipo uno)"],
    ["asignada a alguien borrado", evento("ASIGNADA", { a: "px", equipo_id: null, por: "persona" }), "Persona uno asignó la conversación a (eliminado)"],
    ["baja de quien la tenía", evento("ASIGNADA", { por: "baja_persona", de: "px", a: null, equipo_id: null }, null), "Quedó sin asignar: (eliminado) ya no está en la empresa"],
    ["tomada", evento("TOMADA"), "Persona uno tomó la conversación"],
    ["devuelta", evento("DEVUELTA_AL_BOT"), "Persona uno devolvió la conversación al bot"],
    ["pospuesta con fecha", evento("POSPUESTA", { hasta: "2026-12-02T12:00:00.000Z" }), "Persona uno pospuso la conversación hasta el 02 dic a las 09:00"],
    ["pospuesta hasta la respuesta", evento("POSPUESTA", { hasta_respuesta: true }), "Persona uno pospuso la conversación hasta que el cliente conteste"],
    ["reapareció por el cliente", evento("REAPARECIO", { por: "entrante" }, null), "Volvió a la lista: escribió el cliente"],
    ["reapareció por vencimiento", evento("REAPARECIO", { por: "vencimiento" }, null), "Volvió a la lista: se cumplió el plazo"],
    ["reapareció por una persona", evento("REAPARECIO", { por: "persona" }), "Persona uno la volvió a la lista"],
    ["pasó sola de etapa", evento("ETAPA_CAMBIADA", { a_nombre: "Armando pedido", origen: "AUTO", motivo: "ARMO_CARRITO" }, null), "Pasó a Armando pedido: armó un carrito"],
    ["pasada de etapa por una persona, con motivo", evento("ETAPA_CAMBIADA", { a_nombre: "Perdido", origen: "PERSONA", motivo: "Precio" }), "Persona uno la pasó a Perdido: Precio"],
    ["pasada de etapa sin motivo", evento("ETAPA_CAMBIADA", { a_nombre: "Nuevo", origen: "PERSONA", motivo: null }), "Persona uno la pasó a Nuevo"],
    ["resuelta", evento("RESUELTA", { resultado_id: "r1" }), "Persona uno resolvió la conversación · Resultado: Venta"],
    ["resuelta sin resultado", evento("RESUELTA", { resultado_id: null }), "Persona uno resolvió la conversación"],
    ["resuelta con un resultado borrado", evento("RESUELTA", { resultado_id: "rx" }), "Persona uno resolvió la conversación · Resultado: (eliminado)"],
    ["reabierta", evento("REABIERTA"), "Persona uno reabrió la conversación"],
    ["cierre deshecho", evento("REABIERTA", { deshacer: true }), "Persona uno deshizo el cierre"],
    ["etiquetada", evento("ETIQUETADA", { agregadas: ["t1"], quitadas: ["tx"] }), "Persona uno agregó la etiqueta Reclamo y quitó la etiqueta (eliminado)"],
    ["sin detalle", evento("ASIGNADA", null, null), "Cambió la asignación de la conversación"],
    ["un tipo que esta versión no conoce", evento("FUTURO" as TipoEventoHilo), "Hubo un cambio en la conversación"],
  ])("%s", (_, e, frase) => expect(fraseDeEvento(e, nombre)).toBe(frase));

  it("mientras el nombre no llegó no lo da por eliminado", () => {
    expect(fraseDeEvento(evento("RESUELTA", { resultado_id: "r1" }), () => undefined)).toBe("Persona uno resolvió la conversación · Resultado: …");
  });

  it("junta los ids que hay que nombrar", () => {
    expect(idsDeEventos([evento("ASIGNADA", { a: "p2", de: "p3", equipo_id: "e1" }), evento("RESUELTA", { resultado_id: "r1" }), evento("ETIQUETADA", { agregadas: ["t1"], quitadas: ["t2"] })])).toEqual({
      personas: ["p2", "p3"],
      equipos: ["e1"],
      resultados: ["r1"],
      etiquetas: ["t1", "t2"],
    });
  });
});

describe("autorVisible", () => {
  it("dice quién escribió cada saliente", () => {
    expect(autorVisible({ tipo: "bot" }, "yo")).toBe("Bot");
    expect(autorVisible({ tipo: "persona", usuario_id: "p", nombre: "Persona uno" }, "yo")).toBe("Persona uno");
    expect(autorVisible({ tipo: "persona", usuario_id: "yo", nombre: "Persona uno" }, "yo")).toBe("Vos");
    expect(autorVisible({ tipo: "persona", usuario_id: "p", nombre: "" }, "yo")).toBe("(eliminado)");
    expect(autorVisible({ tipo: "persona" }, "yo")).toBe("Una persona del equipo");
    expect(autorVisible({ tipo: "automatizacion", habilidad: "avisos_pedido" }, "yo")).toBe("Automático: Avisos de pedido");
    expect(autorVisible({ tipo: "automatizacion", habilidad: null }, "yo")).toBe("Automático");
    expect(autorVisible({ tipo: "automatizacion", habilidad: "clave_nueva" }, "yo")).toBe("Automático");
  });
});

describe("crearNombres", () => {
  beforeEach(() => void mocks.pedir.mockReset());
  const pagina = (ids: string[], total: number, n: number) => ({ items: ids.map((usuario_id) => ({ usuario_id, nombre: `Nombre ${usuario_id}` })), total, pagina: n, tamanio: 100 });

  it("lee todas las páginas una sola vez, y lo que no está es eliminado", async () => {
    mocks.pedir.mockImplementation(async (_: string, { consulta }: { consulta: URLSearchParams }) =>
      consulta.get("pagina") === "1" ? pagina(Array.from({ length: 100 }, (_, i) => `a${i}`), 101, 1) : pagina(["b"], 101, 2),
    );
    const n = crearNombres();
    expect(n.nombre("personas", "b")).toBeUndefined();
    await Promise.all([n.asegurar({ personas: ["b", "x"] }), n.asegurar({ personas: ["b"] })]);
    expect(n.nombre("personas", "b")).toBe("Nombre b");
    expect(n.nombre("personas", "x")).toBeNull();
    expect(mocks.pedir).toHaveBeenCalledTimes(2);
    await n.asegurar({ personas: ["b", "x"] });
    expect(mocks.pedir).toHaveBeenCalledTimes(2);
  });

  it("los equipos vienen sueltos, y un fallo se vuelve a intentar", async () => {
    mocks.pedir.mockRejectedValueOnce(new Error("x")).mockResolvedValue([{ id: "e1", nombre: "Equipo uno", utilizable: true }]);
    const n = crearNombres();
    await n.asegurar({ equipos: ["e1"] });
    expect(n.nombre("equipos", "e1")).toBeUndefined();
    await n.asegurar({ equipos: ["e1"] });
    expect(n.nombre("equipos", "e1")).toBe("Equipo uno");
  });
});
