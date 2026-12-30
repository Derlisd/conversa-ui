// @vitest-environment jsdom
import { act, cleanup, createEvent, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef, cloneElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorBandeja } from "@/lib/bandeja/errores";
import type { DetalleConversacion, PermisosDetalle } from "@/lib/bandeja/tipos";
import { Redactor, type RefRedactor } from "./redactor";

const mocks = vi.hoisted(() => ({ pedir: vi.fn() }));
vi.mock("@/lib/bandeja/cliente", () => ({ pedir: mocks.pedir }));

type Opciones = { metodo?: string; cuerpo?: Record<string, unknown> | FormData; consulta?: URLSearchParams };
const VISTO = "2026-12-01T10:00:00.000Z";
const OK = { id: "m1", estado: "ENCOLADO", fecha: "2026-12-01T10:01:00.000Z", autor_usuario_id: "yo" };
const TODO: PermisosDetalle = { puede_tomar: false, puede_reasignar: false, puede_devolver: false, puede_responder: true, puede_resolver: true, puede_reabrir: false, puede_escribir: true };
const detalle = (extra: Partial<DetalleConversacion> = {}) =>
  ({
    id: "a",
    estado: "HUMANO",
    contacto: { id: "p", nombre: "Cliente", telefono_e164: null },
    canal: { id: "k", nombre: "Canal", tipo: "WHATSAPP", capacidades: { plantillas: false, adjuntos: true, imagenes_salientes: ["image/jpeg", "image/png"], ventana_24h: false } },
    asignado: { usuario_id: "yo", nombre: "Persona uno" },
    ultimo_entrante_id: "e1",
    permisos: TODO,
    ...extra,
  }) as DetalleConversacion;

let rutas: Record<string, (o: Opciones) => unknown> = {};
let n = 0;
let llave = "";
const onEnviado = vi.fn();
beforeEach(() => {
  llave = `yo:${n++}`;
  rutas = {};
  onEnviado.mockReset();
  mocks.pedir.mockReset().mockImplementation(async (ruta: string, o: Opciones = {}) => {
    if (!rutas[ruta]) throw new Error(`sin respuesta para ${ruta}`);
    const r = await rutas[ruta](o);
    if (r instanceof Error) throw r;
    return r;
  });
});
const envios = (ruta = "conversaciones/a/mensajes") => mocks.pedir.mock.calls.filter(([r]) => r === ruta).map(([, o]) => (o as Opciones).cuerpo as Record<string, unknown>);
const error = (codigo: string, extra = {}, message = "Mensaje de la API.") => new ErrorBandeja(409, codigo, message, extra);

const ABIERTA = { aplica: false, abierta: true, vence_en: null };
const SIN_PLANTILLAS = { plantillas: null, ventana: null, cargando: false, error: null, recargar: vi.fn() };
const ref = createRef<RefRedactor>();
const ui = (d = detalle(), l = llave) => <Redactor key={l} llave={l} yo="yo" detalle={d} ventana={ABIERTA} plantillas={SIN_PLANTILLAS} vistoHasta={VISTO} onEnviado={onEnviado} ref={ref} />;
const montar = (d?: DetalleConversacion) => render(ui(d));
const mensaje = () => screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Mensaje para el cliente" });
const nota = () => screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Nota interna" });
const boton = (name: string | RegExp) => screen.getByRole("button", { name });
const escribir = (el: HTMLTextAreaElement, texto: string) => {
  fireEvent.change(el, { target: { value: texto, selectionStart: texto.length, selectionEnd: texto.length } });
  fireEvent.select(el);
};
const enter = (el: HTMLElement, extra = {}) => fireEvent.keyDown(el, { key: "Enter", ...extra });

