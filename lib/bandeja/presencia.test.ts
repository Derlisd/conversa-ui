// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { crearNombres } from "./nombres";
import { ContextoPresencia, crearPresencia, fraseDePresencia, usePresenciaDeConversaciones, useSenalEscribiendo, useSenalViendo } from "./presencia";
import { cambiarBorrador, cambiarEntrada } from "./redactor";

const pedidos: { url: string; init?: RequestInit }[] = [];
let senales: Record<string, unknown> = {};
let demora: Promise<void> | null = null;
const fetchFalso = vi.fn(async (url: string, init?: RequestInit) => {
  pedidos.push({ url, init });
  if (url.startsWith("/bandeja/api/senales")) {
    const foto = senales;
    await demora;
    return Response.json(foto);
  }
  return new Response(null, { status: 204 });
});
const senal = (tipo: "viendo" | "escribiendo", usuarioId: string, activo = true, ttlSegundos = tipo === "viendo" ? 30 : 6, conversacionId = "c1") => ({ tipo: `presencia.${tipo}`, conversacionId, datos: { usuarioId, activo, ttlSegundos } });
const mandadas = (cual: string) => pedidos.filter((p) => p.url.endsWith(`/${cual}`)).map((p) => (JSON.parse(p.init!.body as string) as { activo: boolean }).activo);
const pasar = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

