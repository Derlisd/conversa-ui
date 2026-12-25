// @vitest-environment jsdom
/** Al resolver se pasa a la siguiente de la lista, se puede deshacer, y una caída de la API se dice una sola vez. */
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cambiarPreferencia } from "@/lib/bandeja/avisos";
import { ErrorBandeja } from "@/lib/bandeja/errores";
import { vaciarEntradas } from "@/lib/bandeja/redactor";
import type { FilaBandeja } from "@/lib/bandeja/tipos";
import { AplicacionBandeja } from "./aplicacion";
import { C1, C2, C3, fila, paginado } from "./pruebas-comunes";

const mocks = vi.hoisted(() => ({ pedir: vi.fn() }));
vi.mock("@/lib/bandeja/cliente", () => ({ pedir: mocks.pedir }));
vi.mock("@/lib/bandeja/useEventosBandeja", () => ({ useEventosBandeja: () => ({ estado: "conectado", reconectar: () => undefined }) }));
vi.mock("@/app/entrar/acciones", () => ({ salir: vi.fn() }));
vi.mock("next/navigation", async () => (await import("./pruebas-comunes")).navegacionFalsa());

const YO = "9a1b2c3d-0000-4000-8000-000000000001";
const permisos = { puede_tomar: false, puede_reasignar: true, puede_devolver: true, puede_responder: true, puede_resolver: true, puede_reabrir: false, puede_escribir: true };
let filas: FilaBandeja[];
let caida: boolean;
let alResolver: () => Promise<unknown>;
let alReabrir: () => Promise<unknown>;
let angosto: boolean;

beforeEach(() => {
  localStorage.clear();
  vaciarEntradas();
  angosto = false;
  caida = false;
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: angosto && q.includes("47.99"), media: q, addEventListener: () => undefined, removeEventListener: () => undefined }));
  filas = [fila(C1, "Cliente uno"), fila(C2, "Cliente dos"), fila(C3, "Cliente tres")];
  alResolver = async () => ({});
  alReabrir = async () => ({});
  mocks.pedir.mockReset().mockImplementation(async (ruta: string) => {
    if (caida) throw new ErrorBandeja(0, null, "");
    const [, id, sub] = /^conversaciones\/([^/]+)(?:\/(.*))?$/.exec(ruta) ?? [];
    if (sub === "resolver") {
      const r = await alResolver();
      filas = filas.filter((f) => f.id !== id);
      return r;
    }
    if (sub === "reabrir") {
      const r = await alReabrir();
      filas = [fila(id!, "Cliente dos"), ...filas];
      return r;
    }
    if (ruta === "conversaciones") return { items: filas, siguiente: null, parcial: false };
    if (ruta === "contadores") return { mias: 1, sin_asignar: 0, equipo: 0, todas: 2, bot: 0, pospuestas: 0, no_leidas_mias: 0 };
    if (ruta === "presencia") return { estado: "DISPONIBLE" };
    if (["resultados", "personas", "respuestas"].includes(ruta)) return paginado([]);
    if (sub === "panel") return { tarjetas: [] };
    if (sub === "hilo") return { items: [], siguiente: null, leido_hasta: null };
    if (id && !sub) {
      const f = fila(id, { [C1]: "Cliente uno", [C2]: "Cliente dos", [C3]: "Cliente tres" }[id]!);
      return { ...f, asignado: { usuario_id: YO, nombre: "Persona uno" }, canal: { ...f.canal, capacidades: { plantillas: false, adjuntos: false, imagenes_salientes: [], ventana_24h: false } }, contacto: { id: "p", nombre: f.contacto.nombre, telefono_e164: null }, permisos };
    }
    return [];
  });
});
afterEach(() => vi.unstubAllGlobals());

const abierta = () => new URLSearchParams(window.location.search).get("c");
/** El nombre de la conversación abierta (el panel del cliente también lo tiene). */
const titulo = (nombre: string) =>
  waitFor(() => {
    const h2 = document.querySelector<HTMLElement>("[data-conversacion] h2")!;
    expect(h2).toHaveTextContent(nombre);
    return h2;
  });
async function abrir(id: string | null = C2) {
  window.history.replaceState(null, "", id ? `/bandeja?c=${id}` : "/bandeja");
  render(<AplicacionBandeja persona={`empresa:${YO}`} contexto={{ yo: YO, rol: "ADMIN", soloLectura: false }} />);
  await act(async () => undefined);
}
async function resolver() {
  fireEvent.click((await screen.findAllByRole("button", { name: "Resolver" }))[0]);
  const confirmar = await within(screen.getByRole("dialog")).findByRole("button", { name: "Resolver" });
  await act(async () => void fireEvent.click(confirmar));
}

