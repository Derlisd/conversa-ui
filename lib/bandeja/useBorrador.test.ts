// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorBandeja } from "./errores";
import type { Envio } from "./envio";
import { cambiarEntrada, leerEntrada, vaciarEntradas } from "./redactor";
import { useBorrador, type OpcionesBorrador } from "./useBorrador";

const mocks = vi.hoisted(() => ({ pedir: vi.fn() }));
vi.mock("./cliente", () => ({ pedir: mocks.pedir }));

const b = (texto: string, no_verificados: string[] = []) => ({ borrador: { uso_id: `uso-${texto}`, texto, no_verificados }, motivo: null });
const sin = (motivo: string) => ({ borrador: null, motivo });
let responder: (cuerpo: { automatico?: boolean; indicacion?: string }, ruta: string) => unknown;
const base: OpcionesBorrador = { llave: "yo:a", conversacionId: "a", vacio: true, activo: true, mia: true, ultimoEntrante: "e1", ultimaRespuesta: "t1" };
const montar = (o: Partial<OpcionesBorrador> = {}) => {
  let props = { ...base, ...o };
  const h = renderHook((p: OpcionesBorrador) => useBorrador(p), { initialProps: props });
  return { ...h, cambiar: (c: Partial<OpcionesBorrador>) => h.rerender((props = { ...props, ...c })), ia: () => h.result.current };
};
const pasar = (ms = 10_000) => act(() => vi.advanceTimersByTimeAsync(ms));
const pedidos = () => mocks.pedir.mock.calls.filter(([r]) => r.endsWith("/borrador")).map(([, o]) => o.cuerpo);

beforeEach(() => {
  vi.useFakeTimers();
  vaciarEntradas();
  responder = () => b("Hola");
  mocks.pedir.mockReset().mockImplementation(async (ruta: string, o: { cuerpo?: object } = {}) => {
    const r = await responder(o.cuerpo ?? {}, ruta);
    if (r instanceof Error) throw r;
    return r;
  });
});
afterEach(() => vi.useRealTimers());

