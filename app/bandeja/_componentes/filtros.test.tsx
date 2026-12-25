// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AplicacionBandeja } from "./aplicacion";
import { C1, fila, paginado, U1 } from "./pruebas-comunes";

const mocks = vi.hoisted(() => ({ pedir: vi.fn() }));
vi.mock("@/lib/bandeja/cliente", () => ({ pedir: mocks.pedir }));
vi.mock("@/app/entrar/acciones", () => ({ salir: vi.fn() }));
vi.mock("next/navigation", async () => (await import("./pruebas-comunes")).navegacionFalsa());

const E1 = "1d9c7a10-5b2e-4a77-9a54-6f0b2f2c9a11";
const E2 = "2e8d6b21-6c3f-4b88-8b65-7a1c3a3d0b22";
const Q1 = "3f7e5c32-7d4a-4c99-9c76-8b2d4b4e1c33";
const K1 = "4a6f4d43-8e5b-4daa-8d87-9c3e5c5f2d44";
const persona = { usuario_id: U1, nombre: "Persona uno", rol: "AGENTE", estado: "DISPONIBLE", conectado: true, equipos: [] };

let catalogo: Record<string, (q: URLSearchParams) => unknown>;
beforeEach(() => {
  window.history.replaceState(null, "", "/bandeja");
  catalogo = {
    conversaciones: () => ({ items: [fila(C1, "Cliente uno")], siguiente: null, parcial: false }),
    contadores: () => ({ mias: 1 }),
    vistas: () => [],
    personas: (q) => paginado(!q.get("q") || "persona uno".includes(q.get("q")!.toLowerCase()) ? [persona] : []),
    equipos: () => [
      { id: Q1, nombre: "Equipo norte", utilizable: true },
      { id: E2, nombre: "Equipo sur", utilizable: true },
    ],
    canales: () => [{ id: K1, nombre: "Canal principal", tipo: "WHATSAPP" }],
    etiquetas: (q) => paginado(q.get("q") === "rec" ? [{ id: E1, nombre: "Reclamo", color: "#d97706", usos: 1 }] : [{ id: E2, nombre: "Mayorista", color: "#0d9488", usos: 2 }]),
  };
  mocks.pedir.mockReset().mockImplementation(async (ruta: string, o: { consulta?: URLSearchParams } = {}) => catalogo[ruta](o.consulta ?? new URLSearchParams()));
});

const app = () => render(<AplicacionBandeja persona="empresa:yo" contexto={{ yo: "yo", rol: "ADMIN", soloLectura: false }} />);
const params = () => new URLSearchParams(window.location.search);
const consultaDeLista = () => mocks.pedir.mock.calls.filter(([r]) => r === "conversaciones").at(-1)![1].consulta as URLSearchParams;
const consultasDe = (ruta: string) => mocks.pedir.mock.calls.filter(([r]) => r === ruta).map(([, o]) => o?.consulta as URLSearchParams);
const boton = (nombre: RegExp | string) => screen.getByRole("button", { name: nombre });
const panel = () => screen.getByRole("dialog", { name: "Filtros" });
const enPanel = (nombre: RegExp | string) => within(panel()).getByRole("button", { name: nombre });
const grupo = (nombre: string) => within(within(panel()).getByRole("group", { name: nombre }));
const abrirPanel = () => fireEvent.click(boton(/^Filtros/));
const pastillas = () => screen.getByRole("group", { name: "Filtros activos", hidden: true });

describe("filtros rápidos", () => {
  it.each([
    ["Sin responder", "sin_responder", "true"],
    ["Vence pronto", "ventana", "por_vencer"],
    ["Atrasadas", "sla", "vencido"],
    ["Con carrito", "con_carrito", "true"],
  ])("«%s» se pone y se quita con un clic", async (nombre, campo, valor) => {
    app();
    const chip = within(screen.getByRole("group", { name: "Filtros rápidos" })).getByRole("button", { name: nombre });
    expect(chip).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(chip);
    expect(params().get(campo)).toBe(valor);
    await waitFor(() => expect(consultaDeLista().get(campo)).toBe(valor));
    expect(chip).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(chip);
    expect(window.location.search).toBe("");
  });
});