describe("después de resolver", () => {
  it("abre la siguiente en el orden de la lista, con el foco en su nombre", async () => {
    await abrir();
    await resolver();
    await waitFor(() => expect(abierta()).toBe(C3));
    expect(await titulo("Cliente tres")).toHaveFocus();
    expect(screen.getByText(/Resolviste la conversación de Cliente dos/)).toBeInTheDocument();
  });

  it("si era la última de la lista, la que queda", async () => {
    await abrir(C3);
    await resolver();
    await waitFor(() => expect(abierta()).toBe(C1));
  });

  it("si no queda ninguna lo dice, y se puede deshacer", async () => {
    filas = [fila(C2, "Cliente dos")];
    await abrir();
    await resolver();
    await waitFor(() => expect(abierta()).toBeNull());
    expect(await screen.findByText("No queda ninguna en esta lista")).toBeInTheDocument();
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Deshacer" })));
    expect(abierta()).toBe(C2);
    expect(mocks.pedir).toHaveBeenCalledWith(`conversaciones/${C2}/reabrir`, expect.objectContaining({ metodo: "POST" }));
    expect(screen.queryByRole("button", { name: "Deshacer" })).toBeNull();
  });

  it("si deshacer falla, lo dice y se puede volver a probar", async () => {
    alReabrir = async () => {
      throw new ErrorBandeja(409, "OTRO", "No se puede reabrir ahora.");
    };
    await abrir();
    await resolver();
    await act(async () => void fireEvent.click(await screen.findByRole("button", { name: "Deshacer" })));
    expect(screen.getByText(/No se puede reabrir ahora/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Deshacer" })).toBeEnabled();
    expect(abierta()).toBe(C3);
  });

  it("si mientras tanto ya hay otra abierta con ese cliente, deshacer lleva a esa", async () => {
    alReabrir = async () => {
      throw new ErrorBandeja(409, "HAY_OTRA_ABIERTA", "", { conversacion_id: C1 });
    };
    await abrir();
    await resolver();
    await act(async () => void fireEvent.click(await screen.findByRole("button", { name: "Deshacer" })));
    expect(abierta()).toBe(C1);
    expect(await screen.findByText(/Ya había otra conversación abierta con este cliente/)).toBeInTheDocument();
  });

  it("en el teléfono vuelve a la lista", async () => {
    angosto = true;
    await abrir();
    await resolver();
    await waitFor(() => expect(abierta()).toBeNull());
    expect(screen.getByRole("button", { name: "Deshacer" })).toBeInTheDocument();
  });

  it("si resolver falla se queda donde estaba", async () => {
    alResolver = async () => {
      throw new ErrorBandeja(409, "OTRO", "No se pudo.");
    };
    await abrir();
    await resolver();
    expect(await screen.findByText("No se pudo.")).toBeInTheDocument();
    expect(abierta()).toBe(C2);
    expect(screen.queryByRole("button", { name: "Deshacer" })).toBeNull();
  });

  it("si la persona ya se fue a otra, no la mueve", async () => {
    let terminar: (v: unknown) => void = () => undefined;
    alResolver = () => new Promise((ok) => (terminar = ok));
    await abrir();
    await resolver();
    act(() => window.history.replaceState(null, "", `/bandeja?c=${C1}`));
    await titulo("Cliente uno");
    await act(async () => terminar({}));
    expect(abierta()).toBe(C1);
  });

  it("se apaga desde el mismo diálogo, y queda guardado para esa persona", async () => {
    await abrir();
    fireEvent.click(screen.getAllByRole("button", { name: "Resolver" })[0]);
    const opcion = await within(screen.getByRole("dialog")).findByRole("checkbox", { name: /Al resolver/ });
    expect(opcion).toBeChecked();
    fireEvent.click(opcion);
    await act(async () => void fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Resolver" })));
    expect(abierta()).toBe(C2);
    expect(localStorage.getItem(`bandeja:avisos:${YO}`)).toContain('"siguiente":false');
    cambiarPreferencia({ siguiente: true });
  });
});

describe("con la API caída", () => {
  it("lo dice una sola vez, y reintentar trae todo", async () => {
    caida = true;
    await abrir();
    expect(await screen.findByText("No hay conexión con el servidor")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Reintentar" })).toHaveLength(1);
    expect(screen.queryByText(/Sin conexión/)).toBeNull();
    caida = false;
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Reintentar" })));
    await titulo("Cliente dos");
    expect(within(screen.getByRole("list", { name: "Conversaciones" })).getAllByRole("listitem")).toHaveLength(3);
    await waitFor(() => expect(screen.queryByText("No hay conexión con el servidor")).toBeNull());
    expect(screen.queryByRole("button", { name: "Reintentar" })).toBeNull();
  });

  it("si solo falló una parte, el error es de esa parte", async () => {
    const normal = mocks.pedir.getMockImplementation()!;
    mocks.pedir.mockImplementation(async (ruta: string, o: unknown) => {
      if (ruta === "vistas") throw new ErrorBandeja(500, null, "");
      return normal(ruta, o);
    });
    await abrir();
    await titulo("Cliente dos");
    expect(within(screen.getAllByRole("region", { name: "Vistas guardadas" })[0]).getByRole("button", { name: "Reintentar" })).toBeInTheDocument();
    expect(screen.queryByText("No hay conexión con el servidor")).toBeNull();
  });
});