describe("el automático", () => {
  it("se pide una vez al abrir la mía y muestra la sugerencia", async () => {
    const { ia, cambiar } = montar();
    await pasar();
    expect(ia().sugerencia?.texto).toBe("Hola");
    cambiar({});
    await pasar();
    expect(pedidos()).toEqual([{ automatico: true }]);
  });

  it.each([
    ["no es mía", { mia: false }],
    ["no se le puede escribir", { activo: false }],
    ["ya hay algo escrito", { vacio: false }],
    ["el cliente no escribió", { ultimoEntrante: null }],
  ])("no se pide si %s", async (_, o) => {
    montar(o);
    await pasar();
    expect(pedidos()).toEqual([]);
  });

  it("sin borrador no muestra error, y si falla tampoco; el manual sí dice por qué", async () => {
    responder = () => sin("SIN_TECHO");
    const uno = montar();
    await pasar();
    expect([uno.ia().sugerencia, uno.ia().error, uno.ia().pidiendo]).toEqual([null, null, false]);
    responder = () => new ErrorBandeja(502, null, "");
    const dos = montar({ conversacionId: "b", llave: "yo:b" });
    await pasar();
    expect([dos.ia().error, dos.ia().pidiendo]).toEqual([null, false]);
    responder = () => new ErrorBandeja(409, "SIN_TECHO", "");
    act(() => dos.ia().pedir());
    expect(dos.ia().pidiendo).toBe(true);
    await pasar();
    expect(dos.ia().error).toMatch(/tope de IA/);
    expect(dos.ia().pidiendo).toBe(false);
  });

  it("un mensaje nuevo del cliente invalida la que se ve, y varios seguidos piden una sola", async () => {
    const { ia, cambiar } = montar();
    await pasar();
    responder = () => b("Nueva");
    cambiar({ ultimoEntrante: "e2" });
    expect(ia().sugerencia).toBeNull();
    await pasar(500);
    cambiar({ ultimoEntrante: "e3" });
    await pasar();
    expect(ia().sugerencia?.texto).toBe("Nueva");
    expect(pedidos()).toHaveLength(2);
  });

  it("dos mensajes seguidos apenas abierta pagan una sola", async () => {
    // Al abrir no había nada pendiente.
    const { ia, cambiar } = montar({ mia: false });
    await pasar(100);
    cambiar({ mia: true, ultimoEntrante: "e2" });
    await pasar(1_000);
    cambiar({ ultimoEntrante: "e3" });
    await pasar();
    expect(pedidos()).toHaveLength(1);
    expect(ia().sugerencia?.texto).toBe("Hola");
  });

  it("si el cliente acaba de escribir cuando se abre, también se espera a que termine; si no, sale enseguida", async () => {
    const reciente = montar({ ultimoEntranteEn: new Date(Date.now() - 500).toISOString() });
    await pasar(1_000);
    expect(pedidos()).toHaveLength(0);
    reciente.cambiar({ ultimoEntrante: "e2", ultimoEntranteEn: new Date().toISOString() });
    await pasar();
    expect(pedidos()).toHaveLength(1);
    reciente.unmount();
    montar({ llave: "yo:b", conversacionId: "b", ultimoEntranteEn: new Date(Date.now() - 60_000).toISOString() });
    await pasar(500);
    expect(pedidos()).toHaveLength(2);
  });

  it("si alguien ya contestó, la sugerencia deja de valer y no se pide otra", async () => {
    const { ia, cambiar } = montar();
    await pasar();
    cambiar({ ultimaRespuesta: "t2", mia: false });
    await pasar();
    expect(ia().sugerencia).toBeNull();
    expect(pedidos()).toHaveLength(1);
  });

  it.each([
    ["CONVERSACION_NO_ENCONTRADA", "Ya no tenés acceso a esta conversación."],
    ["BANDEJA_EN_MODO_CHATWOOT", "Tu empresa ahora atiende desde otra herramienta: desde acá no se puede responder."],
  ])("a mano, %s dice lo que pasó", async (codigo, texto) => {
    responder = () => new ErrorBandeja(409, codigo, "");
    const { ia } = montar({ mia: false });
    act(() => ia().pedir());
    await pasar();
    expect(ia().error).toBe(texto);
  });

  describe("en una pestaña de fondo", () => {
    let vista: DocumentVisibilityState;
    beforeEach(() => {
      vista = "hidden";
      vi.spyOn(document, "visibilityState", "get").mockImplementation(() => vista);
    });
    afterEach(() => void vi.restoreAllMocks());
    const volver = async () => {
      vista = "visible";
      act(() => void document.dispatchEvent(new Event("visibilitychange")));
      await pasar(0);
    };

    it("no se pide; al volver sí, una sola vez", async () => {
      const { ia } = montar();
      await pasar(60_000);
      expect(pedidos()).toEqual([]);
      await volver();
      expect(ia().sugerencia?.texto).toBe("Hola");
      await volver();
      await pasar();
      expect(pedidos()).toEqual([{ automatico: true }]);
    });

    it.each<[string, (h: ReturnType<typeof montar>) => void]>([
      ["ya se contestó", (h) => h.cambiar({ mia: false, ultimaRespuesta: "t2" })],
      ["se le está contestando", () => cambiarEntrada("yo:a", { envio: { clave: "k", fase: "enviando", contenido: { clase: "texto", texto: "Va" } } as Envio })],
      ["se cerró la conversación", (h) => h.unmount()],
    ])("al volver no se pide si %s", async (_, hacer) => {
      const h = montar();
      await pasar();
      act(() => hacer(h));
      await volver();
      await pasar();
      expect(pedidos()).toEqual([]);
    });

    it("tampoco vuelve a preguntar por la que prepara otra pestaña hasta que se la mire", async () => {
      vista = "visible";
      let veces = 0;
      responder = () => (++veces < 2 ? sin("EN_CURSO") : b("Listo"));
      const { ia } = montar();
      await pasar(1000);
      vista = "hidden";
      await pasar(60_000);
      expect(veces).toBe(1);
      await volver();
      expect(ia().sugerencia?.texto).toBe("Listo");
    });
  });

  it("si otra pestaña lo está preparando, vuelve a preguntar hasta que esté", async () => {
    let veces = 0;
    responder = () => (++veces < 3 ? sin("EN_CURSO") : b("Listo"));
    const { ia } = montar();
    await pasar(60_000);
    expect(ia().sugerencia?.texto).toBe("Listo");
    expect(veces).toBe(3);
  });

  it("con la IA apagada lo dice, para no ofrecer nada", async () => {
    responder = () => sin("IA_APAGADA");
    const { ia } = montar();
    await pasar();
    expect(ia().apagada).toBe(true);
    expect(ia().error).toBeNull();
  });
});

