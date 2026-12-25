// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorBandeja } from "@/lib/bandeja/errores";
import type { FilaBandeja } from "@/lib/bandeja/tipos";
import { AplicacionBandeja } from "./aplicacion";
import { C1, C2, C3, fila, paginado, U1 } from "./pruebas-comunes";

const mocks = vi.hoisted(() => ({ pedir: vi.fn() }));
vi.mock("@/lib/bandeja/cliente", () => ({ pedir: mocks.pedir }));
vi.mock("@/app/entrar/acciones", () => ({ salir: vi.fn() }));
vi.mock("next/navigation", async () => (await import("./pruebas-comunes")).navegacionFalsa());

const E1 = "1d9c7a10-5b2e-4a77-9a54-6f0b2f2c9a11";
const R1 = "8e0d9f87-2c9f-4eee-8bcb-3a7c9a9d6b88";

let items: FilaBandeja[];
let permisos: object | null;
let siguiente: string | null;
let responderMasivo: (cuerpo: { ids: string[] }) => unknown;
let enviados: unknown[];
beforeEach(() => {
  window.history.replaceState(null, "", "/bandeja");
  items = [fila(C1, "Cliente uno", { asignado: { usuario_id: U1, nombre: "Persona uno" } }), fila(C2, "Cliente dos", { ultimo_entrante_id: null }), fila(C3, "Cliente tres")];
  siguiente = null;
  permisos = null;
  enviados = [];
  responderMasivo = ({ ids }) => ({ resultados: ids.map((id) => ({ id, ok: true })) });
  mocks.pedir.mockReset().mockImplementation(async (ruta: string, o: { cuerpo?: { ids: string[] }; consulta?: URLSearchParams } = {}) => {
    if (ruta === "masivo") {
      enviados.push(o.cuerpo);
      const r = await responderMasivo(o.cuerpo!);
      if (r instanceof Error) throw r;
      return r;
    }
    if (ruta === "conversaciones") return o.consulta!.has("cursor") ? { items: [fila(U1, "Cliente de la página dos")], siguiente: null, parcial: false } : { items, siguiente, parcial: false };
    if (ruta === "contadores") return { mias: 3, ...(permisos && { permisos }) };
    if (ruta === "vistas" || ruta === "canales") return [];
    if (ruta === "equipos") return [];
    if (ruta === "personas") return paginado([{ usuario_id: U1, nombre: "Persona uno", rol: "AGENTE", estado: "DISPONIBLE", conectado: true, equipos: [] }]);
    if (ruta === "etiquetas") return paginado([{ id: E1, nombre: "Reclamo", color: "#d97706", usos: 1 }]);
    if (ruta === "resultados") return paginado([{ id: R1, nombre: "Vendido", orden: 1, activo: true }]);
    throw new Error(ruta);
  });
});

const app = (soloLectura = false) => render(<AplicacionBandeja persona="empresa:yo" contexto={{ yo: "yo", rol: "AGENTE", soloLectura }} />);
const boton = (nombre: RegExp | string) => screen.getByRole("button", { name: nombre });
const casilla = (nombre: string) => screen.getByRole("checkbox", { name: `Seleccionar la conversación de ${nombre}` });
const marcar = (...nombres: string[]) => nombres.forEach((n) => fireEvent.click(casilla(n)));
const cargada = () => screen.findByRole("checkbox", { name: "Seleccionar la conversación de Cliente uno" });
const barra = () => within(screen.getByRole("region", { name: "Acciones sobre la selección" }));
const lecturas = () => mocks.pedir.mock.calls.filter(([r]) => r === "conversaciones").length;
const resolver = async () => {
  fireEvent.click(barra().getByRole("button", { name: "Resolver" }));
  const dialogo = within(screen.getByRole("dialog"));
  fireEvent.click(dialogo.getByRole("button", { name: /^Resolver/ }));
};

