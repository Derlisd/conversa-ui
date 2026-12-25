// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { activarAvisos, cambiarPreferencia, crearAvisador, leerPreferencias, planDeEvento, tituloDePestania } from "./avisos";
import type { EventoCliente } from "./eventos";

const contexto = { abierta: "c1", yo: "yo", mias: new Set<string>(), accionesPropias: new Set<string>() };
const plan = (e: Partial<EventoCliente>, c: Partial<typeof contexto> = {}) => planDeEvento({ tipo: "conversacion.cambio", conversacionId: "c1", ...e }, { ...contexto, ...c });
const NADA = { releerMensaje: null, refrescarHilo: false, refrescarLista: false, refrescarContadores: false, quitar: null, avisar: null };

describe("planDeEvento", () => {
  it("mensaje.nuevo de la abierta refresca hilo, lista y contadores; de otra, solo lista y contadores", () => {
    expect(plan({ tipo: "mensaje.nuevo" })).toEqual({ ...NADA, refrescarHilo: true, refrescarLista: true, refrescarContadores: true });
    expect(plan({ tipo: "mensaje.nuevo", conversacionId: "c2" })).toEqual({ ...NADA, refrescarLista: true, refrescarContadores: true });
  });

  it("mensaje.estado de la abierta relee el mensaje entero; de otra, nada", () => {
    expect(plan({ tipo: "mensaje.estado", datos: { mensajeId: "m1", estado: "ENVIADO" } })).toEqual({ ...NADA, releerMensaje: "m1" });
    expect(plan({ tipo: "mensaje.estado", conversacionId: "c2", datos: { mensajeId: "m1" } })).toEqual(NADA);
  });

  it("una nota solo cambia el hilo abierto", () => {
    expect(plan({ tipo: "nota.nueva" })).toEqual({ ...NADA, refrescarHilo: true });
    expect(plan({ tipo: "nota.nueva", conversacionId: "c2" })).toEqual(NADA);
  });

  it.each(["asignacion", "estado", "etiquetas", "pospuesta"])("un cambio de %s refresca todo lo que lo muestra", (cambio) => {
    expect(plan({ datos: { cambio } })).toMatchObject({ refrescarHilo: true, refrescarLista: true, refrescarContadores: true });
  });

  it("mi lectura en otra pestaña baja los no leídos; la que acabo de hacer acá ya está aplicada, y la de otro no importa", () => {
    expect(plan({ datos: { cambio: "lectura", usuarioId: "yo" } })).toEqual({ ...NADA, refrescarLista: true, refrescarContadores: true });
    expect(plan({ datos: { cambio: "lectura", usuarioId: "yo" } }, { accionesPropias: new Set(["c1"]) })).toEqual(NADA);
    expect(plan({ datos: { cambio: "lectura", usuarioId: "p2" } })).toEqual(NADA);
  });

  it("conversacion.oculta quita la fila", () => {
    expect(plan({ tipo: "conversacion.oculta" })).toEqual({ ...NADA, quitar: "c1", refrescarContadores: true });
  });

  it("avisa al asignarme otra persona, no cuando la tomo yo ni si ya era mía", () => {
    const e = { conversacionId: "c2", asignadoA: "yo", datos: { cambio: "asignacion" } };
    expect(plan(e).avisar).toBe("asignada");
    expect(plan(e, { accionesPropias: new Set(["c2"]) }).avisar).toBeNull();
    expect(plan(e, { mias: new Set(["c2"]) }).avisar).toBeNull();
    expect(plan({ ...e, asignadoA: "p2" }).avisar).toBeNull();
    expect(plan({ ...e, datos: { cambio: "etiquetas" } }).avisar).toBeNull();
  });

  it("avisa al mencionarme; una mención para otro no avisa ni refresca", () => {
    expect(plan({ tipo: "mencion", datos: { usuarioId: "yo" } })).toEqual({ ...NADA, refrescarHilo: true, refrescarLista: true, refrescarContadores: true, avisar: "mencion" });
    expect(plan({ tipo: "mencion", datos: { usuarioId: "p2" } })).toEqual(NADA);
  });

  it("las señales y lo desconocido no recargan nada", () => {
    expect(plan({ tipo: "presencia.viendo" })).toEqual(NADA);
    expect(plan({ tipo: "otra.cosa" })).toEqual(NADA);
  });
});