describe("lo que ya se contestó o se descartó", () => {
  const envio = (fase: Envio["fase"], clase = "texto", clave = "k1") => ({ clave, fase, contenido: { clase, texto: "Va" } }) as Envio;
  const poner = (e: Envio | null) => act(() => cambiarEntrada("yo:a", { envio: e }));
  /** Con la conversación abierta llega otro mensaje del cliente: la automática sale a los 2,5 s. */
  const conMensajeNuevo = async () => {
    const h = montar();
    await pasar();
    mocks.pedir.mockClear();
    h.cambiar({ ultimoEntrante: "e2" });
    await pasar(1000);
    return h;
  };

  it("sin nada de eso, la automática sale una sola vez", async () => {
    const { ia } = await conMensajeNuevo();
    expect(pedidos()).toEqual([]);
    await pasar(60_000);
    expect(pedidos()).toEqual([{ automatico: true }]);
    expect(ia().sugerencia?.texto).toBe("Hola");
  });

  it.each(["enviando", "confirmar", "incierto"] as const)("si se contesta antes de que salga, no se pide (envío «%s»)", async (fase) => {
    const { ia } = await conMensajeNuevo();
    poner(envio(fase));
    await pasar();
    expect(pedidos()).toEqual([]);
    // Salió, y el detalle nuevo todavía no llegó.
    poner(null);
    await pasar();
    expect([pedidos(), ia().sugerencia]).toEqual([[], null]);
  });

  it("al abrir con un envío en duda tampoco se pide sola, pero sí a mano", async () => {
    poner(envio("incierto"));
    const { ia } = montar();
    await pasar();
    expect(pedidos()).toEqual([]);
    act(() => ia().pedir());
    await pasar();
    expect(ia().sugerencia?.texto).toBe("Hola");
  });

  /** El cliente escribe mientras sale algo de antes, que a los 2,5 s sigue sin resolverse. */
  const conEnvioDeAntes = async () => {
    const h = montar();
    await pasar();
    mocks.pedir.mockClear();
    poner(envio("enviando"));
    h.cambiar({ ultimoEntrante: "e2" });
    await pasar();
    expect(pedidos()).toEqual([]);
    return h;
  };

  it("si el cliente escribe durante un envío que tarda, la automática sale una vez cuando termina", async () => {
    const { ia } = await conEnvioDeAntes();
    poner(envio("incierto"));
    await pasar();
    expect(pedidos()).toEqual([]);
    poner(null);
    await pasar();
    expect(pedidos()).toEqual([{ automatico: true }]);
    expect(ia().sugerencia?.texto).toBe("Hola");
    poner(envio("enviando", "nota", "k2"));
    poner(null);
    await pasar(60_000);
    expect(pedidos()).toHaveLength(1);
  });

  it.each<[string, (h: ReturnType<typeof montar>) => void]>([
    ["quedó contestado", (h) => h.cambiar({ ultimaRespuesta: "t3", mia: false })],
    ["se le contesta con otro envío", () => (poner(envio("enviando", "texto", "k2")), poner(null))],
    ["ya hay algo escrito", (h) => h.cambiar({ vacio: false })],
  ])("al terminar ese envío no se pide si %s", async (_, hacer) => {
    const h = await conEnvioDeAntes();
    poner(null);
    hacer(h);
    await pasar();
    expect(pedidos()).toEqual([]);
  });

  it("si durante ese envío se pidió a mano, al terminar no se paga otra", async () => {
    const { ia } = await conEnvioDeAntes();
    responder = () => sin("SIN_TECHO");
    act(() => ia().pedir());
    await pasar();
    poner(null);
    await pasar();
    expect(pedidos()).toEqual([{}]);
  });

  it("un envío en duda que contestaba ese mismo mensaje no lo pide al aclararse", async () => {
    poner({ ...envio("incierto"), ultimoEntrante: "e1" });
    montar();
    await pasar();
    poner(null);
    await pasar();
    expect(pedidos()).toEqual([]);
  });

  it("reintentar un mensaje que había fallado también es contestar", async () => {
    await conMensajeNuevo();
    act(() => cambiarEntrada("yo:a", { reintentos: { m1: { clave: "k1", fase: "enviando" } } }));
    await pasar();
    expect(pedidos()).toEqual([]);
  });

  it("guardar una nota no es contestarle: se pide igual", async () => {
    await conMensajeNuevo();
    poner(envio("enviando", "nota"));
    await pasar();
    expect(pedidos()).toEqual([{ automatico: true }]);
  });

  it("la pedida a mano y descartada antes de que salga la automática no vuelve", async () => {
    const { ia } = await conMensajeNuevo();
    act(() => ia().pedir());
    await pasar(500);
    expect(ia().sugerencia?.texto).toBe("Hola");
    act(() => ia().descartar());
    await pasar();
    expect(pedidos()).toEqual([{}]);
    expect(ia().sugerencia).toBeNull();
  });

  it.each([
    ["se contesta", () => cambiarEntrada("yo:a", { envio: envio("enviando") })],
    ["se descarta", (h: ReturnType<typeof montar>) => h.ia().descartar()],
  ])("si %s con el pedido en camino, lo que llega no se muestra", async (_, hacer) => {
    const h = await conMensajeNuevo();
    let listo!: (v: unknown) => void;
    responder = () => new Promise((ok) => (listo = ok));
    await pasar(2000);
    act(() => hacer(h));
    await act(async () => listo(b("Tarde")));
    expect([h.ia().sugerencia, h.ia().pidiendo]).toEqual([null, false]);
    poner(null);
    await pasar();
    expect(h.ia().sugerencia).toBeNull();
    expect(pedidos()).toHaveLength(1);
  });

  it("una sugerencia a la vista se va al reintentar un envío, y no vuelve cuando sale", async () => {
    const { ia } = montar();
    await pasar();
    poner(envio("enviando"));
    expect(ia().sugerencia).toBeNull();
    poner(null);
    expect(ia().sugerencia).toBeNull();
  });
});

