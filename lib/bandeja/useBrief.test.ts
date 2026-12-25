// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ErrorBandeja } from "./errores";
import type { BriefPublico, DetalleConversacion } from "./tipos";
import { useBrief } from "./useBrief";

const mocks = vi.hoisted(() => ({ pedir: vi.fn() }));
vi.mock("./cliente", () => ({ pedir: mocks.pedir }));

const brief = (x: Partial<BriefPublico> = {}): BriefPublico => ({ estado: "LISTO", motivo: "Pidió una persona", nota: "", resumen: "R", proxima_accion: "P", generado_en: "g1", desactualizado: false, ...x });
const PENDIENTE = brief({ estado: "PENDIENTE", resumen: null, proxima_accion: null, generado_en: null });
const detalle = (b: BriefPublico | null, x: object = {}) => ({ id: "a", estado: "HUMANO", derivada_en: "d1", brief: b, ...x }) as DetalleConversacion;
const refrescar = vi.fn();
const montar = (d: DetalleConversacion | null, activo = true) => renderHook((p) => useBrief({ ...p, refrescar }), { initialProps: { detalle: d, activo } });

beforeEach(() => {
  vi.useFakeTimers();
  refrescar.mockReset();
  mocks.pedir.mockReset().mockResolvedValue({ brief: PENDIENTE });
});
afterEach(() => vi.useRealTimers());
const pasar = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));

it("se pide una sola vez al abrir, y vale lo que contesta hasta que llegue un detalle más nuevo", async () => {
  const h = montar(null);
  expect(mocks.pedir).not.toHaveBeenCalled();
  h.rerender({ detalle: detalle(null), activo: true });
  await pasar();
  expect([h.result.current.brief?.estado, h.result.current.preparando]).toEqual(["PENDIENTE", true]);
  h.rerender({ detalle: detalle(brief()), activo: true });
  await pasar();
  expect([h.result.current.brief?.estado, h.result.current.preparando]).toEqual(["LISTO", false]);
  expect(mocks.pedir.mock.calls.map(([r]) => r)).toEqual(["conversaciones/a/brief"]);
});

it("sin permiso para escribir, con el bot o cerrada no se pide", async () => {
  montar(detalle(null), false);
  montar(detalle(null, { estado: "BOT" }));
  montar(detalle(null, { estado: "CERRADA" }));
  await pasar();
  expect(mocks.pedir).not.toHaveBeenCalled();
});

it("si la respuesta llega después de otro detalle, no lo pisa: se relee", async () => {
  let listo!: (v: unknown) => void;
  mocks.pedir.mockReturnValue(new Promise((ok) => (listo = ok)));
  const h = montar(detalle(null));
  h.rerender({ detalle: detalle(brief()), activo: true });
  await act(async () => listo({ brief: PENDIENTE }));
  expect(h.result.current.brief?.estado).toBe("LISTO");
  expect(refrescar).toHaveBeenCalledTimes(1);
});

it("si falla, no dice nada y queda lo del detalle", async () => {
  mocks.pedir.mockRejectedValue(new ErrorBandeja(502, null, ""));
  const h = montar(detalle(brief({ desactualizado: true })));
  await pasar();
  expect([h.result.current.brief?.estado, h.result.current.preparando]).toEqual(["LISTO", false]);
});

it("desactualizado: «actualizando» mientras se pide, y si no llega se relee una vez y se deja de decir", async () => {
  const viejo = brief({ desactualizado: true });
  mocks.pedir.mockResolvedValue({ brief: viejo });
  const h = montar(detalle(viejo));
  await pasar();
  expect(h.result.current.preparando).toBe(true);
  await pasar(60_000);
  expect(refrescar).toHaveBeenCalledTimes(1);
  expect(h.result.current.preparando).toBe(false);
  act(() => h.result.current.actualizar());
  await pasar();
  expect(h.result.current.preparando).toBe(true);
  expect(mocks.pedir).toHaveBeenCalledTimes(2);
  h.rerender({ detalle: detalle(brief({ generado_en: "g2" })), activo: true });
  expect(h.result.current.preparando).toBe(false);
});

it("un mensaje que llega con la conversación abierta lo deja viejo, sin decir que se actualiza", async () => {
  mocks.pedir.mockResolvedValue({ brief: brief() });
  const h = montar(detalle(brief()));
  await pasar();
  await pasar(60_000);
  h.rerender({ detalle: detalle(brief({ desactualizado: true })), activo: true });
  expect(h.result.current.preparando).toBe(false);
  expect(mocks.pedir).toHaveBeenCalledTimes(1);
});
