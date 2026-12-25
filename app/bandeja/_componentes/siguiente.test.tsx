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
let alDeshacer: () => Promise<unknown>;
let angosto: boolean;
/** Rutas que contestan con ese status. */
let fallas: [RegExp, number][];
/** Quién atiende la que se resuelve. */
let duenio: { estado?: string; asignado: { usuario_id: string; nombre: string } | null };
let deLaPersona: { puede_tomar: boolean; puede_reasignar: boolean };

beforeEach(() => {
  localStorage.clear();
  vaciarEntradas();
  angosto = false;
  caida = false;
  fallas = [];
  duenio = { asignado: { usuario_id: YO, nombre: "Persona uno" } };
  deLaPersona = { puede_tomar: true, puede_reasignar: true };
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: angosto && q.includes("47.99"), media: q, addEventListener: () => undefined, removeEventListener: () => undefined }));
  filas = [fila(C1, "Cliente uno"), fila(C2, "Cliente dos"), fila(C3, "Cliente tres")];
  alResolver = async () => ({});
  alDeshacer = async () => ({ sin_restaurar: [] });
  mocks.pedir.mockReset().mockImplementation(async (ruta: string) => {
    if (caida) throw new ErrorBandeja(0, null, "");
    const falla = fallas.find(([r]) => r.test(ruta));
    if (falla) throw new ErrorBandeja(falla[1], null, "");
    const [, id, sub] = /^conversaciones\/([^/]+)(?:\/(.*))?$/.exec(ruta) ?? [];
    if (sub === "resolver") {
      const r = await alResolver();
      filas = filas.filter((f) => f.id !== id);
      return r;
    }
    if (sub === "deshacer-cierre") {
      const r = await alDeshacer();
      filas = [fila(id!, "Cliente dos"), ...filas];
      return r;
    }
    if (ruta === "conversaciones") return { items: filas, siguiente: null, parcial: false };
    if (ruta === "contadores") return { mias: 1, sin_asignar: 0, equipo: 0, todas: 2, bot: 0, pospuestas: 0, no_leidas_mias: 0, permisos: deLaPersona };
    if (ruta === "presencia") return { estado: "DISPONIBLE" };
    if (["resultados", "personas", "respuestas"].includes(ruta)) return paginado([]);
    if (sub === "panel") return { tarjetas: [] };
    if (sub === "hilo") return { items: [], siguiente: null, leido_hasta: null };
    if (id && !sub) {
      const f = fila(id, { [C1]: "Cliente uno", [C2]: "Cliente dos", [C3]: "Cliente tres" }[id]!);
      return { ...f, ...duenio, canal: { ...f.canal, capacidades: { plantillas: false, adjuntos: false, imagenes_salientes: [], ventana_24h: false } }, contacto: { id: "p", nombre: f.contacto.nombre, telefono_e164: null }, permisos };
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
    expect(mocks.pedir).toHaveBeenCalledWith(`conversaciones/${C2}/deshacer-cierre`, expect.objectContaining({ metodo: "POST" }));
    expect(screen.queryByRole("button", { name: "Deshacer" })).toBeNull();
  });

  it("si deshacer falla, lo dice y se puede volver a probar", async () => {
    alDeshacer = async () => {
      throw new ErrorBandeja(409, "OTRO", "No se puede ahora.");
    };
    await abrir();
    await resolver();
    await act(async () => void fireEvent.click(await screen.findByRole("button", { name: "Deshacer" })));
    expect(screen.getByText(/No se puede ahora/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Deshacer" })).toBeEnabled();
    expect(abierta()).toBe(C3);
  });

  it("si mientras tanto ya hay otra abierta con ese cliente, deshacer lleva a esa", async () => {
    alDeshacer = async () => {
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

const boton = (name: string | RegExp) => screen.findByRole("button", { name });
const tocar = async (name: string | RegExp) => act(async () => void fireEvent.click((await boton(name)) as HTMLElement));
/** Una respuesta que llega cuando la prueba quiere. */
function tarde() {
  let soltar: (v: unknown) => void = () => undefined;
  let rechazar: (e: unknown) => void = () => undefined;
  const promesa = new Promise((ok, mal) => ((soltar = ok), (rechazar = mal)));
  return { pedir: () => promesa, soltar: () => act(async () => soltar({ sin_restaurar: [] })), rechazar: (e: unknown) => act(async () => rechazar(e)) };
}
const campo = () => screen.findByRole<HTMLTextAreaElement>("textbox", { name: "Mensaje para el cliente" });

describe("«Deshacer» que contesta tarde", () => {
  it("si mientras tanto se escribe en la abierta no la mueve: avisa, y desde el aviso se va", async () => {
    const t = tarde();
    alDeshacer = t.pedir;
    await abrir();
    await resolver();
    await titulo("Cliente tres");
    await tocar("Deshacer");
    const c = await campo();
    act(() => c.focus());
    fireEvent.keyDown(c, { key: "h" });
    fireEvent.change(c, { target: { value: "h" } });
    await t.soltar();
    expect(abierta()).toBe(C3);
    expect(c).toHaveFocus();
    expect(screen.getByText(/Reabriste la conversación de Cliente dos/)).toBeInTheDocument();
    await tocar("Ir a la conversación con Cliente dos");
    expect(abierta()).toBe(C2);
    expect(await titulo("Cliente dos")).toHaveFocus();
    expect(screen.queryByText(/Reabriste la conversación/)).toBeNull();
  });

  it("si se fue a otra, tampoco; ni cuando el cliente ya tenía otra abierta", async () => {
    const t = tarde();
    alDeshacer = t.pedir;
    await abrir();
    await resolver();
    await tocar("Deshacer");
    act(() => window.history.replaceState(null, "", `/bandeja?c=${C1}`));
    await titulo("Cliente uno");
    await t.rechazar(new ErrorBandeja(409, "HAY_OTRA_ABIERTA", "", { conversacion_id: C3 }));
    expect(abierta()).toBe(C1);
    expect(screen.getByText(/Ya hay otra conversación abierta con Cliente dos/)).toBeInTheDocument();
    await tocar("Ir a la conversación con Cliente dos");
    expect(abierta()).toBe(C3);
  });

  it.each([true, false])("si mientras tanto se resolvió otra, su aviso queda y no la mueve (sale bien: %s)", async (bien) => {
    const t = tarde();
    alDeshacer = t.pedir;
    await abrir(C1);
    await resolver();
    await titulo("Cliente dos");
    await tocar("Deshacer");
    await resolver();
    await titulo("Cliente tres");
    if (bien) await t.soltar();
    else await t.rechazar(new ErrorBandeja(409, "OTRO", "No se puede ahora."));
    expect(abierta()).toBe(C3);
    expect(screen.getByText(/Resolviste la conversación de Cliente dos/)).toBeInTheDocument();
    expect(screen.getByText(bien ? /Reabriste la conversación de Cliente uno/ : /No se pudo deshacer el cierre de la conversación de Cliente uno.*No se puede ahora/)).toBeInTheDocument();
  });
});

describe("«Deshacer» que se corta cuando ya se siguió con otra", () => {
  /** Resuelve la uno, toca «Deshacer», resuelve la dos (su aviso reemplaza al primero) y se corta la red. */
  async function cortarTarde(error: ErrorBandeja) {
    const t = tarde();
    alDeshacer = t.pedir;
    await abrir(C1);
    await resolver();
    await titulo("Cliente dos");
    await tocar("Deshacer");
    await resolver();
    await titulo("Cliente tres");
    await t.rechazar(error);
  }
  const DUDA = "No sabemos si se deshizo el cierre de la conversación de Cliente uno.";

  it("no afirma que falló, y se puede reintentar desde el aviso", async () => {
    await cortarTarde(new ErrorBandeja(0, null, ""));
    expect(screen.getByText(DUDA)).toBeInTheDocument();
    expect(abierta()).toBe(C3);
    const otra = tarde();
    alDeshacer = otra.pedir;
    await tocar("Reintentar deshacer el cierre de Cliente uno");
    expect(screen.queryByText(DUDA)).toBeNull();
    expect(screen.getByText("Deshaciendo el cierre de la conversación de Cliente uno…")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Reintentar deshacer/ })).toBeNull();
    await otra.soltar();
    expect(abierta()).toBe(C1);
    expect(screen.queryByText(/Cliente uno…/)).toBeNull();
    // El aviso de la otra que resolvió sigue ahí.
    expect(screen.getByText(/Resolviste la conversación de Cliente dos/)).toBeInTheDocument();
    expect(mocks.pedir.mock.calls.filter(([r]) => r === `conversaciones/${C1}/deshacer-cierre`)).toHaveLength(2);
  });

  it("si se vuelve a cortar, se ofrece de nuevo", async () => {
    await cortarTarde(new ErrorBandeja(503, null, ""));
    alDeshacer = async () => {
      throw new ErrorBandeja(0, null, "");
    };
    await tocar("Reintentar deshacer el cierre de Cliente uno");
    expect(screen.getByText(DUDA)).toBeInTheDocument();
    expect(await boton("Reintentar deshacer el cierre de Cliente uno")).toBeEnabled();
  });

  it("si la API contestó que no, no se ofrece", async () => {
    await cortarTarde(new ErrorBandeja(409, "NO_SE_PUEDE_DESHACER", "Ya no se puede."));
    expect(screen.getByText(/No se pudo deshacer el cierre de la conversación de Cliente uno\. Ya no se puede\./)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Reintentar deshacer/ })).toBeNull();
  });
});

describe("«Deshacer» la deja como estaba", () => {
  const LUIS = "9a1b2c3d-0000-4000-8000-000000000002";
  /** Lo que cambia quién la atiende o si está abierta, sin contar que se resolvió. */
  const cambios = () => mocks.pedir.mock.calls.flatMap(([r, o]) => (/\/(?:tomar|asignar|devolver-al-bot|reabrir|deshacer-cierre|posponer)$/.test(r) ? [[r, o.cuerpo]] : []));
  const UNO = [`conversaciones/${C2}/deshacer-cierre`, undefined];
  const deshacer = async () => {
    await abrir();
    await resolver();
    await tocar("Deshacer");
  };

  it.each([
    ["era mía", { asignado: { usuario_id: YO, nombre: "Persona uno" } }],
    ["era de otra persona", { asignado: { usuario_id: LUIS, nombre: "Luis" } }],
    ["no la tenía nadie", { asignado: null }],
    ["la tenía el bot", { estado: "BOT", asignado: null }],
  ])("%s: un solo pedido sin cuerpo, también sin permiso para tomar ni reasignar", async (_, como) => {
    duenio = como;
    deLaPersona = { puede_tomar: false, puede_reasignar: false };
    await deshacer();
    expect(cambios()).toEqual([UNO]);
    expect(abierta()).toBe(C2);
    expect(screen.queryByText(/Reabriste la conversación/)).toBeNull();
  });

  it.each([
    [{ sin_restaurar: ["PERSONA"] }, "Quien la atendía ya no está: quedó sin asignar."],
    [{ sin_restaurar: ["PERSONA"], asignado_equipo_id: "e1", estado: "HUMANO" }, "Quien la atendía ya no está: quedó en el equipo, sin nadie a cargo."],
    [{ sin_restaurar: ["PERSONA", "EQUIPO"] }, "Quien la atendía ya no está: quedó sin asignar. El equipo que la tenía ya no está activo."],
    [{ sin_restaurar: ["EQUIPO"] }, "El equipo que la tenía ya no está activo: quedó sin asignar."],
    [{ sin_restaurar: ["EQUIPO"], estado: "BOT" }, "El equipo que la tenía ya no está activo."],
    [{ sin_restaurar: ["EQUIPO", "POSPUESTA"], asignado_a: LUIS, estado: "HUMANO" }, "El equipo que la tenía ya no está activo. Ya no queda pospuesta: pasó la fecha."],
    [{ sin_restaurar: ["BOT"] }, "El bot está apagado: quedó sin asignar."],
  ])("si algo no volvió a como estaba, dice qué: %j", async (respuesta, texto) => {
    alDeshacer = async () => ({ estado: "ABIERTA", asignado_a: null, asignado_equipo_id: null, ...respuesta });
    await deshacer();
    expect(abierta()).toBe(C2);
    expect(screen.getByText(`Reabriste la conversación de Cliente dos. ${texto}`)).toBeInTheDocument();
  });

  it("si se cortó la red se puede reintentar, con el mismo pedido", async () => {
    alDeshacer = async () => {
      throw new ErrorBandeja(0, null, "");
    };
    await deshacer();
    expect(screen.getByText(/No se pudo deshacer\. Sin conexión/)).toBeInTheDocument();
    alDeshacer = async () => ({ sin_restaurar: [] });
    await tocar("Deshacer");
    expect(cambios()).toEqual([UNO, UNO]);
    expect(abierta()).toBe(C2);
  });

  it("si ya no se puede, lo dice y no lo ofrece más", async () => {
    alDeshacer = async () => {
      throw new ErrorBandeja(409, "NO_SE_PUEDE_DESHACER", "Ya no se puede deshacer este cierre: pasó el tiempo o la conversación cambió.");
    };
    await deshacer();
    expect(screen.getByText(/pasó el tiempo o la conversación cambió/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Deshacer" })).toBeNull();
    expect(abierta()).toBe(C3);
  });

  it("dice si quedó algo escrito sin enviar", async () => {
    await abrir();
    fireEvent.change(await campo(), { target: { value: "Te aviso" } });
    await resolver();
    expect(await screen.findByText(/Quedó un mensaje sin enviar/)).toBeInTheDocument();
  });
});

describe("la siguiente", () => {
  it("se elige con la lista de cuando termina de resolver", async () => {
    const t = tarde();
    alResolver = t.pedir;
    await abrir();
    await resolver();
    // Mientras tanto salieron de la lista la que se resuelve y la que seguía.
    filas = [fila(C1, "Cliente uno")];
    act(() => window.history.replaceState(null, "", `/bandeja?c=${C2}&orden=recientes`));
    await waitFor(() => expect(document.querySelectorAll("[data-fila]")).toHaveLength(1));
    await t.soltar();
    await waitFor(() => expect(abierta()).toBe(C1));
  });

  it("si no queda ninguna, el foco va al título de la lista", async () => {
    filas = [fila(C2, "Cliente dos")];
    await abrir();
    await resolver();
    await waitFor(() => expect(abierta()).toBeNull());
    await waitFor(() => expect(document.querySelector("[data-titulo-lista]")).toHaveFocus());
  });
});

describe("una falla que no es de toda la API", () => {
  const SOLO_ESTA = new RegExp(`^conversaciones/${C2}`);
  const banda = () => screen.queryByText("No hay conexión con el servidor");

  it("un 500 de una conversación muestra su error en el hilo y en el panel, y se puede reintentar", async () => {
    fallas = [[SOLO_ESTA, 500]];
    await abrir();
    expect(await screen.findByText("No pudimos traer los mensajes.")).toBeInTheDocument();
    expect(banda()).toBeNull();
    expect(screen.queryByRole("status", { name: "Cargando datos del cliente" })).toBeNull();
    expect(screen.queryByText("Cargando…")).toBeNull();
    const reintentar = screen.getAllByRole("button", { name: "Reintentar" });
    expect(reintentar.length).toBeGreaterThanOrEqual(2);
    fallas = [];
    await act(async () => reintentar.forEach((b) => fireEvent.click(b)));
    await titulo("Cliente dos");
    expect(screen.queryByText("No pudimos traer los mensajes.")).toBeNull();
  });

  it.each([502, 503, 504, 0])("con %i es que la API no contesta: un solo aviso", async (status) => {
    fallas = [[SOLO_ESTA, status]];
    await abrir();
    await waitFor(() => expect(banda()).toBeInTheDocument());
    expect(screen.getAllByRole("button", { name: "Reintentar" })).toHaveLength(1);
  });

  it("un 500 también en la lista es de toda la API", async () => {
    fallas = [[SOLO_ESTA, 500], [/^conversaciones$/, 500]];
    await abrir();
    await waitFor(() => expect(banda()).toBeInTheDocument());
  });

  it("con la API caída, un error que no es de la caída se sigue viendo", async () => {
    fallas = [[SOLO_ESTA, 503], [/^conversaciones$/, 400]];
    await abrir();
    await waitFor(() => expect(banda()).toBeInTheDocument());
    expect(screen.getByText("No pudimos leer las conversaciones.")).toBeInTheDocument();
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

  it("si solo la lista se quedó sin respuesta y las novedades llegan, lo dice la lista", async () => {
    fallas = [[/^conversaciones$/, 0]];
    await abrir();
    expect(await screen.findByText("Sin conexión. Probá de nuevo.")).toBeInTheDocument();
    expect(screen.queryByText("No hay conexión con el servidor")).toBeNull();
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
