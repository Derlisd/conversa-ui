// @vitest-environment jsdom
/** Qué pasó con un envío del que no llegó respuesta: lo dice la API por su `clave_cliente`, nunca el parecido con lo que hay en el hilo. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { descartarEnvio, enviar, escucharEnvios, recuperarEnvios, reintentarEnvio, type Contenido, type Suceso } from "./envio";
import { ErrorBandeja } from "./errores";
import { hayAlgoSinEnviar, leerEntrada, vaciarEntradas } from "./redactor";
import { reintentarMensaje } from "./reintentos";

const mocks = vi.hoisted(() => ({ pedir: vi.fn() }));
vi.mock("./cliente", () => ({ pedir: mocks.pedir }));

const LLAVE = "yo:c1";
const corte = () => new ErrorBandeja(0, null, "");
const REGISTRADO = (estado: string | null = "ENVIADO") => ({ estado: "REGISTRADO", mensaje: { id: "m1", estado, fecha: "2026-12-01T10:00:00.000Z", autor_usuario_id: "yo" } });
const ANULADO = { estado: "ANULADO" };
const EN_CURSO = { estado: "EN_CURSO" };

let envio: () => unknown;
let comprobacion: () => unknown;
const onEnviado = vi.fn();
const sucesos: Suceso[] = [];
let dejar = () => undefined as void;

const de = (final: RegExp) => mocks.pedir.mock.calls.filter(([r]) => final.test(r));
const comprobadas = () => de(/\/comprobar$/).map(([r]) => /^conversaciones\/c1\/envios\/(.+)\/comprobar$/.exec(r)![1]);
const claves = () => de(/\/(mensajes|adjuntos|plantilla|notas|reintentar)$/).map(([, { cuerpo }]) => (cuerpo instanceof FormData ? cuerpo.get("clave_cliente") : cuerpo.clave_cliente));
const pasar = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const entrada = () => leerEntrada(LLAVE);

beforeEach(() => {
  vi.useFakeTimers();
  vaciarEntradas();
  sessionStorage.clear();
  onEnviado.mockReset();
  sucesos.length = 0;
  envio = corte;
  comprobacion = () => EN_CURSO;
  mocks.pedir.mockReset().mockImplementation(async (ruta: string) => {
    const r = await (ruta.endsWith("/comprobar") ? comprobacion : envio)();
    if (r instanceof Error) throw r;
    return r;
  });
  dejar = escucharEnvios(LLAVE, (s) => void sucesos.push(s));
});
afterEach(() => {
  dejar();
  vi.useRealTimers();
});

const TEXTO: Contenido = { clase: "texto", texto: "Hola" };
const mandar = async (contenido: Contenido = TEXTO) => {
  enviar({ llave: LLAVE, conversacionId: "c1", nombre: "Cliente uno", yo: "yo", contenido, clave: null, vistoHasta: null, ultimoEntrante: null, onEnviado });
  await pasar(0);
};
const reintento = async () => {
  reintentarMensaje({ llave: LLAVE, conversacionId: "c1", nombre: "Cliente uno", yo: "yo", mensajeId: "f1", onEnviado });
  await pasar(0);
};
/** Como recargar: se pierde la memoria, no lo anotado en la pestaña. */
const recargar = () => {
  const guardado = sessionStorage.getItem("bandeja:en-duda");
  vaciarEntradas();
  if (guardado) sessionStorage.setItem("bandeja:en-duda", guardado);
  recuperarEnvios("yo", onEnviado);
};

const CLASES: [string, Contenido][] = [
  ["texto", TEXTO],
  ["adjunto", { clase: "adjunto", archivo: new File(["x"], "a.pdf", { type: "application/pdf" }), texto: "Hola" }],
  ["plantilla", { clase: "plantilla", nombre: "p", idioma: "es", variables: [], texto: "Hola" }],
  ["nota", { clase: "nota", texto: "Hola", menciones: [], elegidas: [] }],
];