describe("lo que llega tarde", () => {
  it("la sugerencia no pisa lo que ya escribí: no se muestra hasta que el campo quede vacío", async () => {
    const { ia, cambiar } = montar();
    await pasar(1000);
    cambiar({ vacio: false });
    expect(ia().sugerencia).toBeNull();
    cambiar({ vacio: true });
    expect(ia().sugerencia?.texto).toBe("Hola");
  });

  it("una respuesta de la conversación anterior se descarta", async () => {
    let listo!: (v: unknown) => void;
    responder = () => new Promise((ok) => (listo = ok));
    const { ia, cambiar } = montar({ mia: false });
    act(() => ia().pedir());
    cambiar({ conversacionId: "b", llave: "yo:b" });
    expect(ia().pidiendo).toBe(false);
    await act(async () => listo(b("De la otra")));
    expect(ia().sugerencia).toBeNull();
    cambiar({ conversacionId: "a", llave: "yo:a" });
    expect(ia().sugerencia).toBeNull();
  });

  it("si el cliente escribe mientras se prepara una pedida a mano, se descarta y se explica", async () => {
    let listo!: (v: unknown) => void;
    responder = () => new Promise((ok) => (listo = ok));
    const { ia, cambiar } = montar({ mia: false });
    act(() => ia().pedir());
    cambiar({ ultimoEntrante: "e2" });
    await act(async () => listo(b("Vieja")));
    expect(ia().sugerencia).toBeNull();
    expect(ia().error).toMatch(/mensaje nuevo/);
  });
});

