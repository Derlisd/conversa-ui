// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorBandeja } from "@/lib/bandeja/errores";
import type { DetalleConversacion } from "@/lib/bandeja/tipos";
import { AccionesConversacion, type RefAcciones } from "./acciones";

const mocks = vi.hoisted(() => ({ pedir: vi.fn() }));
vi.mock("@/lib/bandeja/cliente", () => ({ pedir: mocks.pedir }));

const permisos = { puede_tomar: true, puede_reasignar: true, puede_devolver: true, puede_responder: true, puede_resolver: true, puede_reabrir: false, puede_escribir: true };
const detalle = (extra: object = {}) =>
  ({
    id: "c1",
    estado: "HUMANO",
    asignado: { usuario_id: "u2", nombre: "Persona dos" },
    ultimo_entrante_id: "m1",
    etiquetas: [{ id: "e1", nombre: "Uno", color: "#000" }],
    pospuesta_hasta: null,
    pospuesta_hasta_respuesta: false,
    permisos,
    ...extra,
  }) as unknown as DetalleConversacion;

const paginado = <T,>(items: T[]) => ({ items, total: items.length, pagina: 1, tamanio: 20 });
let resultados: { id: string; nombre: string }[];
let responder: (ruta: string, o: { cuerpo?: unknown; metodo?: string }) => unknown;
/** Lo que se escribió: ruta, método y cuerpo. */
const escritos = () => mocks.pedir.mock.calls.filter(([, o]) => o?.metodo && o.metodo !== "GET").map(([ruta, o]) => [ruta, o.metodo, o.cuerpo]);

const onCambio = vi.fn();
const onIr = vi.fn();
const alPerderFoco = vi.fn();
beforeEach(() => {
  onCambio.mockClear();
  onIr.mockClear();
  alPerderFoco.mockClear();
  resultados = [{ id: "r1", nombre: "Vendido" }];
  responder = () => ({ id: "c1" });
  mocks.pedir.mockReset().mockImplementation(async (ruta: string, o: { cuerpo?: unknown; metodo?: string } = {}) => {
    if (ruta === "personas") return paginado([{ usuario_id: "u3", nombre: "Persona tres", rol: "AGENTE", estado: "DISPONIBLE", conectado: true, equipos: [] }]);
    if (ruta === "equipos") return [{ id: "q1", nombre: "Equipo uno", utilizable: true }];
    if (ruta === "etiquetas") return paginado([{ id: "e2", nombre: "Dos", color: "#000", usos: 1 }]);
    if (ruta === "resultados") return paginado(resultados);
    const r = await responder(ruta, o);
    if (r instanceof Error) throw r;
    return r;
  });
});

const montar = (d = detalle(), extra: { soloLectura?: boolean } = {}) => {
  const ref = createRef<RefAcciones>();
  const vista = render(<AccionesConversacion detalle={d} yo="yo" soloLectura={Boolean(extra.soloLectura)} onCambio={onCambio} onIr={onIr} alPerderFoco={alPerderFoco} ref={ref} />);
  const cambiar = (nuevo: DetalleConversacion) => vista.rerender(<AccionesConversacion detalle={nuevo} yo="yo" soloLectura={false} onCambio={onCambio} onIr={onIr} alPerderFoco={alPerderFoco} ref={ref} />);
  return { ref, cambiar, ...vista };
};
const ancho = () => within(document.querySelector<HTMLElement>("[data-ancho]")!);
const angosto = () => within(document.querySelector<HTMLElement>("[data-angosto]")!);
const tocar = (nombre: string | RegExp) => fireEvent.click(ancho().getByRole("button", { name: nombre }));
const dialogo = () => within(screen.getByRole("dialog"));
const enDialogo = (nombre: string | RegExp) => fireEvent.click(dialogo().getByRole("button", { name: nombre }));
const fallo = (codigo: string, extra: object = {}, mensaje = "Mensaje de la API") => new ErrorBandeja(409, codigo, mensaje, extra);
const nombres = () => ancho().queryAllByRole("button").map((b) => b.getAttribute("aria-label") ?? b.textContent);

