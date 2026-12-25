// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorBandeja } from "@/lib/bandeja/errores";
import type { RolUsuario, Vista } from "@/lib/bandeja/tipos";
import { AplicacionBandeja } from "./aplicacion";
import { C1, fila, paginado } from "./pruebas-comunes";

const mocks = vi.hoisted(() => ({ pedir: vi.fn() }));
vi.mock("@/lib/bandeja/cliente", () => ({ pedir: mocks.pedir }));
vi.mock("@/app/entrar/acciones", () => ({ salir: vi.fn() }));
vi.mock("next/navigation", async () => (await import("./pruebas-comunes")).navegacionFalsa());

const V1 = "5b7a6c54-9f6c-4ebb-9e98-0d4f6d6a3e55";
const V2 = "6c8b7d65-0a7d-4fcc-8fa9-1e5a7e7b4f66";
const E1 = "1d9c7a10-5b2e-4a77-9a54-6f0b2f2c9a11";
const Q1 = "3f7e5c32-7d4a-4c99-9c76-8b2d4b4e1c33";
const vista = (id: string, nombre: string, extra: Partial<Vista> = {}): Vista => ({ id, nombre, filtros: { sin_responder: true }, orden_lista: "antiguas", de_empresa: false, equipo_id: null, ...extra });

let vistas: Vista[];
let leerVistas: () => unknown;
let escribir: (ruta: string, o: { metodo: string; cuerpo?: unknown }) => unknown;
let escrito: unknown[][];
beforeEach(() => {
  window.history.replaceState(null, "", "/bandeja");
  vistas = [vista(V1, "Sin contestar"), vista(V2, "De todos", { de_empresa: true, filtros: { con_carrito: true }, orden_lista: "prioridad" })];
  leerVistas = () => vistas;
  escrito = [];
  escribir = () => vista(V1, "Nueva");
  mocks.pedir.mockReset().mockImplementation(async (ruta: string, o: { metodo?: string; cuerpo?: unknown } = {}) => {
    if (o.metodo && o.metodo !== "GET") {
      escrito.push([o.metodo, ruta, o.cuerpo]);
      const r = escribir(ruta, o as { metodo: string });
      if (r instanceof Error) throw r;
      return r;
    }
    if (ruta === "vistas") {
      const r = leerVistas();
      if (r instanceof Error) throw r;
      return r;
    }
    if (ruta === "contadores") return { mias: 1 };
    if (ruta === "equipos") return [{ id: Q1, nombre: "Equipo norte", utilizable: true }];
    if (ruta === "canales") return [];
    if (ruta === "conversaciones") return { items: [fila(C1, "Cliente uno")], siguiente: null, parcial: false };
    if (ruta === "etiquetas") return paginado([{ id: E1, nombre: "Reclamo", color: "#d97706", usos: 1 }]);
    return paginado([]);
  });
});

const app = (rol: RolUsuario = "ADMIN") => render(<AplicacionBandeja persona="empresa:yo" contexto={{ yo: "yo", rol, soloLectura: false }} />);
const params = () => new URLSearchParams(window.location.search);
const consultaDeLista = () => mocks.pedir.mock.calls.filter(([r]) => r === "conversaciones").at(-1)![1].consulta as URLSearchParams;
const boton = (nombre: RegExp | string) => screen.getByRole("button", { name: nombre });
const seccion = () => within(screen.getByRole("region", { name: "Vistas guardadas" }));
const elegir = async (nombre: string) => fireEvent.click(await seccion().findByRole("button", { name: nombre }));
const accion = async (de: string, cual: string) => {
  const u = userEvent.setup();
  await u.click(await seccion().findByRole("button", { name: `Opciones de la vista ${de}` }));
  await u.click(screen.getByRole("menuitem", { name: cual }));
};