describe.each(CLASES)("%s sin respuesta", (clase, contenido) => {
  it("se pregunta por su clave; en curso sigue en duda y, registrado, salió", async () => {
    await mandar(contenido);
    expect(entrada().envio?.fase).toBe("incierto");
    await pasar(60_000);
    expect(entrada().envio?.fase).toBe("incierto");
    comprobacion = () => REGISTRADO(clase === "nota" ? null : "ENVIADO");
    await pasar(40_000);
    expect(entrada().envio).toBeNull();
    expect(entrada().aviso).toMatchObject({ bueno: true });
    expect(sucesos.at(-1)).toMatchObject({ tipo: "listo", item: { id: "m1", texto: "Hola" } });
    expect(onEnviado).toHaveBeenCalledTimes(1);
    // Siempre la clave con la que se mandó, y se mandó una sola vez.
    expect(claves()).toHaveLength(1);
    expect(new Set(comprobadas())).toEqual(new Set(claves()));
    expect(claves()[0]).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("anulado: recién ahí no salió, y el envío nuevo lleva otra clave", async () => {
    comprobacion = () => ANULADO;
    await mandar(contenido);
    await pasar(1_500);
    expect(entrada().envio).toBeNull();
    expect(entrada().aviso?.texto).toMatch(/no (salió|se guardó)/);
    envio = () => REGISTRADO().mensaje;
    reintentarEnvio(LLAVE, { vistoHasta: null, ultimoEntrante: null });
    await pasar(0);
    expect(claves()).toHaveLength(2);
    expect(claves()[1]).not.toBe(claves()[0]);
  });
});

describe("salir con un envío en el aire", () => {
  /** Sale mientras se espera la respuesta, que llega después. */
  const salirYResponder = async (pedirlo: () => Promise<void>, r: unknown) => {
    let responder!: (r: unknown) => void;
    envio = () => new Promise((f) => (responder = f));
    await pedirlo();
    dejar();
    vaciarEntradas();
    responder(r);
    await pasar(60_000);
  };
  const nadaQueda = () => {
    expect(hayAlgoSinEnviar()).toBe(false);
    expect(entrada()).toMatchObject({ envio: null, aviso: null, borrador: { texto: "", nota: "" } });
    expect([entrada().falloEnHilo, entrada().reintentos]).toEqual([undefined, undefined]);
    expect(comprobadas()).toHaveLength(0);
    expect(onEnviado).not.toHaveBeenCalled();
  };
  const RESPUESTAS: [string, unknown][] = [
    ["se corta", corte()],
    ["se rechaza", new ErrorBandeja(409, "VENTANA_CERRADA", "x")],
    ["otra persona respondió", new ErrorBandeja(409, "OTRO_RESPONDIO", "x")],
    ["sale", REGISTRADO("FALLIDO").mensaje],
  ];

  it.each(RESPUESTAS)("si %s, no vuelve nada a la memoria", async (_, r) => {
    await salirYResponder(() => mandar(), r);
    nadaQueda();
  });

  it.each(RESPUESTAS)("un reintento, si %s, tampoco", async (_, r) => {
    await salirYResponder(reintento, r);
    nadaQueda();
  });
});

describe("un 5xx con código", () => {
  const error = () => new ErrorBandeja(503, "SERVICIO_NO_DISPONIBLE", "x");

  it("deja el envío en duda: no dice que no salió ni genera otra clave", async () => {
    envio = error;
    await mandar();
    expect(entrada()).toMatchObject({ envio: { fase: "incierto" }, aviso: null, borrador: { texto: "" } });
    reintentarEnvio(LLAVE, { vistoHasta: null, ultimoEntrante: null });
    await pasar(5_000);
    expect(claves()).toHaveLength(1);
    expect(new Set(comprobadas())).toEqual(new Set(claves()));
  });

  it("deja en duda un reintento", async () => {
    envio = error;
    await reintento();
    expect(entrada().reintentos?.f1.fase).toBe("incierto");
  });
});

describe("comprobar", () => {
  it("registrado como FALLIDO no se festeja: queda en el hilo con su estado", async () => {
    comprobacion = () => REGISTRADO("FALLIDO");
    await mandar();
    await pasar(1_500);
    expect(entrada()).toMatchObject({ envio: null, aviso: null });
    expect(sucesos.at(-1)).toMatchObject({ tipo: "listo", item: { estado: "FALLIDO" } });
  });

  it("si la consulta falla sigue en duda, por mucho que pase, con esperas crecientes", async () => {
    comprobacion = corte;
    await mandar();
    await pasar(600_000);
    expect(entrada().envio?.fase).toBe("incierto");
    expect(entrada().aviso).toBeNull();
    expect(comprobadas().length).toBeGreaterThan(10);
    expect(comprobadas().length).toBeLessThan(30);
  });

  it("espera lo que pide la API", async () => {
    comprobacion = () => new ErrorBandeja(429, null, "", {}, 60_000);
    await mandar();
    await pasar(59_000);
    expect(comprobadas()).toHaveLength(1);
    await pasar(3_000);
    expect(comprobadas()).toHaveLength(2);
  });

  it("al volver la red pregunta en el momento; y a mano también, sin mandar de nuevo", async () => {
    comprobacion = corte;
    await mandar();
    await pasar(100_000);
    const antes = comprobadas().length;
    window.dispatchEvent(new Event("online"));
    await pasar(0);
    expect(comprobadas()).toHaveLength(antes + 1);
    comprobacion = () => REGISTRADO();
    reintentarEnvio(LLAVE, { vistoHasta: null, ultimoEntrante: null });
    await pasar(0);
    expect(entrada().envio).toBeNull();
    expect(claves()).toHaveLength(1);
  });

  it("con la sesión vencida lo dice y sigue en duda; al volver a entrar se aclara", async () => {
    comprobacion = () => new ErrorBandeja(401, null, "");
    await mandar();
    await pasar(1_500);
    expect(entrada()).toMatchObject({ envio: { fase: "incierto" }, aviso: { sesion: true } });
    comprobacion = () => REGISTRADO();
    await pasar(40_000);
    expect(entrada()).toMatchObject({ envio: null, aviso: { bueno: true } });
  });

  it("en duda no se descarta, salvo que la API diga que no la conoce", async () => {
    await mandar();
    descartarEnvio(LLAVE);
    expect(entrada().envio?.fase).toBe("incierto");
    comprobacion = () => new ErrorBandeja(404, "CONVERSACION_NO_ENCONTRADA", "");
    await pasar(5_000);
    expect(entrada().envio?.fase).toBe("incierto");
    descartarEnvio(LLAVE);
    expect(entrada().envio).toBeNull();
    const antes = comprobadas().length;
    await pasar(60_000);
    expect(comprobadas()).toHaveLength(antes);
  });

  it("CLAVE_ANULADA tardío es que no salió: vuelve y se manda con otra clave", async () => {
    envio = () => new ErrorBandeja(409, "CLAVE_ANULADA", "Ese envío se dio por no salido: mandalo de nuevo.");
    await mandar();
    expect(entrada()).toMatchObject({ envio: null, borrador: { texto: "Hola", clave: null }, aviso: { reintentar: true } });
    expect(entrada().aviso?.texto).toContain("no salió");
    reintentarEnvio(LLAVE, { vistoHasta: null, ultimoEntrante: null });
    await pasar(0);
    expect(claves()[1]).not.toBe(claves()[0]);
  });
});

describe("«Reintentar» de un mensaje que falló", () => {
  const estado = () => entrada().reintentos?.f1;

  it("cada intento lleva una clave nueva", async () => {
    envio = () => new ErrorBandeja(409, "BOT_RESPONDIENDO", "El bot está respondiendo.");
    await reintento();
    expect(estado()).toMatchObject({ fase: "fallo", texto: "El bot está respondiendo." });
    await reintento();
    expect(new Set(claves()).size).toBe(2);
  });

  it("sin respuesta queda en duda y no se repite; registrado, salió", async () => {
    await reintento();
    expect(estado()?.fase).toBe("incierto");
    await reintento();
    expect(claves()).toHaveLength(1);
    comprobacion = () => REGISTRADO();
    await pasar(5_000);
    expect(estado()?.fase).toBe("hecho");
    expect(comprobadas()).toContain(claves()[0]);
    expect(sucesos.at(-1)).toMatchObject({ tipo: "reintento", de: "f1", mensaje: { id: "m1" } });
    expect(onEnviado).toHaveBeenCalled();
  });

  it.each([
    ["anulado", () => ((envio = corte), (comprobacion = () => ANULADO))],
    ["CLAVE_ANULADA", () => (envio = () => new ErrorBandeja(409, "CLAVE_ANULADA", "x"))],
  ])("%s: no salió y se puede volver a probar", async (_, preparar) => {
    preparar();
    await reintento();
    await pasar(1_500);
    expect(estado()).toMatchObject({ fase: "fallo", texto: expect.stringContaining("No salió") });
    await reintento();
    expect(claves()[1]).not.toBe(claves()[0]);
  });

  it("si nadie mira esa conversación, queda anotado que no salió", async () => {
    dejar();
    comprobacion = () => ANULADO;
    await reintento();
    await pasar(1_500);
    expect(entrada().falloEnHilo).toEqual({ nombre: "Cliente uno" });
  });
});

describe("al recargar la página", () => {
  it("lo que estaba saliendo se comprueba, sin guardar el texto", async () => {
    envio = () => new Promise(() => undefined);
    await mandar();
    expect(sessionStorage.getItem("bandeja:en-duda")).not.toContain("Hola");
    expect(localStorage).toHaveLength(0);
    recargar();
    expect(entrada().envio).toMatchObject({ fase: "incierto", recuperado: true });
    comprobacion = () => REGISTRADO();
    await pasar(1_500);
    expect(comprobadas()).toEqual(claves());
    expect(entrada()).toMatchObject({ envio: null, aviso: { bueno: true } });
    // No se dibuja un mensaje sin texto: se relee el hilo.
    expect(sucesos.at(-1)).toEqual({ tipo: "releer" });
    expect(onEnviado).toHaveBeenCalled();
    expect(sessionStorage.getItem("bandeja:en-duda")).toBeNull();
  });

  it("si no salió lo dice hasta que se escriba, y no ofrece repetir lo que ya no se tiene", async () => {
    await mandar();
    recargar();
    comprobacion = () => ANULADO;
    await pasar(1_500);
    expect(entrada()).toMatchObject({ envio: null, borrador: { texto: "" }, aviso: { perdido: true } });
    expect(entrada().aviso?.reintentar).toBeFalsy();
  });

  it("también un reintento", async () => {
    await reintento();
    recargar();
    expect(entrada().reintentos?.f1.fase).toBe("incierto");
    comprobacion = () => REGISTRADO();
    await pasar(1_500);
    expect(entrada().reintentos?.f1.fase).toBe("hecho");
  });

  it("lo que ya se aclaró no se vuelve a preguntar; lo de otra persona, tampoco", async () => {
    envio = () => REGISTRADO().mensaje;
    await mandar();
    expect(sessionStorage.getItem("bandeja:en-duda")).toBeNull();
    sessionStorage.setItem("bandeja:en-duda", JSON.stringify([{ persona: "otra", conversacionId: "c1", clave: "k", clase: "mensaje" }, { basura: 1 }]));
    recuperarEnvios("yo", onEnviado);
    await pasar(5_000);
    expect(comprobadas()).toHaveLength(0);
    expect(sessionStorage.getItem("bandeja:en-duda")).toBeNull();
  });

  it("salir lo olvida, y volver a la bandeja sin recargar no lo duplica", async () => {
    await mandar();
    recuperarEnvios("yo", onEnviado);
    expect(entrada().envio?.recuperado).toBeUndefined();
    vaciarEntradas();
    expect(sessionStorage.getItem("bandeja:en-duda")).toBeNull();
    await pasar(5_000);
    expect(comprobadas()).toHaveLength(0);
  });
});
