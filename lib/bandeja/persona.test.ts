// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from "vitest";
import { activarAvisos, cambiarPreferencia, leerPreferencias } from "./avisos";
import { pedir } from "./cliente";
import { usarPersona } from "./persona";
import { accionesPropias, anotarPropias } from "./propias";
import { cambiarBorrador, hayAlgoSinEnviar, leerEntrada } from "./redactor";

beforeEach(() => {
  localStorage.clear();
  usarPersona("ana");
});

it("lo escrito sigue mientras sea la misma persona, y con otra no queda nada", () => {
  cambiarBorrador("ana:c1", { texto: "De Ana" });
  anotarPropias("conversaciones/c1/tomar");
  usarPersona("ana");
  expect(leerEntrada("ana:c1").borrador.texto).toBe("De Ana");
  usarPersona("beto");
  expect(leerEntrada("ana:c1").borrador.texto).toBe("");
  expect([hayAlgoSinEnviar(), accionesPropias().size]).toEqual([false, 0]);
  // Un envío de la anterior que termina tarde tampoco lo trae de vuelta.
  cambiarBorrador("ana:c1", { texto: "De Ana" });
  expect(hayAlgoSinEnviar()).toBe(false);
});

it("los avisos que activó una persona no quedan activados para otra", () => {
  cambiarPreferencia({ activos: true });
  expect(leerPreferencias().activos).toBe(true);
  usarPersona("beto");
  expect(leerPreferencias().activos).toBe(false);
  usarPersona("ana");
  expect(leerPreferencias().activos).toBe(true);
});

it("cada pedido dice de quién es la pantalla", async () => {
  const f = vi.fn(async (...args: [string, RequestInit]) => Response.json({ args: args.length }));
  vi.stubGlobal("fetch", f);
  await pedir("contadores");
  expect(new Headers(f.mock.calls[0][1].headers).get("x-bandeja-persona")).toBe("ana");
  vi.unstubAllGlobals();
});

it("volver a activar los avisos no prende lo que la persona había apagado", async () => {
  cambiarPreferencia({ activos: true, sonido: false, mensajes: false });
  cambiarPreferencia({ activos: false });
  await activarAvisos();
  expect(leerPreferencias()).toEqual({ activos: true, sonido: false, asignaciones: true, mensajes: false });
});