describe("selección", () => {
  it("sin nada marcado no hay barra; con una aparecen Asignar, Etiquetar y Resolver", async () => {
    app();
    await cargada();
    expect(screen.queryByRole("region", { name: "Acciones sobre la selección" })).not.toBeInTheDocument();
    marcar("Cliente uno");
    expect(barra().getByText("1 seleccionada")).toBeInTheDocument();
    for (const n of ["Asignar", "Etiquetar", "Resolver"]) expect(barra().getByRole("button", { name: n })).toBeInTheDocument();
    fireEvent.click(barra().getByRole("button", { name: "Quitar la selección" }));
    expect(casilla("Cliente uno")).not.toBeChecked();
  });

  it("si la persona no puede reasignar no se ofrece Asignar; lo demás sí", async () => {
    permisos = { puede_tomar: true, puede_reasignar: false };
    app();
    await cargada();
    marcar("Cliente uno");
    await waitFor(() => expect(barra().queryByRole("button", { name: "Asignar" })).not.toBeInTheDocument());
    for (const n of ["Etiquetar", "Resolver"]) expect(barra().getByRole("button", { name: n })).toBeInTheDocument();
  });

  it("en solo lectura no hay casillas", async () => {
    app(true);
    await screen.findByRole("button", { name: /Cliente uno/ });
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Seleccionar varias" })).not.toBeInTheDocument();
  });

  it("teclado: «x» marca la fila enfocada y Escape suelta todo", async () => {
    app();
    await cargada();
    fireEvent.keyDown(boton(/^Cliente dos/), { key: "x" });
    expect(casilla("Cliente dos")).toBeChecked();
    fireEvent.keyDown(boton(/^Cliente dos/), { key: "Escape" });
    expect(casilla("Cliente dos")).not.toBeChecked();
  });

  it("Mayús + clic marca el tramo", async () => {
    app();
    await cargada();
    marcar("Cliente uno");
    fireEvent.click(casilla("Cliente tres"), { shiftKey: true });
    expect(barra().getByText("3 seleccionadas")).toBeInTheDocument();
  });

  it("tope 100", async () => {
    items = Array.from({ length: 101 }, (_, i) => fila(`00000000-0000-4000-8000-${String(i).padStart(12, "0")}`, `Cliente ${i}`));
    app();
    await screen.findByRole("checkbox", { name: "Seleccionar la conversación de Cliente 0" });
    marcar("Cliente 100");
    fireEvent.click(barra().getByRole("button", { name: "Marcar las cargadas" }));
    expect(barra().getByText("100 seleccionadas")).toBeInTheDocument();
    expect(barra().getByText("El máximo son 100 por vez")).toBeInTheDocument();
  });

  it("sobrevive a otra página y a una recarga, sin cambiar de lugar", async () => {
    siguiente = "cur";
    app();
    await cargada();
    marcar("Cliente dos");
    fireEvent.click(boton("Cargar más"));
    await screen.findByText("Cliente de la página dos");
    expect(casilla("Cliente dos")).toBeChecked();
  });
});