describe("enviar un texto", () => {
  it("Enter envía lo que se veía; Shift+Enter y Enter mientras se compone una letra, no", async () => {
    rutas["conversaciones/a/mensajes"] = () => OK;
    montar();
    escribir(mensaje(), "  Hola  ");
    enter(mensaje(), { shiftKey: true });
    enter(mensaje(), { isComposing: true });
    enter(mensaje(), { keyCode: 229 });
    expect(envios()).toHaveLength(0);
    enter(mensaje());
    expect(envios()).toEqual([{ texto: "Hola", clave_cliente: expect.stringMatching(/^[0-9a-f-]{36}$/), visto_hasta: VISTO }]);
    expect(mensaje()).toHaveValue("");
    await waitFor(() => expect(onEnviado).toHaveBeenCalledWith(OK));
  });

  it("vacío o solo espacios no envía", () => {
    montar();
    escribir(mensaje(), "   ");
    enter(mensaje());
    expect(mocks.pedir).not.toHaveBeenCalled();
    expect(boton("Enviar")).toBeDisabled();
  });

  it("dos Enter seguidos y un clic hacen un solo envío", async () => {
    let listo!: (v: unknown) => void;
    rutas["conversaciones/a/mensajes"] = () => new Promise((ok) => (listo = ok));
    montar();
    escribir(mensaje(), "Hola");
    const b = boton("Enviar");
    enter(mensaje());
    enter(mensaje());
    fireEvent.click(b);
    expect(envios()).toHaveLength(1);
    // Lo que se escribe mientras tanto espera su turno: ni sale antes ni se pierde.
    escribir(mensaje(), "Y otra cosa");
    enter(mensaje());
    expect(envios()).toHaveLength(1);
    await act(async () => listo(OK));
    expect(mensaje()).toHaveValue("Y otra cosa");
  });

  it("tras un rechazo el texto vuelve y el reintento usa la misma clave; al cambiarlo, otra", async () => {
    rutas["conversaciones/a/mensajes"] = () => error("BOT_RESPONDIENDO");
    montar();
    escribir(mensaje(), "Hola");
    enter(mensaje());
    await screen.findByRole("alert");
    expect(mensaje()).toHaveValue("Hola");
    fireEvent.click(boton("Reintentar"));
    await waitFor(() => expect(mensaje()).toHaveValue("Hola"));
    escribir(mensaje(), "Hola!");
    enter(mensaje());
    const claves = envios().map((c) => c.clave_cliente);
    expect(claves).toHaveLength(3);
    expect(claves[1]).toBe(claves[0]);
    expect(claves[2]).not.toBe(claves[0]);
    await waitFor(() => expect(mensaje()).toHaveValue("Hola!"));
  });

  it("si falla cuando ya se escribió otra cosa no se pisa nada: se resuelve primero la que no salió", async () => {
    let fallar!: (v: unknown) => void;
    rutas["conversaciones/a/mensajes"] = () => new Promise((ok) => (fallar = ok));
    montar();
    escribir(mensaje(), "Primera");
    enter(mensaje());
    escribir(mensaje(), "Segunda");
    await act(async () => fallar(error("BOT_RESPONDIENDO")));
    expect(mensaje()).toHaveValue("Segunda");
    enter(mensaje());
    expect(envios()).toHaveLength(1);
    expect(screen.getByRole("alert")).toHaveTextContent("el mensaje anterior no salió");
    rutas["conversaciones/a/mensajes"] = () => OK;
    fireEvent.click(boton("Reintentar"));
    await waitFor(() => expect(envios()).toHaveLength(2));
    expect(envios()[1]).toMatchObject({ texto: "Primera", clave_cliente: envios()[0].clave_cliente });
    expect(mensaje()).toHaveValue("Segunda");
  });

  it("pasado el máximo no envía y lo dice", () => {
    montar();
    escribir(mensaje(), "a".repeat(4097));
    enter(mensaje());
    expect(mocks.pedir).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("4.096");
  });
});

describe("cambiar de conversación", () => {
  it("cada una conserva su borrador y el texto de una nunca sale a otra", async () => {
    let fallar!: (v: unknown) => void;
    rutas["conversaciones/a/mensajes"] = () => new Promise((ok) => (fallar = ok));
    const otra = `${llave}-b`;
    const { rerender } = montar();
    escribir(mensaje(), "Para a");
    enter(mensaje());
    rerender(ui(detalle({ id: "b" }), otra));
    expect(mensaje()).toHaveValue("");
    escribir(mensaje(), "Para b");
    await act(async () => fallar(error("BOT_RESPONDIENDO")));
    expect(mensaje()).toHaveValue("Para b");
    expect(screen.queryByRole("alert")).toBeNull();
    rerender(ui(detalle(), llave));
    expect(mensaje()).toHaveValue("Para a");
    expect(screen.getByRole("alert")).toHaveTextContent("El bot está terminando");
    rerender(ui(detalle({ id: "b" }), otra));
    expect(mensaje()).toHaveValue("Para b");
    expect(envios("conversaciones/b/mensajes")).toHaveLength(0);
  });
});

