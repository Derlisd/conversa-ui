// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { activarAvisos, cambiarPreferencia, crearAvisador, leerPreferencias, planDeEvento, tituloDePestania, type TipoAviso } from "./avisos";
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
    expect(plan({ tipo: "mensaje.estado", conversacionId: "c2", datos: { mensajeId: "m1", estado: "FALLIDO" } })).toEqual({ ...NADA, refrescarContadores: true });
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

  it("avisa lo que escribe el cliente en una mía; no lo que sale, ni lo de otra persona o sin asignar", () => {
    const e = { tipo: "mensaje.nuevo", conversacionId: "c2", asignadoA: "yo", datos: { mensajeId: "m1", direccion: "ENTRANTE" } };
    expect(plan(e).avisar).toBe("mensaje");
    expect(plan({ ...e, datos: { mensajeId: "m1", direccion: "SALIENTE" } }).avisar).toBeNull();
    expect(plan({ ...e, asignadoA: "p2" }).avisar).toBeNull();
    expect(plan({ ...e, asignadoA: null }).avisar).toBeNull();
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
  let abierta: string | null;
  const avisador = () => crearAvisador({ abrir, sonar, abierta: () => abierta });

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
    abierta = null;
    vi.spyOn(document, "hasFocus").mockImplementation(() => enfocada);
    vi.spyOn(window, "focus").mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  const avisar = async (...que: [TipoAviso, string][]) => {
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
    expect(leerPreferencias()).toEqual({ activos: true, sonido: true, asignaciones: true, mensajes: true, siguiente: true });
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

  const permitir = async () => {
    await activarAvisos();
    NotificacionFalsa.permission = "granted";
  };

  it("mensajes nuevos: uno por conversación, sin decir de quién; el clic abre la suya", async () => {
    await permitir();
    await avisar(["mensaje", "c1"], ["mensaje", "c1"], ["mensaje", "c2"]);
    expect(creadas.map((n) => n.titulo)).toEqual(["Mensajes nuevos en una conversación tuya", "Mensajes nuevos en una conversación tuya"]);
    expect(creadas[0].opciones.tag).not.toBe(creadas[1].opciones.tag);
    creadas[1].onclick!();
    expect(abrir).toHaveBeenCalledWith("c2");
    expect(sonar).toHaveBeenCalledTimes(1);
  });

  it("muchas a la vez son una sola notificación", async () => {
    await permitir();
    await avisar(...["c1", "c2", "c3", "c4"].map((c): [TipoAviso, string] => ["mensaje", c]));
    expect(creadas.map((n) => n.titulo)).toEqual(["Mensajes nuevos en 4 conversaciones tuyas"]);
  });

  it("de la que estoy mirando con la ventana al frente, ni suena; con otra ventana al frente, sí", async () => {
    await permitir();
    abierta = "c1";
    enfocada = true;
    await avisar(["mensaje", "c1"]);
    expect(sonar).not.toHaveBeenCalled();
    await avisar(["mensaje", "c2"]);
    expect(sonar).toHaveBeenCalledTimes(1);
    expect(creadas).toHaveLength(0);
    enfocada = false;
    await avisar(["mensaje", "c1"]);
    expect(creadas).toHaveLength(1);
  });

  it("cada clase se apaga por separado", async () => {
    await permitir();
    cambiarPreferencia({ mensajes: false });
    await avisar(["mensaje", "c1"], ["mencion", "c1"]);
    expect(creadas.map((n) => n.titulo)).toEqual(["Te mencionaron en una nota"]);
    cambiarPreferencia({ mensajes: true, asignaciones: false });
    await avisar(["mensaje", "c1"], ["mencion", "c1"], ["asignada", "c1"]);
    expect(creadas).toHaveLength(2);
    expect(sonar).toHaveBeenCalledTimes(2);
  });

  describe("con varias pestañas", () => {
    const canales = new Set<CanalFalso>();
    class CanalFalso {
      onmessage: ((e: { data: unknown }) => void) | null = null;
      constructor(readonly name: string) {
        canales.add(this);
      }
      postMessage(data: unknown) {
        canales.forEach((c) => c !== this && c.name === this.name && c.onmessage?.({ data }));
      }
      close() {
        canales.delete(this);
      }
    }
    beforeEach(() => {
      canales.clear();
      vi.stubGlobal("BroadcastChannel", CanalFalso);
    });

    it("suena y notifica una sola, aunque a otra le llegue tarde", async () => {
      await permitir();
      const [a, b, c] = [avisador(), avisador(), avisador()];
      a.avisar("mensaje", "c1");
      b.avisar("mensaje", "c1");
      await vi.advanceTimersByTimeAsync(1500);
      c.avisar("mensaje", "c1");
      await vi.advanceTimersByTimeAsync(5000);
      expect([creadas.length, sonar.mock.calls.length]).toEqual([1, 1]);
      // Otro mensaje, más adelante, se avisa de nuevo.
      [a, b, c].forEach((x) => x.avisar("mensaje", "c1"));
      await vi.advanceTimersByTimeAsync(1500);
      expect(creadas).toHaveLength(2);
    });

    it("si una la está mostrando al frente, las demás callan", async () => {
      await permitir();
      const alFrente = crearAvisador({ abrir, sonar, abierta: () => "c1" });
      const otra = avisador();
      otra.avisar("mensaje", "c1");
      enfocada = true;
      alFrente.avisar("mensaje", "c1");
      enfocada = false;
      await vi.advanceTimersByTimeAsync(3000);
      expect([creadas.length, sonar.mock.calls.length]).toEqual([0, 0]);
    });
  });

  it("si el navegador no deja crearla (Android), igual suena", async () => {
    await activarAvisos();
    vi.stubGlobal("Notification", Object.assign(function () { throw new TypeError("Illegal constructor"); }, { permission: "granted" }));
    await avisar(["mencion", "c1"]);
    expect(sonar).toHaveBeenCalledTimes(1);
  });
});

describe("planDeEvento del tablero", () => {
  it("el cambio de etapa pone al día las tarjetas y, de la abierta, el hilo; los contadores no", () => {
    expect(plan({ tipo: "conversacion.etapa" })).toEqual({ ...NADA, refrescarHilo: true, refrescarLista: true });
    expect(plan({ tipo: "conversacion.etapa", conversacionId: "c2" })).toEqual({ ...NADA, refrescarLista: true });
  });
});