describe("acciones", () => {
  it("manda `vistos` de cada marcada tal como se veía al marcarla", async () => {
    app();
    await cargada();
    marcar("Cliente uno", "Cliente dos");
    await resolver();
    await waitFor(() => expect(enviados).toHaveLength(1));
    expect(enviados[0]).toEqual({
      ids: [C1, C2],
      accion: "resolver",
      vistos: [
        { id: C1, ultimo_entrante_visto: `m-${C1}`, asignado_visto: U1 },
        { id: C2, ultimo_entrante_visto: null, asignado_visto: null },
      ],
    });
  });

  it("todo bien: lo dice, suelta la selección y relee la lista", async () => {
    app();
    await cargada();
    marcar("Cliente uno", "Cliente dos");
    const antes = lecturas();
    await resolver();
    expect(await screen.findByText("2 listas")).toBeInTheDocument();
    expect(casilla("Cliente uno")).not.toBeChecked();
    expect(lecturas()).toBeGreaterThan(antes);
    fireEvent.click(boton("Cerrar el resultado"));
    expect(screen.queryByText("2 listas")).not.toBeInTheDocument();
  });

  it("dos ok y uno con error: «2 listas, 1 sin cambios», la fallida queda marcada con su motivo", async () => {
    responderMasivo = () => ({
      resultados: [{ id: C1, ok: true }, { id: C2, ok: false, codigo: "MENSAJE_NUEVO", message: "Llegó un mensaje nuevo del cliente." }, { id: C3, ok: true }],
    });
    app();
    await cargada();
    marcar("Cliente uno", "Cliente dos", "Cliente tres");
    await resolver();
    expect(await screen.findByText("2 listas, 1 sin cambios")).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Sin cambios" })).toHaveTextContent("Cliente dos: Llegó un mensaje nuevo del cliente.");
    expect(casilla("Cliente dos")).toBeChecked();
    expect(casilla("Cliente uno")).not.toBeChecked();
    expect(barra().getByText("1 seleccionada")).toBeInTheDocument();
  });

  it("la fallida por un mensaje nuevo, ya releída, se confirma con lo que ahora se ve", async () => {
    responderMasivo = ({ ids }) => ({ resultados: ids.map((id) => ({ id, ok: false, codigo: "MENSAJE_NUEVO", message: "Llegó un mensaje nuevo." })) });
    app();
    await cargada();
    marcar("Cliente uno");
    items = [fila(C1, "Cliente uno", { ultimo_entrante_id: "m-nuevo" })];
    const antes = lecturas();
    await resolver();
    await waitFor(() => expect(lecturas()).toBeGreaterThan(antes));
    await act(async () => undefined);
    await resolver();
    await waitFor(() => expect(enviados).toHaveLength(2));
    expect((enviados[1] as { vistos: unknown[] }).vistos).toEqual([{ id: C1, ultimo_entrante_visto: "m-nuevo", asignado_visto: null }]);
  });

  it("si se recarga sin haber pedido nada, `vistos` sigue siendo lo que se vio al marcar", async () => {
    responderMasivo = ({ ids }) => ({ resultados: ids.map((id) => ({ id, ok: false, codigo: "ERROR_INTERNO", message: "No se pudo." })) });
    app();
    await cargada();
    marcar("Cliente dos");
    items = [fila(C1, "Cliente uno"), fila(C2, "Cliente dos", { ultimo_entrante_id: "m-otro" })];
    marcar("Cliente uno");
    await resolver();
    await waitFor(() => expect(enviados).toHaveLength(1));
    expect((enviados[0] as { vistos: { ultimo_entrante_visto: string | null }[] }).vistos[0].ultimo_entrante_visto).toBeNull();
  });

  it("asignar a una persona", async () => {
    app();
    await cargada();
    marcar("Cliente tres");
    fireEvent.click(barra().getByRole("button", { name: "Asignar" }));
    const dialogo = within(screen.getByRole("dialog", { name: /Asignar/ }));
    expect(dialogo.getByRole("button", { name: "Asignar" })).toBeDisabled();
    fireEvent.click(await dialogo.findByRole("button", { name: /Persona uno/ }));
    fireEvent.click(dialogo.getByRole("button", { name: "Asignar" }));
    await waitFor(() => expect(enviados).toHaveLength(1));
    expect(enviados[0]).toMatchObject({ ids: [C3], accion: "asignar", usuario_id: U1, vistos: [{ id: C3 }] });
    expect(enviados[0]).not.toHaveProperty("equipo_id");
  });

  it.each([
    ["Agregar", "agregar"],
    ["Quitar", "quitar"],
  ])("etiquetar: %s", async (nombre, modo) => {
    app();
    await cargada();
    marcar("Cliente tres");
    fireEvent.click(barra().getByRole("button", { name: "Etiquetar" }));
    const dialogo = within(screen.getByRole("dialog", { name: /Etiquetar/ }));
    fireEvent.click(dialogo.getByRole("button", { name: nombre }));
    fireEvent.click(await dialogo.findByRole("button", { name: "Reclamo" }));
    fireEvent.click(dialogo.getByRole("button", { name: new RegExp(`^${nombre} etiqueta`) }));
    await waitFor(() => expect(enviados).toHaveLength(1));
    expect(enviados[0]).toMatchObject({ accion: "etiquetar", etiqueta_ids: [E1], modo_etiquetas: modo, vistos: [{ id: C3 }] });
  });

  it("resolver con resultado", async () => {
    app();
    await cargada();
    marcar("Cliente tres");
    fireEvent.click(barra().getByRole("button", { name: "Resolver" }));
    const dialogo = within(screen.getByRole("dialog"));
    fireEvent.click(await dialogo.findByRole("button", { name: "Vendido" }));
    fireEvent.click(dialogo.getByRole("button", { name: /^Resolver/ }));
    await waitFor(() => expect(enviados[0]).toMatchObject({ resultado_id: R1 }));
  });

  it("doble clic manda una sola vez; si falla todo el pedido se dice y la selección queda", async () => {
    let contestar!: (v: unknown) => void;
    responderMasivo = () => new Promise((si) => (contestar = si));
    app();
    await cargada();
    marcar("Cliente uno");
    fireEvent.click(barra().getByRole("button", { name: "Resolver" }));
    const dialogo = within(screen.getByRole("dialog"));
    fireEvent.click(dialogo.getByRole("button", { name: /^Resolver/ }));
    fireEvent.click(dialogo.getByRole("button", { name: /Resolviendo|^Resolver/ }));
    expect(enviados).toHaveLength(1);
    await act(async () => contestar(new ErrorBandeja(0, null, "")));
    expect(dialogo.getByText("Sin conexión. Probá de nuevo.")).toBeInTheDocument();
    // El cambio pudo haberse aplicado igual: la lista se relee.
    await waitFor(() => expect(lecturas()).toBeGreaterThan(1));
    fireEvent.click(dialogo.getByRole("button", { name: "Cancelar" }));
    expect(casilla("Cliente uno")).toBeChecked();
  });
});

