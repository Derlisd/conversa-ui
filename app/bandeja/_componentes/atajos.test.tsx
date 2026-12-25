// @vitest-environment jsdom
/** Atajos, ayuda y paleta sobre la aplicación entera: solo es falso el cliente de la API. */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ATAJOS } from "@/lib/bandeja/atajos";
import { leerEntrada, vaciarEntradas } from "@/lib/bandeja/redactor";
import type { Contexto } from "./aplicacion";
import { AplicacionBandeja } from "./aplicacion";
import { C1, C2, C3, fila, paginado } from "./pruebas-comunes";

const mocks = vi.hoisted(() => ({ pedir: vi.fn() }));
vi.mock("@/lib/bandeja/cliente", () => ({ pedir: mocks.pedir }));
vi.mock("@/lib/bandeja/useEventosBandeja", () => ({ useEventosBandeja: () => ({ estado: "conectado", reconectar: () => undefined }) }));
vi.mock("@/app/entrar/acciones", () => ({ salir: vi.fn() }));
vi.mock("next/navigation", async () => (await import("./pruebas-comunes")).navegacionFalsa());

const YO = "9a1b2c3d-0000-4000-8000-000000000001";
const todos = { puede_tomar: true, puede_reasignar: true, puede_devolver: true, puede_responder: true, puede_resolver: true, puede_reabrir: false, puede_escribir: true };
let permisos: typeof todos;
let ventanaAbierta: boolean;
const filas = [fila(C1, "Cliente uno"), fila(C2, "Cliente dos")];
const busquedas = () => mocks.pedir.mock.calls.filter(([r, o]) => r === "conversaciones" && o?.consulta?.get("q")).map(([, o]) => `${o.consulta.get("pestania")}:${o.consulta.get("q")}`);
const escritos = (ruta: string) => mocks.pedir.mock.calls.filter(([r, o]) => r === ruta && o?.metodo === "POST").map(([, o]) => o.cuerpo);

beforeEach(() => {
  vaciarEntradas();
  permisos = { ...todos };
  ventanaAbierta = true;
  Element.prototype.scrollIntoView = () => undefined;
  mocks.pedir.mockReset().mockImplementation(async (ruta: string, o: { consulta?: URLSearchParams } = {}) => {
    if (ruta === "conversaciones") {
      if (!o.consulta?.get("q")) return { items: filas, siguiente: null, parcial: false };
      return { items: o.consulta.get("pestania") === "cerradas" ? [fila(C3, "Cliente tres", { estado: "CERRADA" })] : [filas[1]], siguiente: null, parcial: false };
    }
    if (ruta === "vistas") return [{ id: "0c1d2e3f-0000-4000-8000-000000000009", nombre: "Urgentes", filtros: { pestania: "todas" }, orden_lista: "prioridad", de_empresa: false, equipo_id: null }];
    if (ruta === "contadores") return { mias: 1, sin_asignar: 0, equipo: 0, todas: 2, bot: 0, pospuestas: 0, no_leidas_mias: 0 };
    if (ruta === "presencia") return { estado: "DISPONIBLE" };
    if (ruta === "respuestas") return paginado([{ id: "r1", atajo: "envio", titulo: "Costo de envío", texto: "x", equipo_id: null }]);
    if (ruta === "personas") return paginado([]);
    if (ruta === "equipos") return [];
    if (ruta === "resultados") return paginado([]);
    if (ruta.endsWith("/panel")) return { tarjetas: [] };
    if (ruta.endsWith("/hilo")) return { items: [], siguiente: null, leido_hasta: null };
    const id = /^conversaciones\/([^/]+)$/.exec(ruta)?.[1];
    if (!id) return {};
    const f = filas.find((x) => x.id === id) ?? fila(id, "Cliente tres");
    return {
      ...f,
      asignado: { usuario_id: YO, nombre: "Persona uno" },
      ventana: { aplica: !ventanaAbierta, abierta: ventanaAbierta, vence_en: null },
      canal: { ...f.canal, capacidades: { plantillas: false, adjuntos: false, imagenes_salientes: [], ventana_24h: false } },
      contacto: { id: "p", nombre: f.contacto.nombre, telefono_e164: null },
      permisos,
    };
  });
});