describe("panel de filtros", () => {
  it("estado (varios), ventana, SLA, descuento pendiente, asignado a mí y canal van a la URL y a la consulta", async () => {
    app();
    abrirPanel();
    fireEvent.click(grupo("Estado").getByRole("button", { name: "Abierta" }));
    fireEvent.click(grupo("Estado").getByRole("button", { name: "Cerrada" }));
    fireEvent.click(grupo("Asignado").getByRole("button", { name: "A mí" }));
    fireEvent.click(grupo("Ventana de 24 h").getByRole("button", { name: "Cerrada" }));
    fireEvent.click(grupo("Tiempo de respuesta").getByRole("button", { name: "Por vencer" }));
    fireEvent.click(within(panel()).getByRole("switch", { name: "Con descuento pendiente" }));
    fireEvent.click(await within(panel()).findByRole("button", { name: "Canal principal" }));
    expect(params().getAll("estado")).toEqual(["ABIERTA", "CERRADA"]);
    expect([params().get("asignado"), params().get("ventana"), params().get("sla"), params().get("con_descuento_pendiente"), params().get("canal_id")]).toEqual(["yo", "cerrada", "por_vencer", "true", K1]);
    await waitFor(() => expect(consultaDeLista().get("canal_id")).toBe(K1));
  });

  it("desde y hasta se aplican cuando la fecha está completa", () => {
    app();
    abrirPanel();
    const desde = within(panel()).getByLabelText("Desde");
    fireEvent.change(desde, { target: { value: "0002-12-01" } });
    expect(window.location.search).toBe("");
    fireEvent.change(desde, { target: { value: "2026-12-01" } });
    fireEvent.change(within(panel()).getByLabelText("Hasta"), { target: { value: "2026-12-20" } });
    expect([params().get("desde"), params().get("hasta")]).toEqual(["2026-12-01", "2026-12-20"]);
    fireEvent.change(desde, { target: { value: "" } });
    expect(params().has("desde")).toBe(false);
  });

  it("la persona se busca en el servidor", async () => {
    app();
    abrirPanel();
    fireEvent.click(enPanel("Elegir persona"));
    fireEvent.change(within(panel()).getByRole("searchbox", { name: "Buscar personas" }), { target: { value: "Persona" } });
    await waitFor(() => expect(consultasDe("personas").at(-1)!.get("q")).toBe("Persona"));
    fireEvent.click(await within(panel()).findByRole("button", { name: /Persona uno/ }));
    expect(params().get("asignado")).toBe(U1);
    await waitFor(() => expect(pastillas()).toHaveTextContent("Asignado: Persona uno"));
  });

  it("las etiquetas se buscan en el servidor y se pueden elegir varias", async () => {
    app();
    abrirPanel();
    fireEvent.click(enPanel("Elegir etiquetas"));
    fireEvent.click(await within(panel()).findByRole("button", { name: "Mayorista" }));
    fireEvent.change(within(panel()).getByRole("searchbox", { name: "Buscar etiquetas" }), { target: { value: "rec" } });
    fireEvent.click(await within(panel()).findByRole("button", { name: "Reclamo" }));
    expect(params().getAll("etiqueta_ids")).toEqual([E2, E1]);
    // Lo elegido sigue a la vista aunque la búsqueda ya no lo traiga.
    expect(enPanel("Mayorista")).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => expect(pastillas()).toHaveTextContent("Etiqueta: Reclamo"));
    fireEvent.click(enPanel("Listo"));
    fireEvent.click(boton("Quitar filtro Etiqueta: Mayorista"));
    expect(params().getAll("etiqueta_ids")).toEqual([E1]);
  });

  it("equipo", async () => {
    app();
    abrirPanel();
    fireEvent.click(enPanel("Elegir equipo"));
    fireEvent.change(within(panel()).getByRole("searchbox", { name: "Buscar equipos" }), { target: { value: "nor" } });
    expect(within(panel()).queryByRole("button", { name: "Equipo sur" })).not.toBeInTheDocument();
    fireEvent.click(await within(panel()).findByRole("button", { name: "Equipo norte" }));
    expect(params().get("equipo_id")).toBe(Q1);
    await waitFor(() => expect(pastillas()).toHaveTextContent("Equipo: Equipo norte"));
  });
});

describe("pastillas de filtros activos", () => {
  it("cada filtro activo se ve y se puede quitar, con sus nombres aunque se entre por la URL", async () => {
    window.history.replaceState(
      null,
      "",
      `/bandeja?estado=ABIERTA&asignado=${U1}&equipo_id=${Q1}&canal_id=${K1}&etiqueta_ids=${E2}&con_descuento_pendiente=true&desde=2026-12-01&hasta=2026-12-20`,
    );
    app();
    for (const texto of ["Estado: Abierta", "Asignado: Persona uno", "Equipo: Equipo norte", "Canal: Canal principal", "Etiqueta: Mayorista", "Con descuento pendiente", "Desde 01/12/2026", "Hasta 20/12/2026"]) {
      expect(await screen.findByRole("button", { name: `Quitar filtro ${texto}` })).toBeInTheDocument();
    }
    expect(boton(/^Filtros/)).toHaveAccessibleName("Filtros (8 activos)");
    fireEvent.click(boton("Quitar filtro Canal: Canal principal"));
    expect(params().has("canal_id")).toBe(false);
    expect(params().get("equipo_id")).toBe(Q1);
    fireEvent.click(boton("Limpiar todo"));
    expect(window.location.search).toBe("");
  });

  it("la búsqueda no es una pastilla ni se pierde al filtrar", () => {
    window.history.replaceState(null, "", "/bandeja?q=pedido");
    app();
    expect(screen.queryByRole("group", { name: "Filtros activos" })).not.toBeInTheDocument();
    fireEvent.click(boton("Sin responder"));
    expect(params().get("q")).toBe("pedido");
  });
});

describe("una sola línea", () => {
  it.each(["Filtros rápidos", "Filtros activos"])("«%s» no baja de renglón: se desliza, sin barra", (nombre) => {
    window.history.replaceState(null, "", "/bandeja?con_descuento_pendiente=true");
    app();
    const linea = screen.getByRole("group", { name: nombre });
    expect(linea).toHaveClass("overflow-x-auto", "[scrollbar-width:none]");
    expect(linea).not.toHaveClass("flex-wrap");
  });

  it("con las flechas se recorre la línea", () => {
    const vista = vi.spyOn(Element.prototype, "scrollIntoView");
    app();
    boton("Sin responder").focus();
    fireEvent.keyDown(boton("Sin responder"), { key: "ArrowRight" });
    expect(boton("Vence pronto")).toHaveFocus();
    // El enfocado queda entero a la vista: el navegador no desliza solo uno que ya asoma.
    expect(vista.mock.contexts).toContain(boton("Vence pronto"));
    fireEvent.keyDown(boton("Vence pronto"), { key: "ArrowLeft" });
    expect(boton("Sin responder")).toHaveFocus();
  });
});