describe("respuestas de la API", () => {
  const enviar = (texto = "Hola") => {
    escribir(mensaje(), texto);
    enter(mensaje());
  };

  it("OTRO_RESPONDIO: pregunta, y «Enviar igual» repite con confirmar y la misma clave", async () => {
    rutas["conversaciones/a/mensajes"] = (o) => ((o.cuerpo as Record<string, unknown>).confirmar ? OK : error("OTRO_RESPONDIO", { autor_nombre: "Persona dos", hace_s: 12 }));
    montar();
    enviar();
    const dialogo = await screen.findByRole("dialog", { name: "Persona dos respondió hace 12 s" });
    fireEvent.click(within(dialogo).getByRole("button", { name: "Enviar igual" }));
    await waitFor(() => expect(onEnviado).toHaveBeenCalled());
    expect(envios()[1]).toEqual({ ...envios()[0], confirmar: true });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("OTRO_RESPONDIO: si se arrepiente, el texto vuelve al redactor", async () => {
    rutas["conversaciones/a/mensajes"] = () => error("OTRO_RESPONDIO", { autor_nombre: null, hace_s: 200 });
    montar();
    enviar();
    const dialogo = await screen.findByRole("dialog", { name: "Otra persona respondió hace 3 min" });
    fireEvent.click(within(dialogo).getByRole("button", { name: "Volver" }));
    expect(mensaje()).toHaveValue("Hola");
    expect(envios()).toHaveLength(1);
  });

  it("Reintentar una nota manda esa nota, y no toca lo que se está escribiendo para el cliente", async () => {
    rutas["conversaciones/a/notas"] = () => new ErrorBandeja(401, null, "");
    montar();
    escribir(mensaje(), "Sin terminar");
    fireEvent.click(boton("Nota interna"));
    escribir(nota(), "Ojo con el precio");
    enter(nota());
    await screen.findByText("Tu sesión venció");
    fireEvent.click(boton("Responder"));
    rutas["conversaciones/a/notas"] = () => ({ clase: "nota", id: "n1" });
    fireEvent.click(boton("Reintentar"));
    await waitFor(() => expect(onEnviado).toHaveBeenCalledWith(null));
    expect(envios("conversaciones/a/notas").map((c) => c.texto)).toEqual(["Ojo con el precio", "Ojo con el precio"]);
    expect(envios()).toHaveLength(0);
    expect(mensaje()).toHaveValue("Sin terminar");
    fireEvent.click(boton("Nota interna"));
    expect(nota()).toHaveValue("");
  });

  it("Reintentar una plantilla manda esa plantilla aunque la ventana se haya reabierto", async () => {
    const conPlantillas = detalle();
    conPlantillas.canal.capacidades = { ...conPlantillas.canal.capacidades, plantillas: true, ventana_24h: true };
    const lectura = { ...SIN_PLANTILLAS, plantillas: [{ nombre: "retomar", idioma: "es", categoria: "UTILITY", cuerpo: "Hola {{1}}", variables: 1, solo_cuerpo: true, costo_estimado: null }] };
    const con = (abierta: boolean) => <Redactor key={llave} llave={llave} yo="yo" detalle={conPlantillas} ventana={{ aplica: true, abierta, vence_en: null }} plantillas={lectura} vistoHasta={VISTO} onEnviado={onEnviado} />;
    const { rerender } = render(con(true));
    escribir(mensaje(), "BORRADOR a medio");
    rerender(con(false));
    fireEvent.click(boton(/retomar/));
    fireEvent.change(screen.getByRole("textbox", { name: /Dato 1/ }), { target: { value: "Uno" } });
    rutas["conversaciones/a/plantilla"] = () => error("BOT_RESPONDIENDO");
    fireEvent.click(boton("Enviar plantilla"));
    await screen.findByRole("alert");
    rerender(con(true));
    // Seguir escribiendo no hace olvidar lo que falló.
    escribir(mensaje(), "BORRADOR a medio.");
    rutas["conversaciones/a/plantilla"] = () => OK;
    fireEvent.click(boton("Reintentar"));
    await waitFor(() => expect(onEnviado).toHaveBeenCalled());
    const [uno, dos] = envios("conversaciones/a/plantilla");
    expect(dos).toEqual(uno);
    expect(envios()).toHaveLength(0);
    expect(mensaje()).toHaveValue("BORRADOR a medio.");
  });

  it("CLAVE_REPETIDA: otra clave, y se reenvía solo a mano", async () => {
    rutas["conversaciones/a/mensajes"] = () => error("CLAVE_REPETIDA");
    montar();
    enviar();
    await screen.findByRole("alert");
    expect(mensaje()).toHaveValue("Hola");
    expect(envios()).toHaveLength(1);
    enter(mensaje());
    expect(envios()[1].clave_cliente).not.toBe(envios()[0].clave_cliente);
    await screen.findByRole("alert");
  });

  it("ENVIO_INCIERTO: dice que pudo haberle llegado y que se revise antes de repetir; no ofrece Reintentar", async () => {
    rutas["conversaciones/a/mensajes"] = () => error("ENVIO_INCIERTO");
    montar();
    enviar();
    const aviso = await screen.findByRole("alert");
    expect(aviso).toHaveTextContent("Pudo haberle llegado al cliente: revisá la conversación antes de repetirlo.");
    expect(within(aviso).queryByRole("button", { name: "Reintentar" })).toBeNull();
  });

  it("BOT_RESPONDIENDO: Reintentar con la misma clave", async () => {
    rutas["conversaciones/a/mensajes"] = () => error("BOT_RESPONDIENDO");
    montar();
    enviar();
    expect(await screen.findByRole("alert")).toHaveTextContent("El bot está terminando de responder");
    rutas["conversaciones/a/mensajes"] = () => OK;
    fireEvent.click(boton("Reintentar"));
    await waitFor(() => expect(onEnviado).toHaveBeenCalled());
    expect(envios()[1].clave_cliente).toBe(envios()[0].clave_cliente);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("CAMBIO_CONCURRENTE dice quién la tiene; ASIGNADA_A_OTRA muestra el mensaje", async () => {
    rutas["conversaciones/a/mensajes"] = () => error("CAMBIO_CONCURRENTE", { asignado_nombre: "Persona dos" });
    montar();
    enviar();
    expect(await screen.findByRole("alert")).toHaveTextContent("Ahora la atiende Persona dos");
    rutas["conversaciones/a/mensajes"] = () => new ErrorBandeja(403, "ASIGNADA_A_OTRA", "La conversación la atiende otra persona.");
    enter(mensaje());
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("La conversación la atiende otra persona."));
    expect(mensaje()).toHaveValue("Hola");
  });

  it("con la sesión vencida avisa, el texto queda y al volver sale con la misma clave", async () => {
    rutas["conversaciones/a/mensajes"] = () => new ErrorBandeja(401, null, "");
    montar();
    enviar();
    expect(await screen.findByText("Tu sesión venció")).toBeInTheDocument();
    expect(mensaje()).toHaveValue("Hola");
    rutas["conversaciones/a/mensajes"] = () => OK;
    fireEvent.click(boton("Reintentar"));
    await waitFor(() => expect(onEnviado).toHaveBeenCalled());
    expect(envios()[1].clave_cliente).toBe(envios()[0].clave_cliente);
  });
});

describe("adjuntos", () => {
  const png = () => new File(["x"], "foto.png", { type: "image/png" });
  const elegir = (f: File) => fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files: [f] } });

  it("van como multipart con su pie, y se pueden quitar antes", async () => {
    rutas["conversaciones/a/adjuntos"] = () => OK;
    montar();
    elegir(png());
    expect(screen.getByText("foto.png")).toBeInTheDocument();
    fireEvent.click(boton("Quitar archivo"));
    expect(screen.queryByText("foto.png")).toBeNull();
    elegir(png());
    escribir(mensaje(), "La lista");
    enter(mensaje());
    const cuerpo = envios("conversaciones/a/adjuntos")[0] as unknown as FormData;
    expect((cuerpo.get("archivo") as File).name).toBe("foto.png");
    expect(cuerpo.get("pie")).toBe("La lista");
    expect(cuerpo.get("clave_cliente")).toMatch(/^[0-9a-f-]{36}$/);
    expect(cuerpo.get("visto_hasta")).toBe(VISTO);
    expect(cuerpo.has("confirmar")).toBe(false);
    await waitFor(() => expect(onEnviado).toHaveBeenCalled());
    expect(screen.queryByText("foto.png")).toBeNull();
  });

  it("sin texto también sale; si falla, el archivo vuelve", async () => {
    rutas["conversaciones/a/adjuntos"] = () => new ErrorBandeja(400, "ADJUNTO_INVALIDO", "Falta el archivo o está vacío.");
    montar();
    elegir(png());
    fireEvent.click(boton("Enviar"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Falta el archivo");
    expect((envios("conversaciones/a/adjuntos")[0] as unknown as FormData).has("pie")).toBe(false);
    expect(screen.getByText("foto.png")).toBeInTheDocument();
  });

  it("pegar y arrastrar adjuntan; lo que no se admite se dice", () => {
    montar();
    fireEvent.paste(mensaje(), { clipboardData: { files: [png()], getData: () => "" } });
    expect(screen.getByText("foto.png")).toBeInTheDocument();
    fireEvent.click(boton("Quitar archivo"));
    fireEvent.drop(mensaje(), { dataTransfer: { files: [png()], types: ["Files"] } });
    expect(screen.getByText("foto.png")).toBeInTheDocument();
    elegir(new File(["x"], "a.webp", { type: "image/webp" }));
    expect(screen.getByRole("alert")).toHaveTextContent("mandala en JPG o PNG");
    expect(screen.getByText("foto.png")).toBeInTheDocument();
  });

  it("soltar un archivo fuera del redactor no hace que el navegador deje la página", () => {
    montar();
    const e = createEvent.drop(document.body, { dataTransfer: { files: [png()], types: ["Files"] } });
    fireEvent(document.body, e);
    expect(e.defaultPrevented).toBe(true);
  });

  it("un canal sin adjuntos no ofrece el botón", () => {
    const d = detalle();
    montar({ ...d, canal: { ...d.canal, capacidades: { ...d.canal.capacidades, adjuntos: false } } });
    expect(screen.queryByRole("button", { name: "Adjuntar archivo" })).toBeNull();
  });
});

describe("respuestas rápidas", () => {
  const RAPIDAS = [
    { id: "r1", atajo: "envio", titulo: "Costo de envío", texto: "Hola {{cliente}}", equipo_id: null },
    { id: "r2", atajo: "envios-int", titulo: "Envíos al interior", texto: "Interior", equipo_id: null },
  ];
  beforeEach(() => {
    rutas.respuestas = () => ({ items: RAPIDAS, total: 2, pagina: 1, tamanio: 8 });
    rutas["conversaciones/a/respuestas/r2/aplicar"] = () => ({ texto: "Enviamos al interior." });
  });

  it("«/» las busca; con flechas y Enter se elige, y entra el texto ya completado", async () => {
    montar();
    escribir(mensaje(), "Hola /env");
    const lista = await screen.findByRole("listbox", { name: "Respuestas rápidas" });
    await within(lista).findAllByRole("option");
    expect(mocks.pedir.mock.calls[0][1].consulta.get("q")).toBe("env");
    expect(within(lista).getAllByRole("option")[0]).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(mensaje(), { key: "ArrowDown" });
    enter(mensaje());
    await waitFor(() => expect(mensaje()).toHaveValue("Hola Enviamos al interior."));
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(envios()).toHaveLength(0);
  });

  it("Escape la cierra y deja lo escrito", async () => {
    montar();
    escribir(mensaje(), "/env");
    await screen.findAllByRole("option");
    fireEvent.keyDown(mensaje(), { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(mensaje()).toHaveValue("/env");
  });

  it("cancelada sin escribir nada más, la barra que puso el atajo o el botón no queda en el borrador", async () => {
    montar();
    for (const abrir of [() => ref.current!.rapidas(), () => fireEvent.click(boton("Respuestas rápidas"))]) {
      escribir(mensaje(), "Hola");
      mensaje().setSelectionRange(4, 4);
      act(abrir);
      expect(mensaje()).toHaveValue("Hola /");
      fireEvent.keyDown(mensaje(), { key: "Escape" });
      expect(mensaje()).toHaveValue("Hola");
      expect(screen.queryByRole("listbox")).toBeNull();
    }
    // La que escribió la persona, o a la que le agregó algo, es suya.
    escribir(mensaje(), "10 /");
    fireEvent.keyDown(mensaje(), { key: "Escape" });
    expect(mensaje()).toHaveValue("10 /");
    escribir(mensaje(), "");
    act(() => ref.current!.rapidas());
    escribir(mensaje(), "/env");
    fireEvent.keyDown(mensaje(), { key: "Escape" });
    expect(mensaje()).toHaveValue("/env");
  });

  it("Enter antes de que lleguen no le manda «/env» al cliente", () => {
    rutas.respuestas = () => new Promise(() => undefined);
    montar();
    escribir(mensaje(), "/env");
    enter(mensaje());
    expect(envios()).toHaveLength(0);
  });

  it("sin ninguna respuesta rápida creada, «/» lo dice y a quien administra le da el enlace", async () => {
    rutas.respuestas = () => ({ items: [], total: 0, pagina: 1, tamanio: 8 });
    montar();
    escribir(mensaje(), "/");
    expect(await screen.findByText(/Todavía no hay respuestas rápidas/)).toHaveTextContent("Las crea un administrador");
    cleanup();
    render(cloneElement(ui(), { administra: true }));
    escribir(mensaje(), "/");
    expect(await screen.findByRole("link", { name: "Crear la primera" })).toHaveAttribute("href", "/ajustes-bandeja/respuestas");
  });

  it("«/algo» que no existe no sale con el primer Enter; con el segundo, sí", async () => {
    rutas.respuestas = () => ({ items: [], total: 0, pagina: 1, tamanio: 8 });
    rutas["conversaciones/a/mensajes"] = () => OK;
    montar();
    escribir(mensaje(), "10 /unidad");
    await screen.findByText("Ninguna respuesta rápida coincide");
    enter(mensaje());
    expect(envios()).toHaveLength(0);
    enter(mensaje());
    expect(envios()[0].texto).toBe("10 /unidad");
    await waitFor(() => expect(onEnviado).toHaveBeenCalled());
  });

  it("la que llega cuando ya se está escribiendo en otro campo no le saca el foco", async () => {
    let listo!: (v: unknown) => void;
    rutas["conversaciones/a/respuestas/r1/aplicar"] = () => new Promise((ok) => (listo = ok));
    montar();
    escribir(mensaje(), "/env");
    fireEvent.click((await screen.findAllByRole("option"))[0]);
    const otro = document.body.appendChild(document.createElement("input"));
    otro.focus();
    await act(async () => listo({ texto: "Texto para a" }));
    expect(otro).toHaveFocus();
    expect(mensaje()).toHaveValue("Texto para a");
    otro.remove();
  });

  it("la que llega cuando ya se está en otra conversación entra en la suya", async () => {
    let listo!: (v: unknown) => void;
    rutas["conversaciones/a/respuestas/r1/aplicar"] = () => new Promise((ok) => (listo = ok));
    const { rerender } = montar();
    escribir(mensaje(), "/env");
    fireEvent.click((await screen.findAllByRole("option"))[0]);
    rerender(ui(detalle({ id: "b" }), `${llave}-b`));
    await act(async () => listo({ texto: "Texto para a" }));
    expect(mensaje()).toHaveValue("");
    rerender(ui(detalle(), llave));
    expect(mensaje()).toHaveValue("Texto para a");
  });
});

describe("nota interna", () => {
  const abrirNota = () => fireEvent.click(boton("Nota interna"));

  it("se ve distinta, no toca lo escrito para el cliente y va a su propia ruta", async () => {
    rutas["conversaciones/a/notas"] = () => ({ clase: "nota", id: "n1" });
    montar();
    escribir(mensaje(), "Para el cliente");
    expect(document.querySelector(".bg-warn-soft")).toBeNull();
    abrirNota();
    expect(document.querySelector(".bg-warn-soft")).not.toBeNull();
    expect(nota()).toHaveValue("");
    expect(screen.queryByRole("button", { name: "Enviar" })).toBeNull();
    escribir(nota(), "Ojo");
    enter(nota());
    await waitFor(() => expect(onEnviado).toHaveBeenCalledWith(null));
    expect(envios("conversaciones/a/notas")).toEqual([{ texto: "Ojo", menciones: [], clave_cliente: expect.stringMatching(/^[0-9a-f-]{36}$/) }]);
    expect(envios()).toHaveLength(0);
    fireEvent.click(boton("Responder"));
    expect(mensaje()).toHaveValue("Para el cliente");
  });

  it("«@» abre las personas y se mandan solo las que siguen en el texto", async () => {
    rutas.personas = () => ({ items: [{ usuario_id: "p2", nombre: "Persona dos", rol: "AGENTE", estado: "DISPONIBLE", conectado: true, equipos: [] }], total: 1, pagina: 1, tamanio: 8 });
    rutas["conversaciones/a/notas"] = () => new ErrorBandeja(400, "MENCION_INVALIDA", "Alguna de las personas mencionadas no es de la empresa.");
    montar();
    abrirNota();
    escribir(nota(), "Mirá @per");
    fireEvent.click(await screen.findByRole("option", { name: /Persona dos/ }));
    expect(nota()).toHaveValue("Mirá @Persona dos ");
    enter(nota());
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("no es de la empresa"));
    expect(nota()).toHaveValue("Mirá @Persona dos ");
    escribir(nota(), "Mirá esto");
    enter(nota());
    expect(envios("conversaciones/a/notas").map((c) => c.menciones)).toEqual([["p2"], []]);
    await screen.findByRole("alert");
  });

  it("sin respuesta al guardar no invita a repetirla: se le pregunta a la API", async () => {
    rutas["conversaciones/a/notas"] = () => new ErrorBandeja(0, null, "");
    montar();
    abrirNota();
    escribir(nota(), "Ojo");
    enter(nota());
    expect(await screen.findByRole("alert")).toHaveTextContent("No sabemos si se guardó");
    expect(screen.queryByRole("button", { name: "Reintentar" })).toBeNull();
    escribir(nota(), "Ojo.");
    enter(nota());
    const [{ clave_cliente }, ...mas] = envios("conversaciones/a/notas");
    expect(mas).toHaveLength(0);
    rutas[`conversaciones/a/envios/${clave_cliente}/comprobar`] = () => ({ estado: "REGISTRADO", mensaje: { id: "n1", estado: null, fecha: VISTO, autor_usuario_id: "yo" } });
    fireEvent.click(boton("Comprobar ahora"));
    expect(await screen.findByText(/la nota se guardó/)).toBeInTheDocument();
    expect(nota()).toHaveValue("Ojo.");
  });

  it("disponible con la conversación cerrada, y dice por qué no se puede responder", () => {
    montar(detalle({ estado: "CERRADA", permisos: { ...TODO, puede_responder: false } }));
    expect(nota()).toBeInTheDocument();
    expect(boton("Responder")).toBeDisabled();
    expect(screen.getByText(/está cerrada/)).toBeInTheDocument();
  });

  it("lo que ya se había escrito para el cliente sigue a la vista y se puede pasar a la nota", () => {
    const { rerender } = montar();
    escribir(mensaje(), "Te confirmo mañana");
    rerender(ui(detalle({ permisos: { ...TODO, puede_responder: false } })));
    expect(screen.getByText("Te confirmo mañana")).toBeInTheDocument();
    escribir(nota(), "Le iba a decir:");
    fireEvent.click(boton("Pasarlo a la nota"));
    expect(nota()).toHaveValue("Le iba a decir:\nTe confirmo mañana");
    expect(screen.queryByText("Te confirmo mañana", { selector: "p" })).toBeNull();
  });

  it("si vuelve el permiso mientras se escribe una nota, sigue siendo una nota", () => {
    const { rerender } = montar(detalle({ permisos: { ...TODO, puede_responder: false } }));
    escribir(nota(), "Ojo con");
    rerender(ui(detalle()));
    expect(nota()).toHaveValue("Ojo con");
    enter(nota());
    expect(envios()).toHaveLength(0);
  });

  it("sin permiso para escribir no hay redactor", () => {
    montar(detalle({ permisos: { ...TODO, puede_responder: false, puede_escribir: false } }));
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByText(/Solo podés leer/)).toBeInTheDocument();
  });
});

// Qué pasa con cada respuesta de la API está en `lib/bandeja/envio.test.ts`.
describe("no se sabe si salió", () => {
  let respuesta: () => unknown;
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    respuesta = () => ({ estado: "EN_CURSO" });
    return () => void vi.useRealTimers();
  });
  const cortar = async () => {
    rutas["conversaciones/a/mensajes"] = () => {
      rutas[`conversaciones/a/envios/${envios()[0].clave_cliente}/comprobar`] = () => respuesta();
      return new ErrorBandeja(0, null, "");
    };
    montar();
    escribir(mensaje(), "Hola");
    enter(mensaje());
    await act(() => vi.advanceTimersByTimeAsync(10));
  };

  it("lo dice, no deja mandar otra cosa y «Comprobar ahora» no lo repite", async () => {
    await cortar();
    expect(screen.getByRole("alert")).toHaveTextContent("No sabemos si salió");
    expect(screen.getByRole("alert")).not.toHaveTextContent(/no salió/i);
    escribir(mensaje(), "Otra");
    enter(mensaje());
    expect(screen.queryByRole("button", { name: "Descartar" })).toBeNull();
    respuesta = () => new ErrorBandeja(401, null, "");
    fireEvent.click(boton("Comprobar ahora"));
    await screen.findByText("Tu sesión venció");
    enter(mensaje());
    respuesta = () => ({ estado: "REGISTRADO", mensaje: OK });
    fireEvent.click(boton("Reintentar"));
    expect(await screen.findByText(/el mensaje salió/)).toBeInTheDocument();
    expect(onEnviado).toHaveBeenCalled();
    expect(envios()).toHaveLength(1);
    expect(mensaje()).toHaveValue("Otra");
  });

  it("si no salió vuelve el texto, y se manda con otra clave", async () => {
    await cortar();
    respuesta = () => ({ estado: "ANULADO" });
    await act(() => vi.advanceTimersByTimeAsync(1_500));
    expect(screen.getByRole("alert")).toHaveTextContent("el mensaje no salió");
    expect(mensaje()).toHaveValue("Hola");
    enter(mensaje());
    expect(envios()).toHaveLength(2);
    expect(envios()[1].clave_cliente).not.toBe(envios()[0].clave_cliente);
    await act(() => vi.advanceTimersByTimeAsync(10));
  });

  it("si la API no conoce ese envío se puede dejar de esperar", async () => {
    await cortar();
    respuesta = () => new ErrorBandeja(404, "CONVERSACION_NO_ENCONTRADA", "");
    await act(() => vi.advanceTimersByTimeAsync(1_500));
    expect(screen.getByRole("alert")).toHaveTextContent("No sabemos si salió");
    fireEvent.click(boton("Descartar"));
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("para el teclado y la paleta", () => {
  it("enfocar cambia de modo e insertar escribe donde está el cursor", async () => {
    montar();
    act(() => ref.current!.enfocar("nota"));
    expect(nota()).toHaveFocus();
    act(() => ref.current!.enfocar("respuesta"));
    expect(mensaje()).toHaveFocus();
    await userEvent.type(mensaje(), "Hola mundo");
    mensaje().setSelectionRange(5, 10);
    act(() => ref.current!.insertar("a todos"));
    expect(mensaje()).toHaveValue("Hola a todos");
  });
});