let presencia: ReturnType<typeof crearPresencia>;
beforeEach(() => {
  vi.useFakeTimers();
  pedidos.length = 0;
  senales = {};
  demora = null;
  vi.stubGlobal("fetch", fetchFalso);
  presencia = crearPresencia("yo");
});
afterEach(() => {
  presencia.parar();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("usePresenciaDeConversaciones", () => {
  const wrapper = ({ children }: { children: ReactNode }) => createElement(ContextoPresencia, { value: { presencia, nombres: crearNombres() } }, children);
  const ver = (ids: string[]) => renderHook((p: string[]) => usePresenciaDeConversaciones(p), { wrapper, initialProps: ids });

  it("trae quién está ya, y no me cuenta a mí", async () => {
    senales = { c1: { viendo: ["yo", "p1"], escribiendo: ["p2"] } };
    const { result } = ver(["c1", "c2"]);
    await pasar(50);
    expect(pedidos.map((p) => p.url)).toEqual(["/bandeja/api/senales?conversaciones=c1,c2"]);
    expect(result.current.get("c1")).toEqual({ viendo: ["p1"], escribiendo: ["p2"] });
  });

  it("los eventos suman, quitan y vencen a los ttlSegundos", async () => {
    const { result } = ver(["c1"]);
    act(() => {
      presencia.aplicar(senal("viendo", "p1"));
      presencia.aplicar(senal("escribiendo", "p1"));
      presencia.aplicar(senal("viendo", "yo"));
    });
    expect(result.current.get("c1")).toEqual({ viendo: ["p1"], escribiendo: ["p1"] });
    await pasar(6000);
    expect(result.current.get("c1")).toEqual({ viendo: ["p1"], escribiendo: [] });
    act(() => presencia.aplicar(senal("viendo", "p1", false)));
    expect(result.current.get("c1")).toEqual({ viendo: [], escribiendo: [] });
  });

  it("renovar corre el vencimiento", async () => {
    const { result } = ver(["c1"]);
    act(() => presencia.aplicar(senal("viendo", "p1")));
    await pasar(20_000);
    act(() => presencia.aplicar(senal("viendo", "p1")));
    await pasar(20_000);
    expect(result.current.get("c1")!.viendo).toEqual(["p1"]);
  });

  it("una lectura vieja no revive a quien ya se fue", async () => {
    let llegar!: () => void;
    demora = new Promise((ok) => (llegar = ok));
    senales = { c1: { viendo: ["p1"], escribiendo: [] } };
    const { result } = ver(["c1"]);
    await pasar(50);
    act(() => presencia.aplicar(senal("viendo", "p1", false)));
    llegar();
    await pasar(0);
    expect(result.current.get("c1")!.viendo).toEqual([]);
  });

  it("no vuelve a preguntar por las que ya sigue, salvo tras un corte", async () => {
    const { rerender } = ver(["c1"]);
    await pasar(50);
    rerender(["c1", "c2"]);
    await pasar(50);
    presencia.reiniciar();
    await pasar(50);
    expect(pedidos.map((p) => p.url.split("=")[1])).toEqual(["c1", "c2", "c1,c2"]);
  });

  it("de a 100 como mucho por pedido", async () => {
    ver(Array.from({ length: 130 }, (_, i) => `c${i}`));
    await pasar(50);
    expect(pedidos.map((p) => p.url.split(",").length)).toEqual([100, 30]);
  });
});

describe("fraseDePresencia", () => {
  const nombre = (id: string) => ({ p1: "Persona uno", p2: "Persona dos", p3: "Persona tres" })[id];
  it.each([
    [["p1"], [], "Persona uno está viendo"],
    [["p1", "p2"], [], "Persona uno y Persona dos están viendo"],
    [["p1", "p2", "p3"], [], "Persona uno y 2 más están viendo"],
    [["p1"], ["p1"], "Persona uno está escribiendo…"],
    [["p1", "p2"], ["p1"], "Persona uno está escribiendo… · Persona dos está viendo"],
    [["desconocida"], [], "Alguien está viendo"],
    [[], [], null],
  ])("%j y %j", (viendo, escribiendo, frase) => {
    expect(fraseDePresencia({ viendo, escribiendo }, nombre)).toBe(frase);
  });
});

describe("mis señales", () => {
  it("viendo: al abrir, cada 20 s y activo:false al salir", async () => {
    const { rerender, unmount } = renderHook(({ id }) => useSenalViendo(id, true), { initialProps: { id: "c1" } });
    await pasar(40_000);
    expect(mandadas("c1/viendo")).toEqual([true, true, true]);
    rerender({ id: "c2" });
    expect(mandadas("c1/viendo")).toEqual([true, true, true, false]);
    unmount();
    expect(mandadas("c2/viendo")).toEqual([true, false]);
  });

  it("viendo: con la pestaña oculta no la estoy viendo", async () => {
    const visible = vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    const cambiar = (v: DocumentVisibilityState) => {
      visible.mockReturnValue(v);
      document.dispatchEvent(new Event("visibilitychange"));
    };
    const { unmount } = renderHook(() => useSenalViendo("c1", true));
    cambiar("hidden");
    await pasar(60_000);
    cambiar("visible");
    expect(mandadas("c1/viendo")).toEqual([true, false, true]);
    unmount();
    visible.mockRestore();
  });

  it("inactiva (solo lectura) no manda nada", async () => {
    renderHook(() => useSenalViendo("c1", false));
    renderHook(() => useSenalEscribiendo("c1", "yo:solo", false));
    act(() => cambiarBorrador("yo:solo", { texto: "hola" }));
    await pasar(30_000);
    expect(pedidos).toHaveLength(0);
  });

  it("escribiendo: como mucho cada 3 s, y se apaga al vaciar", async () => {
    const llave = "yo:e1";
    renderHook(() => useSenalEscribiendo("c1", llave, true));
    const teclear = (texto: string) => act(() => cambiarBorrador(llave, { modo: "respuesta", texto }));
    teclear("h");
    teclear("ho");
    await pasar(2999);
    teclear("hol");
    expect(mandadas("c1/escribiendo")).toEqual([true]);
    await pasar(1);
    teclear("hola");
    expect(mandadas("c1/escribiendo")).toEqual([true, true]);
    teclear("");
    expect(mandadas("c1/escribiendo")).toEqual([true, true, false]);
  });

  it("escribiendo: nunca desde una nota, ni por un borrador que ya estaba o que volvió de un envío fallido", async () => {
    const llave = "yo:e2";
    cambiarBorrador(llave, { modo: "respuesta", texto: "de antes" });
    renderHook(() => useSenalEscribiendo("c1", llave, true));
    act(() => cambiarBorrador(llave, { modo: "nota", nota: "interna" }));
    act(() => cambiarBorrador(llave, { modo: "nota", texto: "x" }));
    act(() => cambiarBorrador(llave, { modo: "respuesta", texto: "" }));
    act(() => cambiarEntrada(llave, { envio: {} as never }));
    act(() => {
      cambiarBorrador(llave, { texto: "volvió" });
      cambiarEntrada(llave, { envio: null });
    });
    expect(mandadas("c1/escribiendo")).toEqual([]);
  });

  it("escribiendo: con otro envío que falló y sigue pendiente, lo que escribo ahora se avisa", () => {
    const llave = "yo:e4";
    cambiarEntrada(llave, { envio: { fase: "fallo" } as never });
    renderHook(() => useSenalEscribiendo("c1", llave, true));
    act(() => cambiarBorrador(llave, { texto: "h" }));
    expect(mandadas("c1/escribiendo")).toEqual([true]);
  });

  it("escribiendo: salir de la conversación la apaga", () => {
    const llave = "yo:e3";
    const { unmount } = renderHook(() => useSenalEscribiendo("c1", llave, true));
    act(() => cambiarBorrador(llave, { texto: "h" }));
    unmount();
    expect(mandadas("c1/escribiendo")).toEqual([true, false]);
  });
});
