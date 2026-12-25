// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from "vitest";
import { irA } from "./navegar";
import { activarAvisos, cambiarPreferencia, leerPreferencias } from "./avisos";
import { pedir } from "./cliente";
import { anotarDuda, dudasGuardadas } from "./dudas";
import { personaActual, usarPersona } from "./persona";
import { accionesPropias, anotarPropias } from "./propias";
import { cambiarBorrador, hayAlgoSinEnviar, leerEntrada } from "./redactor";

vi.mock("./navegar", () => ({ irA: vi.fn() }));

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  usarPersona("e1:ana");
});

it("lo escrito sigue mientras sea la misma persona, y con otra no queda nada", () => {
  cambiarBorrador("ana:c1", { texto: "De Ana" });
  anotarPropias("conversaciones/c1/tomar");
  usarPersona("e1:ana");
  expect(leerEntrada("ana:c1").borrador.texto).toBe("De Ana");
  usarPersona("e1:beto");
  expect(leerEntrada("ana:c1").borrador.texto).toBe("");
  expect([hayAlgoSinEnviar(), accionesPropias().size]).toEqual([false, 0]);
  // Un envío de la anterior que termina tarde tampoco lo trae de vuelta.
  cambiarBorrador("ana:c1", { texto: "De Ana" });
  expect(hayAlgoSinEnviar()).toBe(false);
});

it("la misma persona con otra empresa empieza vacía, pero conserva cómo quiere los avisos", () => {
  cambiarPreferencia({ activos: true });
  cambiarBorrador("ana:c1", { texto: "Para la primera" });
  anotarPropias("conversaciones/c1/tomar");
  usarPersona("e2:ana");
  expect(leerEntrada("ana:c1").borrador.texto).toBe("");
  expect([hayAlgoSinEnviar(), accionesPropias().size]).toEqual([false, 0]);
  expect(leerPreferencias().activos).toBe(true);
});

it("un envío en duda es de la persona en esa empresa", () => {
  anotarDuda({ conversacionId: "c1", clave: "k", clase: "mensaje" });
  const guardado = sessionStorage.getItem("bandeja:en-duda")!;
  expect(dudasGuardadas()).toHaveLength(1);
  usarPersona("e2:ana");
  // Como si la página se hubiera recargado ya con la otra empresa.
  sessionStorage.setItem("bandeja:en-duda", guardado);
  expect(dudasGuardadas()).toHaveLength(0);
  expect(sessionStorage.getItem("bandeja:en-duda")).toBeNull();
});

it("los avisos que activó una persona no quedan activados para otra", () => {
  cambiarPreferencia({ activos: true });
  expect(leerPreferencias().activos).toBe(true);
  usarPersona("e1:beto");
  expect(leerPreferencias().activos).toBe(false);
  usarPersona("e1:ana");
  expect(leerPreferencias().activos).toBe(true);
});

it("cada pedido dice de quién es la pantalla", async () => {
  const f = vi.fn(async (...args: [string, RequestInit]) => Response.json({ args: args.length }));
  vi.stubGlobal("fetch", f);
  await pedir("contadores");
  expect(new Headers(f.mock.calls[0][1].headers).get("x-bandeja-persona")).toBe("e1:ana");
  vi.unstubAllGlobals();
});

it("volver a activar los avisos no prende lo que la persona había apagado", async () => {
  cambiarPreferencia({ activos: true, sonido: false, mensajes: false });
  cambiarPreferencia({ activos: false });
  await activarAvisos();
  expect(leerPreferencias()).toEqual({ activos: true, sonido: false, asignaciones: true, mensajes: false, siguiente: true });
});

it("el rechazo a un pedido de la identidad anterior no vacía la pantalla de la nueva; el de la nueva, sí", async () => {
  const responder: ((r: Response) => void)[] = [];
  vi.stubGlobal("fetch", () => new Promise((f) => responder.push(f)));
  const rechazo = () => new Response(null, { status: 401, headers: { "X-Bandeja-Otra-Persona": "1" } });
  const viejo = pedir("contadores").catch(() => undefined);
  usarPersona("e2:ana");
  cambiarBorrador("ana:c1", { texto: "Para la segunda" });
  responder[0](rechazo());
  await viejo;
  expect([personaActual(), leerEntrada("ana:c1").borrador.texto]).toEqual(["e2:ana", "Para la segunda"]);
  expect(irA).not.toHaveBeenCalled();
  const nuevo = pedir("contadores").catch(() => undefined);
  responder[1](rechazo());
  await nuevo;
  expect(leerEntrada("ana:c1").borrador.texto).toBe("");
  expect(irA).toHaveBeenCalledExactlyOnceWith("/bandeja");
  vi.unstubAllGlobals();
});