async function abrir(conversacion: string | null = C1, extra: Partial<Contexto> = {}) {
  window.history.replaceState(null, "", conversacion ? `/bandeja?c=${conversacion}` : "/bandeja");
  render(<AplicacionBandeja persona={`empresa:${YO}`} contexto={{ yo: YO, rol: "ADMIN", soloLectura: false, ...extra }} />);
  await screen.findByRole("list", { name: "Conversaciones" });
  if (conversacion) await waitFor(() => expect(screen.getAllByText(/· por Canal/).length).toBeGreaterThan(0));
  await act(async () => undefined);
}
const tecla = (key: string, extra: object = {}) => act(async () => void fireEvent.keyDown(document.activeElement ?? document.body, { key, ...extra }));
const enFila = (nombre: string) => screen.getAllByRole("button", { name: new RegExp(nombre) }).find((b) => b.dataset.fila)!;
const area = () => screen.queryByRole("textbox", { name: "Mensaje para el cliente" });

describe("atajos", () => {
  it("j y k mueven el foco por la lista sin pasarse, y Enter abre", async () => {
    await abrir(null);
    await tecla("j");
    expect(enFila("Cliente uno")).toHaveFocus();
    await tecla("j");
    await tecla("j");
    expect(enFila("Cliente dos")).toHaveFocus();
    await tecla("k");
    expect(enFila("Cliente uno")).toHaveFocus();
    await tecla("j");
    // Sin foco en la fila (la lista se volvió a dibujar), abre la última en la que se estuvo.
    act(() => enFila("Cliente dos").blur());
    await tecla("Enter");
    expect(window.location.search).toBe(`?c=${C2}`);
  });

  it("Enter leyendo el hilo no salta a la fila en la que se estuvo antes", async () => {
    await abrir(null);
    await tecla("j");
    fireEvent.click(enFila("Cliente dos"));
    await act(async () => undefined);
    act(() => screen.getByRole("log").focus());
    await tecla("Enter");
    act(() => (document.activeElement as HTMLElement).blur());
    await tecla("Enter");
    expect(window.location.search).toBe(`?c=${C2}`);
  });

  it("desde la abierta, j sigue por la de abajo", async () => {
    await abrir(C1);
    await tecla("j");
    expect(enFila("Cliente dos")).toHaveFocus();
  });

  it("r y n llevan a escribir, sin escribir la letra; ahí los atajos callan y Escape los devuelve", async () => {
    await abrir();
    await tecla("r");
    expect(area()).toHaveFocus();
    await tecla("n");
    expect(area()).toHaveFocus();
    await tecla("Escape");
    await tecla("n");
    expect(screen.getByRole("textbox", { name: "Nota interna" })).toHaveFocus();
  });

  it("si el foco se va solo mientras se escribe, lo que se sigue tecleando no es un atajo", async () => {
    await abrir();
    await tecla("r");
    await tecla("h");
    act(() => document.querySelector<HTMLElement>("[data-conversacion] h2")!.focus());
    for (const t of ["o", "r", "e", "j", "Enter"]) await tecla(t);
    expect(document.querySelector("[data-conversacion] h2")).toHaveFocus();
    expect(screen.queryByRole("dialog")).toBeNull();
    // Un gesto propio (o una pausa) y vuelven a andar.
    fireEvent.pointerDown(document.body);
    await tecla("j");
    expect(enFila("Cliente dos")).toHaveFocus();
  });

  it("/ abre el redactor con las respuestas rápidas, también desde la nota y con algo escrito", async () => {
    await abrir();
    await tecla("r");
    fireEvent.change(area()!, { target: { value: "Hola" } });
    await tecla("Escape");
    await tecla("n");
    await tecla("Escape");
    await tecla("/");
    expect(area()).toHaveFocus();
    expect(area()).toHaveValue("Hola /");
    expect(leerEntrada(`${YO}:${C1}`).borrador.nota).toBe("");
    expect(await screen.findByRole("option", { name: /Costo de envío/ })).toBeInTheDocument();
    await tecla("Escape");
    expect(area()).toHaveValue("Hola");
  });

  it("con la ventana cerrada / no escribe nada", async () => {
    ventanaAbierta = false;
    await abrir();
    await tecla("/");
    expect(leerEntrada(`${YO}:${C1}`).borrador.texto).toBe("");
  });

  it("Ctrl+J pide una sugerencia desde cualquier lado, y la paleta la ofrece solo si se puede escribir", async () => {
    await abrir();
    await tecla("j", { ctrlKey: true });
    expect(area()).toHaveFocus();
    expect(escritos(`conversaciones/${C1}/borrador`)).toEqual([{}]);
    ventanaAbierta = false;
    cleanup();
    await abrir(C2);
    await tecla("k", { ctrlKey: true });
    expect(screen.queryByRole("option", { name: /Sugerir/ })).toBeNull();
  });

  it.each([
    ["e", "Resolver la conversación"],
    ["a", "Asignar la conversación"],
    ["p", "Posponer"],
  ])("%s abre «%s»", async (k, titulo) => {
    await abrir();
    await tecla(k);
    expect(screen.getByRole("dialog", { name: titulo })).toBeInTheDocument();
  });

  it("resolver por teclado manda lo que se veía", async () => {
    await abrir();
    await tecla("e");
    const dialogo = screen.getByRole("dialog", { name: "Resolver la conversación" });
    fireEvent.click(await within(dialogo).findByRole("button", { name: "Resolver" }));
    await waitFor(() => expect(escritos(`conversaciones/${C1}/resolver`)).toEqual([{ ultimo_entrante_visto: `m-${C1}`, asignado_visto: YO }]));
  });

  it.each([
    ["sin conversación", null, {}, {}],
    ["en solo lectura", C1, { soloLectura: true }, {}],
    ["sin el permiso", C1, {}, { puede_resolver: false, puede_reasignar: false, puede_escribir: false, puede_responder: false }],
  ])("%s no hacen nada", async (_, conversacion, contexto, sin) => {
    permisos = { ...todos, ...sin };
    await abrir(conversacion, contexto);
    for (const k of ["e", "a", "p", "r", "n", "/"]) await tecla(k);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(document.body);
  });

  it("? muestra todos los atajos", async () => {
    await abrir(null);
    await tecla("?", { shiftKey: true });
    const ayuda = within(screen.getByRole("dialog", { name: "Atajos de teclado" }));
    for (const a of ATAJOS) expect(ayuda.getByText(a.titulo)).toBeInTheDocument();
    expect(ayuda.getByText("Ctrl K")).toBeInTheDocument();
  });
});