it("el título lleva lo mío sin leer", () => {
  expect(tituloDePestania(3)).toBe("(3) Bandeja — Novasis Conecta");
  expect(tituloDePestania(0)).toBe("Bandeja — Novasis Conecta");
});

describe("avisos", () => {
  const creadas: { titulo: string; opciones: NotificationOptions; onclick: (() => void) | null; close(): void }[] = [];
  const pedirPermiso = vi.fn(async () => "granted" as NotificationPermission);
  class NotificacionFalsa {
    static permission: NotificationPermission = "default";
    static requestPermission = pedirPermiso;
    onclick: (() => void) | null = null;
    close = vi.fn();
    constructor(
      readonly titulo: string,
      readonly opciones: NotificationOptions,
    ) {
      creadas.push(this);
    }
  }
  const abrir = vi.fn();
  const sonar = vi.fn();
  let enfocada: boolean;
  const avisador = () => crearAvisador({ abrir, sonar });

  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    creadas.length = 0;
    abrir.mockClear();
    sonar.mockClear();
    pedirPermiso.mockClear();
    NotificacionFalsa.permission = "default";
    vi.stubGlobal("Notification", NotificacionFalsa);
    enfocada = false;
    vi.spyOn(document, "hasFocus").mockImplementation(() => enfocada);
    vi.spyOn(window, "focus").mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  const avisar = async (...que: ["asignada" | "mencion", string][]) => {
    const a = avisador();
    que.forEach(([tipo, id]) => a.avisar(tipo, id));
    await vi.advanceTimersByTimeAsync(1000);
  };

  it("sin activarlos no suenan ni notifican, ni se pide permiso solo", async () => {
    NotificacionFalsa.permission = "granted";
    await avisar(["asignada", "c1"]);
    expect(sonar).not.toHaveBeenCalled();
    expect(creadas).toHaveLength(0);
    expect(pedirPermiso).not.toHaveBeenCalled();
  });

  it("activarlos pide permiso y queda guardado; solo se guarda la preferencia", async () => {
    await activarAvisos();
    expect(pedirPermiso).toHaveBeenCalledTimes(1);
    expect(leerPreferencias()).toEqual({ activos: true, sonido: true });
    expect(Object.keys(localStorage)).toHaveLength(1);
  });

  it("la notificación no dice de quién ni qué; el clic enfoca y abre", async () => {
    await activarAvisos();
    NotificacionFalsa.permission = "granted";
    await avisar(["asignada", "c1"]);
    expect(creadas[0].titulo).toBe("Te asignaron una conversación");
    expect(JSON.stringify(creadas[0].opciones)).not.toContain("c1");
    creadas[0].onclick!();
    expect(window.focus).toHaveBeenCalled();
    expect(abrir).toHaveBeenCalledWith("c1");
    expect(sonar).toHaveBeenCalledTimes(1);
  });

  it("varias juntas son un solo aviso", async () => {
    await activarAvisos();
    NotificacionFalsa.permission = "granted";
    await avisar(["asignada", "c1"], ["asignada", "c2"], ["mencion", "c3"]);
    expect(creadas.map((n) => n.titulo)).toEqual(["Te asignaron 2 conversaciones", "Te mencionaron en una nota"]);
    expect(sonar).toHaveBeenCalledTimes(1);
  });

  it("con la bandeja a la vista solo suena; silenciado, solo notifica", async () => {
    await activarAvisos();
    NotificacionFalsa.permission = "granted";
    enfocada = true;
    await avisar(["mencion", "c1"]);
    expect(creadas).toHaveLength(0);
    expect(sonar).toHaveBeenCalledTimes(1);
    enfocada = false;
    cambiarPreferencia({ sonido: false });
    await avisar(["mencion", "c1"]);
    expect(creadas).toHaveLength(1);
    expect(sonar).toHaveBeenCalledTimes(1);
  });

  it("si el navegador no deja crearla (Android), igual suena", async () => {
    await activarAvisos();
    vi.stubGlobal("Notification", Object.assign(function () { throw new TypeError("Illegal constructor"); }, { permission: "granted" }));
    await avisar(["mencion", "c1"]);
    expect(sonar).toHaveBeenCalledTimes(1);
  });
});