describe("vistas guardadas", () => {
  it("elegir aplica `vista` con su orden, en «Todas», y sus filtros se ven", async () => {
    window.history.replaceState(null, "", "/bandeja?canal_id=4a6f4d43-8e5b-4daa-8d87-9c3e5c5f2d44");
    app();
    await elegir("Sin contestar");
    expect(window.location.search).toBe(`?p=todas&vista=${V1}&orden=antiguas`);
    await waitFor(() => expect(consultaDeLista().get("vista_id")).toBe(V1));
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Sin contestar");
    expect(boton("Sin responder")).toHaveAttribute("aria-pressed", "true");
    expect(seccion().getByRole("button", { name: "Sin contestar" })).toHaveAttribute("aria-current", "true");
  });

  it("quitar un filtro de la vista la suelta y conserva los demás", async () => {
    vistas = [vista(V1, "Dos filtros", { filtros: { sin_responder: true, con_carrito: true } })];
    app();
    await elegir("Dos filtros");
    fireEvent.click(boton("Con carrito"));
    expect(params().has("vista")).toBe(false);
    expect(params().get("sin_responder")).toBe("true");
    expect(params().has("con_carrito")).toBe(false);
  });

  it("sumar un filtro mantiene la vista", async () => {
    app();
    await elegir("Sin contestar");
    fireEvent.click(boton("Con carrito"));
    expect([params().get("vista"), params().get("con_carrito")]).toEqual([V1, "true"]);
  });

  it("«Nueva vista» guarda los filtros, el orden y lo que implica la pestaña", async () => {
    window.history.replaceState(null, "", "/bandeja?sin_responder=true&orden=recientes");
    app("AGENTE");
    fireEvent.click(await seccion().findByRole("button", { name: "Nueva vista" }));
    const dialogo = within(screen.getByRole("dialog", { name: "Nueva vista" }));
    expect(dialogo.queryByRole("checkbox", { name: "De la empresa" })).not.toBeInTheDocument();
    expect(dialogo.getByText(/Se guarda: Mías · Sin responder\./)).toBeInTheDocument();
    fireEvent.change(dialogo.getByRole("textbox", { name: /Nombre/ }), { target: { value: " Las mías " } });
    vistas = [...vistas, vista(V1, "Nueva")];
    fireEvent.click(dialogo.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(escrito).toEqual([["POST", "vistas", { nombre: "Las mías", filtros: { sin_responder: true, pestania: "mias" }, orden_lista: "recientes" }]]);
    expect(params().get("vista")).toBe(V1);
  });

  it("el ADMIN puede crearla de la empresa y para un equipo", async () => {
    window.history.replaceState(null, "", "/bandeja?p=todas");
    app();
    fireEvent.click(await seccion().findByRole("button", { name: "Nueva vista" }));
    const dialogo = within(screen.getByRole("dialog"));
    fireEvent.change(dialogo.getByRole("textbox", { name: /Nombre/ }), { target: { value: "Del equipo" } });
    fireEvent.click(dialogo.getByRole("checkbox", { name: "De la empresa" }));
    fireEvent.click(await dialogo.findByRole("button", { name: "Equipo norte" }));
    fireEvent.click(dialogo.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(escrito).toHaveLength(1));
    expect(escrito[0][2]).toEqual({ nombre: "Del equipo", filtros: { pestania: "todas" }, orden_lista: "prioridad", de_empresa: true, equipo_id: Q1 });
  });

  it("TOPE_VISTAS se muestra y lo escrito queda", async () => {
    escribir = () => new ErrorBandeja(409, "TOPE_VISTAS", "Podés guardar hasta 50 vistas.");
    app();
    fireEvent.click(await seccion().findByRole("button", { name: "Nueva vista" }));
    const dialogo = within(screen.getByRole("dialog"));
    fireEvent.change(dialogo.getByRole("textbox", { name: /Nombre/ }), { target: { value: "Otra" } });
    fireEvent.click(dialogo.getByRole("button", { name: "Guardar" }));
    expect(await dialogo.findByText("Podés guardar hasta 50 vistas.")).toBeInTheDocument();
    expect(dialogo.getByRole("textbox", { name: /Nombre/ })).toHaveValue("Otra");
  });

  it("renombrar manda PATCH con el nombre", async () => {
    app();
    await accion("Sin contestar", "Cambiar nombre");
    const dialogo = within(screen.getByRole("dialog", { name: "Cambiar nombre" }));
    fireEvent.change(dialogo.getByRole("textbox", { name: /Nombre/ }), { target: { value: "Pendientes" } });
    fireEvent.click(dialogo.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(escrito).toEqual([["PATCH", `vistas/${V1}`, { nombre: "Pendientes" }]]));
  });

  it("borrar pide confirmación; si era la activa, se suelta", async () => {
    app();
    await elegir("Sin contestar");
    escribir = () => undefined;
    await accion("Sin contestar", "Borrar");
    expect(escrito).toEqual([]);
    vistas = vistas.slice(1);
    fireEvent.click(within(screen.getByRole("dialog", { name: "Borrar la vista" })).getByRole("button", { name: "Borrar" }));
    await waitFor(() => expect(escrito).toEqual([["DELETE", `vistas/${V1}`, undefined]]));
    await waitFor(() => expect(seccion().queryByRole("button", { name: "Sin contestar" })).not.toBeInTheDocument());
    expect(params().has("vista")).toBe(false);
  });

  it("un AGENTE no puede tocar las de la empresa", async () => {
    app("AGENTE");
    await seccion().findByRole("button", { name: /^De todos/ });
    expect(seccion().getByRole("button", { name: "Opciones de la vista Sin contestar" })).toBeInTheDocument();
    expect(seccion().queryByRole("button", { name: "Opciones de la vista De todos" })).not.toBeInTheDocument();
  });

  it("carga, vacío y error con Reintentar", async () => {
    leerVistas = () => new Promise(() => undefined);
    const a = app();
    expect(seccion().getByRole("status", { name: "Cargando las vistas" })).toBeInTheDocument();
    a.unmount();
    leerVistas = () => [];
    const b = app();
    expect(await seccion().findByText(/Guardá tus filtros de todos los días/)).toBeInTheDocument();
    b.unmount();
    leerVistas = () => new ErrorBandeja(500, null, "");
    app();
    const reintentar = await seccion().findByRole("button", { name: "Reintentar" });
    leerVistas = () => vistas;
    fireEvent.click(reintentar);
    expect(await seccion().findByRole("button", { name: "Sin contestar" })).toBeInTheDocument();
  });
});

describe("la vista guarda su pestaña", () => {
  it("desde «Pospuestas»: el diálogo lo dice y viaja en los filtros", async () => {
    window.history.replaceState(null, "", `/bandeja?p=pospuestas&etiqueta_ids=${E1}`);
    app();
    await screen.findByRole("button", { name: "Quitar filtro Etiqueta: Reclamo" });
    fireEvent.click(await seccion().findByRole("button", { name: "Nueva vista" }));
    const dialogo = within(screen.getByRole("dialog"));
    expect(dialogo.getByText(/Se guarda: Pospuestas · Etiqueta: Reclamo\./)).toBeInTheDocument();
    fireEvent.change(dialogo.getByRole("textbox", { name: /Nombre/ }), { target: { value: "Reclamos pospuestos" } });
    fireEvent.click(dialogo.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(escrito).toHaveLength(1));
    expect(escrito[0][2]).toMatchObject({ filtros: { etiqueta_ids: [E1], pestania: "pospuestas" } });
  });

  it.each([
    ["pospuestas", "prioridad", `?p=pospuestas&vista=${V1}`],
    ["equipo", "antiguas", `?p=equipo&vista=${V1}&orden=antiguas`],
    ["mias", "prioridad", `?vista=${V1}`],
    ["cerradas", "prioridad", `?p=cerradas&vista=${V1}`],
  ] as const)("al abrirla va a «%s»", async (pestania, orden, ruta) => {
    vistas = [vista(V1, "Con pestaña", { filtros: { pestania }, orden_lista: orden })];
    window.history.replaceState(null, "", "/bandeja?p=bot");
    app();
    await elegir("Con pestaña");
    expect(window.location.search).toBe(ruta);
    await waitFor(() => expect(consultaDeLista().get("vista_id")).toBe(V1));
    expect(consultaDeLista().get("pestania")).toBe(pestania);
    // La pestaña no es un filtro: ni pastilla ni parámetro aparte.
    expect(screen.queryByRole("button", { name: /Quitar filtro (?!Vista)/ })).not.toBeInTheDocument();
    expect(boton("Filtros")).toBeInTheDocument();
  });

  it("sumar un filtro mantiene la vista con pestaña", async () => {
    vistas = [vista(V1, "Con pestaña", { filtros: { pestania: "todas", sin_responder: true } })];
    app();
    await elegir("Con pestaña");
    fireEvent.click(boton("Con carrito"));
    expect(params().get("vista")).toBe(V1);
  });

  it("guardada desde el cajón del celular, el cajón se cierra", async () => {
    app();
    fireEvent.click(boton("Vistas"));
    const cajon = within(screen.getByRole("dialog", { name: "Vistas" }));
    fireEvent.click(await cajon.findByRole("button", { name: "Nueva vista" }));
    const dialogo = within(screen.getByRole("dialog", { name: "Nueva vista" }));
    fireEvent.change(dialogo.getByRole("textbox", { name: /Nombre/ }), { target: { value: "Otra" } });
    fireEvent.click(dialogo.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});
