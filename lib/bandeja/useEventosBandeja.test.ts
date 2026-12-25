// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ conectar: vi.fn(), desconectar: vi.fn() }));
vi.mock("./eventos", () => ({ conectarEventos: mocks.conectar }));

import type { OpcionesEventos } from "./eventos";
import { useEventosBandeja } from "./useEventosBandeja";

beforeEach(() => {
  mocks.conectar.mockReset().mockReturnValue(mocks.desconectar);
  mocks.desconectar.mockReset();
});

describe("useEventosBandeja", () => {
  it("conecta una vez aunque cambien los callbacks y desconecta al desmontar", () => {
    const viejo = { onEvento: vi.fn(), onRecargar: vi.fn() };
    const nuevo = { onEvento: vi.fn(), onRecargar: vi.fn() };
    const { rerender, unmount, result } = renderHook((o) => useEventosBandeja(o), { initialProps: viejo });
    rerender(nuevo);
    expect(mocks.conectar).toHaveBeenCalledTimes(1);

    const o = mocks.conectar.mock.calls[0][0] as OpcionesEventos;
    const evento = { tipo: "mensaje.nuevo", conversacionId: "c1" };
    act(() => {
      o.onEvento(evento);
      o.onRecargar();
      o.onEstado!("conectado");
    });
    expect(nuevo.onEvento).toHaveBeenCalledWith(evento);
    expect(nuevo.onRecargar).toHaveBeenCalledTimes(1);
    expect(viejo.onEvento).not.toHaveBeenCalled();
    expect(result.current.estado).toBe("conectado");

    unmount();
    expect(mocks.desconectar).toHaveBeenCalledTimes(1);
  });

  it("«reconectar» abre una conexión nueva y cierra la anterior", () => {
    const { result } = renderHook(() => useEventosBandeja({ onEvento: vi.fn(), onRecargar: vi.fn() }));
    act(() => result.current.reconectar());
    expect(mocks.desconectar).toHaveBeenCalledTimes(1);
    expect(mocks.conectar).toHaveBeenCalledTimes(2);
  });
});