describe("qué se ofrece", () => {
  it("los botones salen de los permisos", () => {
    montar();
    expect(nombres()).toEqual(["Tomar", "Asignar", "Posponer", "Devolver al bot", "Etiquetar", "Resolver"]);
  });

  it("cerrada con permiso: solo lo que se puede", () => {
    montar(detalle({ estado: "CERRADA", permisos: { ...permisos, puede_tomar: false, puede_reasignar: false, puede_devolver: false, puede_resolver: false, puede_reabrir: true } }));
    expect(nombres()).toEqual(["Etiquetar", "Reabrir"]);
  });

  it("con el bot no se ofrece Posponer", () => {
    montar(detalle({ estado: "BOT" }));
    expect(nombres()).not.toContain("Posponer");
  });

  it("en solo lectura o sin permisos no hay nada", () => {
    montar(detalle(), { soloLectura: true });
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("en angosto Resolver queda a la vista y el resto en el menú", async () => {
    montar();
    expect(angosto().getAllByRole("button").map((b) => b.textContent)).toEqual(["Resolver", "Más"]);
    await userEvent.click(angosto().getByRole("button", { name: "Más" }));
    expect(screen.getAllByRole("menuitem").map((i) => i.textContent)).toEqual(["Tomar", "Asignar", "Posponer", "Devolver al bot", "Etiquetar"]);
    await userEvent.click(screen.getByRole("menuitem", { name: "Asignar" }));
    expect(screen.getByRole("dialog", { name: "Asignar la conversación" })).toBeInTheDocument();
  });

  it("por la referencia se abren asignar, posponer y resolver, solo si se puede", () => {
    const { ref, cambiar } = montar();
    act(() => ref.current!.elegir("posponer"));
    expect(screen.getByRole("dialog", { name: "Posponer" })).toBeInTheDocument();
    enDialogo("Cancelar");
    cambiar(detalle({ estado: "BOT" }));
    act(() => ref.current!.elegir("posponer"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("lo que se manda es lo que se vio", () => {
  it("tomar manda asignado_visto y refresca; mientras corre no se puede repetir", async () => {
    let listo!: (v: unknown) => void;
    responder = () => new Promise((ok) => (listo = ok));
    montar();
    tocar("Tomar");
    tocar("Tomar");
    expect(ancho().getByRole("button", { name: "Tomar" })).toBeDisabled();
    await act(async () => listo({ id: "c1" }));
    expect(escritos()).toEqual([["conversaciones/c1/tomar", "POST", { asignado_visto: "u2" }]]);
    expect(onCambio).toHaveBeenCalled();
  });

  it("asignar usa lo que se veía al abrir, aunque el detalle cambie con el diálogo abierto", async () => {
    const { cambiar } = montar();
    tocar("Asignar");
    cambiar(detalle({ asignado: { usuario_id: "u9", nombre: "Otra" } }));
    fireEvent.click(await dialogo().findByRole("button", { name: /Persona tres/ }));
    expect(dialogo().getByRole("button", { name: /Persona tres/ })).toHaveTextContent("Disponible");
    fireEvent.click(await dialogo().findByRole("button", { name: /Equipo uno/ }));
    enDialogo("Asignar");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(escritos()).toEqual([["conversaciones/c1/asignar", "POST", { usuario_id: "u3", equipo_id: "q1", asignado_visto: "u2" }]]);
  });

  it("posponer: los atajos mandan la fecha y el último mensaje visto", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 24, 15, 0));
    montar();
    tocar("Posponer");
    enDialogo(/En 1 hora/);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    tocar("Posponer");
    enDialogo(/Mañana/);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    tocar("Posponer");
    enDialogo(/Lunes/);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    tocar("Posponer");
    fireEvent.change(dialogo().getByLabelText("Fecha y hora"), { target: { value: "2026-12-30T10:30" } });
    enDialogo("Posponer hasta esa fecha");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    tocar("Posponer");
    enDialogo("Hasta que el cliente conteste");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const cuando = (d: Date) => ({ hasta: d.toISOString(), ultimo_entrante_visto: "m1" });
    expect(escritos().map((e) => e[2])).toEqual([
      cuando(new Date(2026, 11, 24, 16, 0)),
      cuando(new Date(2026, 11, 25, 9, 0)),
      cuando(new Date(2026, 11, 28, 9, 0)),
      cuando(new Date(2026, 11, 30, 10, 30)),
      { hasta_respuesta: true, ultimo_entrante_visto: "m1" },
    ]);
    vi.useRealTimers();
  });

  it("si ya está pospuesta se puede quitar", async () => {
    montar(detalle({ pospuesta_hasta_respuesta: true }));
    tocar("Posponer");
    enDialogo("Quitar la pospuesta");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(escritos()).toEqual([["conversaciones/c1/posponer", "DELETE", undefined]]);
  });

  const marcarYQuitar = async () => {
    tocar("Etiquetar");
    fireEvent.click(await dialogo().findByRole("button", { name: "Dos" }));
    enDialogo("Uno");
  };
  const masivo = (modo_etiquetas: string, id: string) => ["masivo", "POST", { ids: ["c1"], accion: "etiquetar", etiqueta_ids: [id], modo_etiquetas }];
  const bien = { resultados: [{ id: "c1", ok: true }] };

  it("etiquetar manda solo lo que cambió la persona: primero quitar y después agregar", async () => {
    responder = () => bien;
    const { cambiar } = montar();
    await marcarYQuitar();
    // Otra persona sumó una mientras tanto: no viaja, así que no se puede pisar.
    cambiar(detalle({ etiquetas: [{ id: "e1", nombre: "Uno" }, { id: "e3", nombre: "Tres" }] }));
    enDialogo("Guardar etiquetas");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(escritos()).toEqual([masivo("quitar", "e1"), masivo("agregar", "e2")]);
    expect(onCambio).toHaveBeenCalled();
  });

  it("sin cambios no manda nada", async () => {
    montar();
    tocar("Etiquetar");
    enDialogo("Guardar etiquetas");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(escritos()).toEqual([]);
  });

  it("si quitar falla no sigue y muestra el motivo de la fila", async () => {
    responder = () => ({ resultados: [{ id: "c1", ok: false, codigo: "SIN_PERMISO", message: "No tenés permiso." }] });
    montar();
    await marcarYQuitar();
    enDialogo("Guardar etiquetas");
    expect(await screen.findByRole("alert")).toHaveTextContent("No tenés permiso.");
    expect(escritos()).toEqual([masivo("quitar", "e1")]);
  });

  it.each([
    ["la fila falla", () => ({ resultados: [{ id: "c1", ok: false, codigo: "ETIQUETA_INVALIDA", message: "Alguna etiqueta no existe." }] })],
    ["se corta la red", () => new ErrorBandeja(0, null, "")],
  ])("si agregar falla (%s) relee y dice qué quedó", async (_, segunda) => {
    let veces = 0;
    responder = (ruta) => {
      if (ruta !== "masivo") return { id: "c1", etiquetas: [{ id: "e3", nombre: "Tres" }] };
      return veces++ ? segunda() : bien;
    };
    montar();
    await marcarYQuitar();
    enDialogo("Guardar etiquetas");
    const aviso = await screen.findByRole("alert");
    expect(aviso).toHaveTextContent("Se quitó Uno, pero no se pudo agregar Dos");
    expect(aviso).toHaveTextContent("Ahora tiene: Tres.");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(onCambio).toHaveBeenCalled();
  });

  it("devolver al bot se confirma: cancelar no manda nada", async () => {
    montar();
    tocar("Devolver al bot");
    expect(screen.getByRole("dialog")).toHaveTextContent(/El bot vuelve a contestarle/);
    enDialogo("Cancelar");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(escritos()).toEqual([]);
  });

  it("devolver y reabrir van sin cuerpo", async () => {
    montar(detalle({ permisos: { ...permisos, puede_reabrir: true } }));
    tocar("Devolver al bot");
    enDialogo("Devolver al bot");
    await waitFor(() => expect(ancho().getByRole("button", { name: "Reabrir" })).toBeEnabled());
    tocar("Reabrir");
    await waitFor(() => expect(escritos().map((e) => e[0])).toEqual(["conversaciones/c1/devolver-al-bot", "conversaciones/c1/reabrir"]));
  });
});

describe("resolver", () => {
  const abrir = async () => {
    tocar("Resolver");
    await dialogo().findByRole("button", { name: "Vendido" });
  };

  it("manda el resultado y lo que se vio", async () => {
    montar();
    await abrir();
    enDialogo("Vendido");
    enDialogo("Resolver");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(escritos()).toEqual([["conversaciones/c1/resolver", "POST", { resultado_id: "r1", ultimo_entrante_visto: "m1", asignado_visto: "u2" }]]);
  });

  it("sin resultados configurados se confirma directo, sin selector", async () => {
    resultados = [];
    montar(detalle({ asignado: null, ultimo_entrante_id: null }));
    tocar("Resolver");
    await waitFor(() => expect(dialogo().getByRole("button", { name: "Resolver" })).toBeEnabled());
    expect(dialogo().queryByRole("searchbox")).toBeNull();
    enDialogo("Resolver");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(escritos()[0][2]).toEqual({ ultimo_entrante_visto: null, asignado_visto: null });
  });

  it("FALTA_RESULTADO marca el campo y vuelve a leer la lista", async () => {
    responder = () => new ErrorBandeja(400, "FALTA_RESULTADO", "Elegí el resultado con el que se cierra la conversación.");
    montar();
    await abrir();
    const antes = mocks.pedir.mock.calls.filter(([r]) => r === "resultados").length;
    enDialogo("Resolver");
    expect(await dialogo().findByRole("alert")).toHaveTextContent("Elegí el resultado");
    expect(screen.getByRole("group", { name: "Resultado del cierre" })).toHaveAttribute("data-marcado", "true");
    await waitFor(() => expect(mocks.pedir.mock.calls.filter(([r]) => r === "resultados").length).toBeGreaterThan(antes));
  });

  it("MENSAJE_NUEVO relee el hilo y la próxima confirmación manda el recibido", async () => {
    let veces = 0;
    responder = () => (veces++ ? { id: "c1" } : fallo("MENSAJE_NUEVO", { ultimo_entrante_id: "m2" }, "El cliente acaba de escribir."));
    montar();
    await abrir();
    enDialogo("Resolver");
    expect(await dialogo().findByRole("alert")).toHaveTextContent("El cliente acaba de escribir.");
    expect(onCambio).toHaveBeenCalledTimes(1);
    enDialogo("Resolver");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(escritos().map((e) => (e[2] as { ultimo_entrante_visto: string }).ultimo_entrante_visto)).toEqual(["m1", "m2"]);
  });
});

it("si ya hay otra abierta y mientras tanto se siguió escribiendo, no la mueve: ofrece ir", async () => {
  let rechazar: (e: unknown) => void = () => undefined;
  responder = () => new Promise((_, mal) => (rechazar = mal));
  montar(detalle({ estado: "CERRADA", permisos: { ...permisos, puede_tomar: false, puede_resolver: false, puede_reabrir: true } }));
  tocar("Reabrir");
  fireEvent.keyDown(document.body, { key: "h" });
  await act(async () => rechazar(fallo("HAY_OTRA_ABIERTA", { conversacion_id: "c9" })));
  expect(onIr).not.toHaveBeenCalled();
  expect(screen.getByRole("alert")).toHaveTextContent("Ya hay otra conversación abierta con este cliente");
  fireEvent.click(screen.getByRole("button", { name: "Ir" }));
  expect(onIr).toHaveBeenCalledWith("c9");
});

describe("foco al cerrar el diálogo", () => {
  it("vuelve al botón que lo abrió", async () => {
    montar();
    const asignar = ancho().getByRole("button", { name: "Asignar" });
    asignar.focus();
    fireEvent.click(asignar);
    enDialogo("Cancelar");
    await waitFor(() => expect(asignar).toHaveFocus());
  });

  it("los datos del cliente: un botón en ancho y en «Más» en angosto, también en solo lectura", async () => {
    const onCliente = vi.fn();
    render(<AccionesConversacion detalle={detalle()} yo="yo" soloLectura onCambio={onCambio} onIr={onIr} alPerderFoco={alPerderFoco} onCliente={onCliente} />);
    expect(nombres()).toEqual(["Cliente"]);
    tocar("Cliente");
    expect(angosto().getAllByRole("button")).toHaveLength(1);
    await userEvent.click(angosto().getByRole("button", { name: "Más" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Ver los datos del cliente" }));
    expect(onCliente).toHaveBeenCalledTimes(2);
  });

  it("abierto desde el menú vuelve al botón «Más»", async () => {
    montar();
    const mas = angosto().getByRole("button", { name: "Más" });
    await userEvent.click(mas);
    await userEvent.click(screen.getByRole("menuitem", { name: "Etiquetar" }));
    enDialogo("Cancelar");
    await waitFor(() => expect(mas).toHaveFocus());
  });

  it("si el botón ya no existe, va al encabezado", async () => {
    const { cambiar } = montar();
    const resolver = ancho().getByRole("button", { name: "Resolver" });
    resolver.focus();
    fireEvent.click(resolver);
    enDialogo("Cancelar");
    await waitFor(() => expect(resolver).toHaveFocus());
    cambiar(detalle({ permisos: { ...permisos, puede_resolver: false } }));
    expect(alPerderFoco).toHaveBeenCalledTimes(1);
  });

  it("si desaparece con el diálogo abierto, va al encabezado", async () => {
    const { cambiar } = montar();
    tocar("Resolver");
    cambiar(detalle({ permisos: { ...permisos, puede_resolver: false } }));
    enDialogo("Cancelar");
    await waitFor(() => expect(alPerderFoco).toHaveBeenCalled());
  });
});

describe("conflictos y errores", () => {
  it("no ofrece Tomar la que ya dice que atendés vos, aunque la API la permita", () => {
    montar(detalle({ asignado: { usuario_id: "yo", nombre: "Persona uno" } }));
    expect(nombres()).not.toContain("Tomar");
  });

  it("con el bot sí, aunque quede anotada a tu nombre", () => {
    montar(detalle({ estado: "BOT", asignado: { usuario_id: "yo", nombre: "Persona uno" } }));
    expect(nombres()).toContain("Tomar");
  });

  it("si falló cuando ya se estaba en otra, lo dice al volver", async () => {
    let listo!: (v: unknown) => void;
    responder = () => new Promise((ok) => (listo = ok));
    const vista = montar(detalle({ id: "c9" }));
    tocar("Tomar");
    vista.unmount();
    await act(async () => listo(fallo("SIN_PERMISO", {}, "No tenés permiso.")));
    montar(detalle({ id: "c9" }));
    expect(screen.getByRole("alert")).toHaveTextContent("No tenés permiso.");
  });

  it("CAMBIO_CONCURRENTE dice quién la tiene, refresca y la próxima va con eso", async () => {
    let veces = 0;
    responder = () => (veces++ ? { id: "c1" } : fallo("CAMBIO_CONCURRENTE", { asignado_a: "u7", asignado_nombre: "Persona siete" }));
    montar();
    tocar("Asignar");
    fireEvent.click(await dialogo().findByRole("button", { name: /Persona tres/ }));
    enDialogo("Asignar");
    expect(await dialogo().findByRole("alert")).toHaveTextContent("Ahora la tiene Persona siete");
    expect(onCambio).toHaveBeenCalled();
    enDialogo("Asignar");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(escritos().map((e) => (e[2] as { asignado_visto: string }).asignado_visto)).toEqual(["u2", "u7"]);
  });

  it("BOT_RESPONDIENDO ofrece Reintentar el mismo pedido", async () => {
    let veces = 0;
    responder = () => (veces++ ? { id: "c1" } : fallo("BOT_RESPONDIENDO"));
    montar();
    tocar("Tomar");
    expect(await screen.findByRole("alert")).toHaveTextContent("El bot está terminando de responder");
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(escritos()).toHaveLength(2);
  });

  it("CONVERSACION_CON_BOT ofrece Tomar", async () => {
    responder = (r) => (r.endsWith("/posponer") ? fallo("CONVERSACION_CON_BOT", {}, "La está atendiendo el bot.") : { id: "c1" });
    montar();
    tocar("Posponer");
    enDialogo(/En 1 hora/);
    const aviso = await screen.findByRole("alert");
    expect(aviso).toHaveTextContent("La está atendiendo el bot.");
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(within(aviso).getByRole("button", { name: "Tomar" }));
    await waitFor(() => expect(escritos().at(-1)![0]).toBe("conversaciones/c1/tomar"));
  });

  it("HAY_OTRA_ABIERTA lleva a la otra, y el aviso se ve al llegar", async () => {
    responder = () => fallo("HAY_OTRA_ABIERTA", { conversacion_id: "c2" });
    const primera = montar(detalle({ estado: "CERRADA", permisos: { ...permisos, puede_reabrir: true } }));
    tocar("Reabrir");
    await waitFor(() => expect(onIr).toHaveBeenCalledWith("c2"));
    primera.unmount();
    montar(detalle({ id: "c2" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Ya había otra conversación abierta");
  });

  it("una respuesta que llega con la conversación ya cambiada no mueve a ningún lado", async () => {
    let listo!: (v: unknown) => void;
    responder = () => new Promise((ok) => (listo = ok));
    const vista = montar(detalle({ id: "c8", estado: "CERRADA", permisos: { ...permisos, puede_reabrir: true } }));
    tocar("Reabrir");
    vista.unmount();
    await act(async () => listo(fallo("HAY_OTRA_ABIERTA", { conversacion_id: "c2" })));
    expect(onIr).not.toHaveBeenCalled();
  });

  it.each([
    ["BOT_APAGADO", "El bot está apagado."],
    ["SIN_PERMISO", "No tenés permiso."],
  ])("%s muestra el mensaje y relee", async (codigo, mensaje) => {
    responder = () => fallo(codigo, {}, mensaje);
    montar();
    tocar("Devolver al bot");
    enDialogo("Devolver al bot");
    expect(await screen.findByRole("alert")).toHaveTextContent(mensaje);
    expect(onCambio).toHaveBeenCalled();
  });

  it("sin red no se da por hecho ni por fallido: se relee", async () => {
    responder = () => new ErrorBandeja(0, null, "");
    montar();
    tocar("Tomar");
    expect(await screen.findByRole("alert")).toHaveTextContent("No sabemos si llegó a aplicarse");
    expect(onCambio).toHaveBeenCalled();
  });

  it("sesión vencida: lo dice", async () => {
    responder = () => new ErrorBandeja(401, null, "");
    montar();
    tocar("Tomar");
    expect(await screen.findByText("Tu sesión venció")).toBeInTheDocument();
  });
});
