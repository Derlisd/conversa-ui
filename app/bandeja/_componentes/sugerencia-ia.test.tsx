// @vitest-environment jsdom
/** La sugerencia de la IA dentro del redactor: una vista previa que nunca es el valor del campo hasta aceptarla. */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createRef } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorBandeja } from "@/lib/bandeja/errores";
import { hayAlgoSinEnviar, leerEntrada, vaciarEntradas } from "@/lib/bandeja/redactor";
import type { DetalleConversacion } from "@/lib/bandeja/tipos";
import { Redactor, type RefRedactor } from "./redactor";

const mocks = vi.hoisted(() => ({ pedir: vi.fn() }));
vi.mock("@/lib/bandeja/cliente", () => ({ pedir: mocks.pedir }));

const permisos = { puede_tomar: false, puede_reasignar: false, puede_devolver: false, puede_responder: true, puede_resolver: true, puede_reabrir: false, puede_escribir: true };
const detalle = (x: object = {}) =>
  ({
    id: "a",
    estado: "HUMANO",
    contacto: { id: "p", nombre: "Cliente", telefono_e164: null },
    canal: { id: "k", nombre: "Canal", tipo: "WHATSAPP", capacidades: { plantillas: false, adjuntos: true, imagenes_salientes: ["image/png"], ventana_24h: true } },
    asignado: { usuario_id: "yo", nombre: "Persona uno" },
    ultimo_entrante_id: "e1",
    ultimo_mensaje_en: "t1",
    permisos,
    brief: null,
    ...x,
  }) as unknown as DetalleConversacion;
const ABIERTA = { aplica: false, abierta: true, vence_en: null };
const SIN_PLANTILLAS = { plantillas: null, ventana: null, cargando: false, error: null, recargar: vi.fn() };
const ref = createRef<RefRedactor>();
const ui = (d = detalle(), ventana = ABIERTA) => <Redactor key="yo:a" llave="yo:a" yo="yo" detalle={d} ventana={ventana} plantillas={SIN_PLANTILLAS} vistoHasta={null} onEnviado={vi.fn()} ref={ref} />;

let borrador: () => unknown;
const pedidos = (r = "conversaciones/a/borrador") => mocks.pedir.mock.calls.filter(([ruta]) => ruta === r);
beforeEach(() => {
  vaciarEntradas();
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: false, media: q }));
  borrador = () => ({ borrador: { uso_id: "u1", texto: "Te confirmo: sale 1.200", no_verificados: ["1.200"] }, motivo: null });
  mocks.pedir.mockReset().mockImplementation(async (ruta: string) => {
    const r = await (ruta.endsWith("/borrador") ? borrador() : ruta.endsWith("/mensajes") ? { id: "m1", estado: "ENCOLADO", fecha: new Date().toISOString(), autor_usuario_id: "yo" } : undefined);
    if (r instanceof Error) throw r;
    return r;
  });
});
const campo = () => screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Mensaje para el cliente" });
const boton = (name: string | RegExp) => screen.queryByRole("button", { name });
const previa = () => screen.queryByText("Te confirmo: sale 1.200", { selector: "div" });
const conSugerencia = async (d?: DetalleConversacion) => {
  const r = render(ui(d));
  await waitFor(() => expect(previa()).toBeInTheDocument(), { timeout: 3000 });
  return r;
};

describe("cuándo se pide sola", () => {
  const DEL_BOT = { ultimo_mensaje: { direccion: "SALIENTE", tipo: "TEXTO", texto: "Te paso con una persona", es_audio: false, fecha: "t2" }, ultimo_mensaje_en: "t2" };

  it("si el bot habló último y nadie contestó, también; y que el bot escriba después no la borra ni pide otra", async () => {
    const { rerender } = await conSugerencia(detalle({ ...DEL_BOT, entrante_pendiente_id: "e1", ultima_respuesta_humana_en: null }));
    rerender(ui(detalle({ ...DEL_BOT, ultimo_mensaje_en: "t3", entrante_pendiente_id: "e1", ultima_respuesta_humana_en: null })));
    expect(previa()).toBeInTheDocument();
    // Contestó otra persona.
    rerender(ui(detalle({ ...DEL_BOT, ultimo_mensaje_en: "t4", entrante_pendiente_id: null, ultima_respuesta_humana_en: "t4" })));
    expect(previa()).toBeNull();
    expect(pedidos()).toHaveLength(1);
  });

  it.each([
    ["ya contestó una persona", { entrante_pendiente_id: null, ultima_respuesta_humana_en: "t0" }],
    ["la API todavía no dice si está pendiente y lo último salió", DEL_BOT],
  ])("no, si %s", async (_, x) => {
    render(ui(detalle(x)));
    await act(() => new Promise((r) => setTimeout(r, 600)));
    expect(pedidos()).toHaveLength(0);
  });
});