describe("modo selección, para el celular", () => {
  it("«Seleccionar varias» muestra todas las casillas y volver a tocarlo suelta", async () => {
    app();
    await cargada();
    fireEvent.click(boton("Seleccionar varias"));
    expect(casilla("Cliente uno")).not.toHaveClass("opacity-0");
    marcar("Cliente uno");
    fireEvent.click(boton("Seleccionar varias"));
    expect(casilla("Cliente uno")).not.toBeChecked();
    expect(casilla("Cliente uno")).toHaveClass("opacity-0");
  });
});

describe("respuesta tardía", () => {
  it("si la lista cambió mientras tanto, no se pintan filas de la consulta anterior", async () => {
    let contestar!: (v: unknown) => void;
    responderMasivo = () => new Promise((si) => (contestar = si));
    app();
    await cargada();
    marcar("Cliente uno");
    await resolver();
    items = [fila(C2, "Cliente dos")];
    // El Atrás del navegador cambia la lista con el diálogo abierto.
    act(() => window.history.pushState(null, "", "/bandeja?p=todas"));
    await act(async () => contestar({ resultados: [{ id: C1, ok: true }] }));
    expect(await screen.findByText("1 lista")).toBeInTheDocument();
    const ultima = mocks.pedir.mock.calls.filter(([r]) => r === "conversaciones").at(-1)![1].consulta as URLSearchParams;
    expect(ultima.get("pestania")).toBe("todas");
    expect(screen.queryByRole("button", { name: /^Cliente uno/ })).not.toBeInTheDocument();
  });
});