describe("a mano", () => {
  it("manda la indicación, y dos pedidos seguidos son uno", async () => {
    const { ia } = montar({ mia: false });
    act(() => ia().pedir("Confirmar el precio"));
    act(() => ia().pedir());
    await pasar();
    expect(pedidos()).toEqual([{ indicacion: "Confirmar el precio" }]);
  });

  it("con una pedida a mano en camino, otra con indicación no se paga: avisa, y el aviso se va cuando llega", async () => {
    let listo!: (v: unknown) => void;
    responder = () => new Promise((ok) => (listo = ok));
    const { ia } = montar({ mia: false });
    act(() => ia().pedir());
    expect(ia().error).toBeNull();
    act(() => ia().pedir("Confirmar el precio"));
    expect([ia().pidiendo, ia().error]).toEqual([true, expect.stringMatching(/Ya se está preparando una sugerencia/)]);
    await act(async () => listo(b("Hola")));
    expect([ia().sugerencia?.texto, ia().error]).toEqual(["Hola", null]);
    expect(pedidos()).toEqual([{}]);
  });

  it("con la automática en camino, la que lleva indicación se pide como siempre", async () => {
    responder = ({ automatico }) => (automatico ? new Promise(() => undefined) : b("Con indicación"));
    const { ia } = montar();
    await pasar(1000);
    act(() => ia().pedir("Confirmar el precio"));
    await pasar();
    expect(pedidos()).toEqual([{ automatico: true }, { indicacion: "Confirmar el precio" }]);
    expect([ia().sugerencia?.texto, ia().error]).toEqual(["Con indicación", null]);
  });

  it("si el automático ya está en camino no paga otro; si vuelve sin nada, ahí sí pide", async () => {
    let listo!: (v: unknown) => void;
    responder = ({ automatico }) => (automatico ? new Promise((ok) => (listo = ok)) : b("A mano"));
    const { ia } = montar();
    await pasar(1000);
    act(() => ia().pedir());
    expect(pedidos()).toEqual([{ automatico: true }]);
    await act(async () => listo(sin("NO_DISPONIBLE")));
    await pasar();
    expect(pedidos()).toEqual([{ automatico: true }, {}]);
    expect(ia().sugerencia?.texto).toBe("A mano");
  });

  it.each([
    ["la atiende otra persona", { activo: false, mia: false }],
    ["ya hay algo escrito", { vacio: false }],
  ])("si la automática vuelve sin nada y %s, no paga la pedida a mano", async (_, cambio) => {
    let listo!: (v: unknown) => void;
    responder = () => new Promise((ok) => (listo = ok));
    const { ia, cambiar } = montar();
    await pasar(1000);
    act(() => ia().pedir());
    cambiar(cambio);
    await act(async () => listo(sin("NO_ASIGNADA")));
    await pasar();
    expect(pedidos()).toEqual([{ automatico: true }]);
    expect(ia().pidiendo).toBe(false);
  });

  it("si ya se está preparando en otra pestaña lo dice, sin pagar otra, y la muestra cuando está", async () => {
    let veces = 0;
    responder = () => (++veces < 3 ? sin("EN_CURSO") : b("Listo"));
    const { ia } = montar();
    await pasar(1000);
    act(() => ia().pedir());
    expect(ia().error).toMatch(/Ya se está preparando/);
    await pasar(5000);
    expect(ia().error).toMatch(/Ya se está preparando/);
    await pasar(60_000);
    expect([ia().sugerencia?.texto, ia().error]).toEqual(["Listo", null]);
    expect(pedidos()).toEqual([{ automatico: true }, { automatico: true }, { automatico: true }]);
  });

  it.each([["en la respuesta", () => sin("EN_CURSO")], ["como error", () => new ErrorBandeja(409, "EN_CURSO", "")]])("un EN_CURSO al pedirla a mano (%s) también", async (_, r) => {
    responder = ({ automatico }) => (automatico ? b("Listo") : r());
    const { ia } = montar({ mia: false });
    act(() => ia().pedir());
    await pasar(1000);
    expect([ia().pidiendo, ia().error]).toEqual([true, expect.stringMatching(/Ya se está preparando/)]);
    await pasar();
    expect([ia().sugerencia?.texto, ia().error]).toEqual(["Listo", null]);
  });

  it.each([
    [409, "MENSAJES_NO_DISPONIBLES", /No hay mensajes recientes/],
    [409, "IA_APAGADA", /apagada/],
    [409, "SIN_TECHO", /tope de IA/],
    [409, "CLAVE_IA_RECHAZADA", /clave/],
    [429, "TOPE_DIARIO", /hoy/],
    [404, "COPILOTO_FUERA_DEL_PLAN", /plan/],
    [503, "LLM_NO_DISPONIBLE", /no está respondiendo/],
    [401, null, /sesión venció/],
    [0, null, /Sin conexión/],
  ] as const)("%s %s se explica en palabras", async (status, codigo, texto) => {
    responder = () => new ErrorBandeja(status, codigo, "");
    const { ia } = montar({ mia: false });
    act(() => ia().pedir());
    await pasar();
    expect(ia().error).toMatch(texto);
  });
});

describe("aceptar y descartar", () => {
  it("aceptar devuelve el texto y avisa a la API; lo que hay que revisar queda anotado", async () => {
    responder = () => b("Sale 1.200", ["1.200"]);
    const { ia } = montar();
    await pasar();
    let texto = "";
    act(() => void (texto = ia().aceptar()));
    expect(texto).toBe("Sale 1.200");
    expect(mocks.pedir).toHaveBeenCalledWith("borradores/uso-Sale 1.200/aceptado", expect.objectContaining({ metodo: "POST" }));
    expect(ia().sugerencia).toBeNull();
    expect(leerEntrada("yo:a").porRevisar).toEqual({ texto: "Sale 1.200", datos: ["1.200"] });
  });

  it("si avisar falla no pasa nada", async () => {
    responder = (_, ruta) => (ruta.endsWith("/aceptado") ? new ErrorBandeja(404, null, "") : b("Hola"));
    const { ia } = montar();
    await pasar();
    act(() => void ia().aceptar());
    await pasar();
    expect(ia().error).toBeNull();
  });

  it("la descartada no vuelve sola, tampoco al reabrir la conversación, pero sí a mano", async () => {
    const { ia, unmount } = montar();
    await pasar();
    act(() => ia().descartar());
    expect(ia().sugerencia).toBeNull();
    unmount();
    const otra = montar();
    await pasar();
    expect(pedidos()).toHaveLength(1);
    act(() => otra.ia().pedir());
    await pasar();
    expect(otra.ia().sugerencia?.texto).toBe("Hola");
  });
});