describe("la vista previa", () => {
  it("no es el valor del campo: ni se manda ni cuenta como algo sin enviar", async () => {
    await conSugerencia();
    expect(campo()).toHaveValue("");
    expect(hayAlgoSinEnviar()).toBe(false);
    expect(boton("Enviar")).toBeDisabled();
    fireEvent.keyDown(campo(), { key: "Enter" });
    expect(pedidos("conversaciones/a/mensajes")).toHaveLength(0);
    expect(campo()).toHaveAccessibleDescription(/Te confirmo/);
  });

  it("Tab la acepta y avisa a la API: queda como texto común, con lo que hay que revisar a la vista", async () => {
    await conSugerencia();
    expect(screen.getByText(/Revisá antes de enviar/)).toHaveTextContent("1.200");
    expect(fireEvent.keyDown(campo(), { key: "Tab" })).toBe(false);
    expect(campo()).toHaveValue("Te confirmo: sale 1.200");
    expect(campo()).toHaveFocus();
    expect(pedidos("borradores/u1/aceptado")).toHaveLength(1);
    expect(screen.getByText(/Revisá antes de enviar/)).toBeInTheDocument();
    fireEvent.change(campo(), { target: { value: "Te confirmo: sale 1.300" } });
    expect(screen.queryByText(/Revisá antes de enviar/)).toBeNull();
  });

  it("lo que hay que revisar se anuncia una vez, no con cada tecla, y queda en la descripción del campo", async () => {
    render(ui());
    // La región ya existe antes de tener algo que decir: si no, no se anuncia.
    const regiones = screen.getAllByRole("status");
    await waitFor(() => expect(previa()).toBeInTheDocument(), { timeout: 3000 });
    const region = screen.getByText(/Revisá antes de enviar/).closest("[role=status]")!;
    expect(regiones).toContain(region);
    expect(campo()).toHaveAccessibleDescription(/Tab la usa.*Te confirmo.*Revisá antes de enviar: 1.200/);
    fireEvent.keyDown(campo(), { key: "Tab" });
    expect(campo()).toHaveAccessibleDescription(/^Revisá antes de enviar: 1.200$/);
    const cambios = vi.fn();
    const mirar = new MutationObserver(cambios);
    fireEvent.change(campo(), { target: { value: "Te confirmo: sale 1.300" } });
    expect(region).toBeEmptyDOMElement();
    expect(campo()).not.toHaveAccessibleDescription();
    mirar.observe(region, { childList: true, characterData: true, subtree: true, attributes: true });
    for (const value of ["Te confirmo: sale 1.30", "Te confirmo: sale 1.3", "Te confirmo: sale 1."]) fireEvent.change(campo(), { target: { value } });
    await act(async () => undefined);
    expect(cambios).not.toHaveBeenCalled();
    mirar.disconnect();
  });

  it("el aviso de revisar sigue al volver a la conversación, y se va al enviar", async () => {
    const { unmount } = await conSugerencia();
    fireEvent.keyDown(campo(), { key: "Tab" });
    unmount();
    render(ui());
    expect(screen.getByText(/Revisá antes de enviar/)).toBeInTheDocument();
    fireEvent.keyDown(campo(), { key: "Enter" });
    await waitFor(() => expect(pedidos("conversaciones/a/mensajes")).toHaveLength(1));
    expect(screen.queryByText(/Revisá antes de enviar/)).toBeNull();
  });

  it("Tab con texto escrito no la inserta, y sin sugerencia mueve el foco; Mayús+Tab siempre", async () => {
    await conSugerencia();
    expect(fireEvent.keyDown(campo(), { key: "Tab", shiftKey: true })).toBe(true);
    fireEvent.change(campo(), { target: { value: "Hola" } });
    expect(previa()).toBeNull();
    expect(fireEvent.keyDown(campo(), { key: "Tab" })).toBe(true);
    expect(campo()).toHaveValue("Hola");
  });

  it("Esc la descarta sin salir del campo; el segundo sale", async () => {
    await conSugerencia();
    act(() => campo().focus());
    fireEvent.keyDown(campo(), { key: "Escape" });
    expect(previa()).toBeNull();
    expect(campo()).toHaveFocus();
    fireEvent.keyDown(campo(), { key: "Escape" });
    expect(campo()).not.toHaveFocus();
  });

  it("hay botones para usarla y descartarla", async () => {
    await conSugerencia();
    fireEvent.click(boton("Usar la sugerencia")!);
    expect(campo()).toHaveValue("Te confirmo: sale 1.200");
    expect(boton("Usar la sugerencia")).toBeNull();
  });

  it("en el celular, usarla no levanta el teclado", async () => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("pointer: coarse"), media: q }));
    await conSugerencia();
    fireEvent.click(boton("Usar la sugerencia")!);
    expect(campo()).toHaveValue("Te confirmo: sale 1.200");
    expect(campo()).not.toHaveFocus();
  });

  it("después de mandar otra cosa no reaparece", async () => {
    await conSugerencia();
    fireEvent.change(campo(), { target: { value: "Lo mío" } });
    fireEvent.keyDown(campo(), { key: "Enter" });
    await waitFor(() => expect(pedidos("conversaciones/a/mensajes")).toHaveLength(1));
    expect(campo()).toHaveValue("");
    expect(previa()).toBeNull();
  });

  it("un mensaje nuevo del cliente la saca", async () => {
    const { rerender } = await conSugerencia();
    rerender(ui(detalle({ ultimo_entrante_id: "e2", ultimo_mensaje_en: "t2" })));
    expect(previa()).toBeNull();
  });
});