describe("paleta", () => {
  const elegir = async (nombre: string | RegExp) => {
    fireEvent.click(await screen.findByRole("option", { name: nombre }));
    // Lo elegido corre con la paleta ya cerrada.
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Paleta de comandos" })).toBeNull());
    await act(() => new Promise((r) => setTimeout(r, 10)));
  };
  const buscar = (q: string) => fireEvent.change(screen.getByRole("combobox"), { target: { value: q } });

  it("Ctrl+K la abre también mientras se escribe, sin que lo tome el navegador; y el botón de la cabecera", async () => {
    await abrir();
    await tecla("r");
    expect(fireEvent.keyDown(area()!, { key: "k", ctrlKey: true })).toBe(false);
    expect(screen.getByRole("dialog", { name: "Paleta de comandos" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cerrar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    fireEvent.click(screen.getByRole("button", { name: "Buscar o ejecutar un comando" }));
    expect(screen.getByRole("dialog", { name: "Paleta de comandos" })).toBeInTheDocument();
  });

  it("busca en las abiertas y en las cerradas, y va a la elegida", async () => {
    await abrir(null);
    await tecla("k", { metaKey: true });
    buscar("cliente");
    expect(await screen.findByRole("option", { name: /Cliente dos/ })).toBeInTheDocument();
    expect(busquedas()).toEqual(["todas:cliente", "cerradas:cliente"]);
    await elegir(/Cliente tres.*Cerrada/);
    expect(window.location.search).toBe(`?c=${C3}`);
  });

  it("cambia de pestaña y de vista", async () => {
    await abrir(null);
    await tecla("k", { ctrlKey: true });
    await elegir("Pospuestas");
    expect(window.location.search).toBe("?p=pospuestas");
    await tecla("k", { ctrlKey: true });
    await elegir("Urgentes");
    expect(window.location.search).toContain("vista=");
  });

  it("ofrece solo lo que se puede hacer con la abierta, y lo hace", async () => {
    permisos = { ...todos, puede_reasignar: false };
    await abrir();
    await tecla("k", { ctrlKey: true });
    const nombres = within(screen.getByRole("group", { name: "Esta conversación" })).getAllByRole("option").map((o) => o.firstChild!.textContent);
    // Es mía: no se ofrece tomarla.
    expect(nombres).toEqual(["Responder", "Nota interna", "Respuestas rápidas", "Sugerir una respuesta con IA", "Posponer", "Devolver al bot", "Etiquetar", "Resolver"]);
    await elegir(/^Resolver/);
    expect(screen.getByRole("dialog", { name: "Resolver la conversación" })).toBeInTheDocument();
  });

  it("sin conversación no hay acciones, y en solo lectura tampoco", async () => {
    await abrir(C1, { soloLectura: true });
    await tecla("k", { ctrlKey: true });
    expect(screen.queryByRole("group", { name: "Esta conversación" })).toBeNull();
    await elegir(/Atajos de teclado/);
    expect(screen.getByRole("dialog", { name: "Atajos de teclado" })).toBeInTheDocument();
  });
});