describe("pedirla", () => {
  const ajena = detalle({ asignado: null });

  it("el botón la pide y, si no se puede, dice por qué", async () => {
    borrador = () => new ErrorBandeja(409, "SIN_TECHO", "");
    render(ui(ajena));
    fireEvent.click(boton("Sugerir respuesta")!);
    expect(await screen.findByRole("alert")).toHaveTextContent(/tope de IA/);
    fireEvent.change(campo(), { target: { value: "Escribo yo" } });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("«Usar en la respuesta» con una pedida a mano en camino avisa, también al lector de pantalla, sin pedir otra", () => {
    borrador = () => new Promise(() => undefined);
    render(ui(ajena));
    act(() => ref.current!.sugerir());
    expect(screen.queryByRole("alert")).toBeNull();
    act(() => ref.current!.sugerir("Confirmar"));
    expect(screen.getByRole("alert")).toHaveTextContent(/Ya se está preparando una sugerencia/);
    expect(pedidos()).toHaveLength(1);
  });

  it("con texto escrito no pide nada ni lo toca: lo explica", () => {
    render(ui(ajena));
    fireEvent.change(campo(), { target: { value: "Hola" } });
    act(() => ref.current!.sugerir());
    expect(pedidos()).toHaveLength(0);
    expect(campo()).toHaveValue("Hola");
    expect(screen.getByRole("alert")).toHaveTextContent(/Ya hay un mensaje escrito/);
  });

  it("desde una nota pasa a la respuesta sin mover lo escrito", async () => {
    render(ui(ajena));
    fireEvent.click(boton("Nota interna")!);
    fireEvent.change(screen.getByRole("textbox", { name: "Nota interna" }), { target: { value: "Ojo" } });
    act(() => ref.current!.sugerir("Confirmar"));
    expect(leerEntrada("yo:a").borrador).toMatchObject({ modo: "respuesta", nota: "Ojo", texto: "" });
    await waitFor(() => expect(previa()).toBeInTheDocument());
    expect(pedidos()[0][1].cuerpo).toEqual({ indicacion: "Confirmar" });
  });

  it("en una nota no hay nada de esto, y Ctrl+J escribiéndola no hace nada", () => {
    render(ui(ajena));
    fireEvent.click(boton("Nota interna")!);
    expect(boton("Sugerir respuesta")).toBeNull();
    expect(fireEvent.keyDown(screen.getByRole("textbox", { name: "Nota interna" }), { key: "j", ctrlKey: true })).toBe(false);
    expect(pedidos()).toHaveLength(0);
  });

  it.each([
    ["sin permiso para responder", detalle({ permisos: { ...permisos, puede_responder: false } }), ABIERTA],
    ["con la IA apagada", detalle({ brief: { estado: "DESACTIVADO", motivo: "x", nota: "" } }), ABIERTA],
    ["con la ventana cerrada", detalle(), { aplica: true, abierta: false, vence_en: null }],
  ])("%s no se ofrece ni se pide sola", async (_, d, ventana) => {
    render(ui(d, ventana));
    await act(() => new Promise((r) => setTimeout(r, 700)));
    expect(boton("Sugerir respuesta")).toBeNull();
    expect(pedidos()).toHaveLength(0);
  });

  it("con la ventana cerrada, el atajo explica por qué no", () => {
    render(ui(detalle(), { aplica: true, abierta: false, vence_en: null }));
    act(() => ref.current!.sugerir());
    expect(screen.getByRole("alert")).toHaveTextContent(/24 horas/);
    expect(pedidos()).toHaveLength(0);
  });

  it("si la API dice que la IA está apagada, el botón se va", async () => {
    borrador = () => ({ borrador: null, motivo: "IA_APAGADA" });
    render(ui());
    expect(boton("Sugerir respuesta")).toBeInTheDocument();
    await waitFor(() => expect(boton("Sugerir respuesta")).toBeNull(), { timeout: 3000 });
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
