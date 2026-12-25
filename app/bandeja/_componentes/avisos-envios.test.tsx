// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cancelarEnvio, enviar, escucharEnvios } from "@/lib/bandeja/envio";
import { ErrorBandeja } from "@/lib/bandeja/errores";
import { cambiarBorrador } from "@/lib/bandeja/redactor";
import { AvisosEnvios } from "./avisos-envios";

const mocks = vi.hoisted(() => ({ pedir: vi.fn() }));
vi.mock("@/lib/bandeja/cliente", () => ({ pedir: mocks.pedir }));

let n = 0;
let yo = "";
const onIr = vi.fn();
beforeEach(() => {
  yo = `yo${n++}`;
  onIr.mockReset();
});
const mandar = (respuesta: unknown) => {
  mocks.pedir.mockReset().mockImplementation(async () => {
    if (respuesta instanceof Error) throw respuesta;
    return respuesta;
  });
  return act(async () => void enviar({ llave: `${yo}:a`, conversacionId: "a", nombre: "Cliente uno", yo, contenido: { clase: "texto", texto: "Hola" }, clave: null, vistoHasta: null, ultimoEntrante: null, onEnviado: vi.fn() }));
};

describe("envíos sin resolver de otras conversaciones", () => {
  it("uno que falla avisa con el nombre, lleva a la conversación y no se va solo", async () => {
    const { rerender } = render(<AvisosEnvios yo={yo} abierta="b" onIr={onIr} />);
    await mandar(new ErrorBandeja(409, "BOT_RESPONDIENDO", ""));
    expect(screen.getByRole("alert")).toHaveTextContent("Tu mensaje a Cliente uno no salió");
    fireEvent.click(screen.getByRole("button", { name: "Ir a la conversación con Cliente uno" }));
    expect(onIr).toHaveBeenCalledWith("a");
    rerender(<AvisosEnvios yo={yo} abierta="a" onIr={onIr} />);
    expect(screen.queryByRole("alert")).toBeNull();
    rerender(<AvisosEnvios yo={yo} abierta="b" onIr={onIr} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Cliente uno");
    // Se resuelve al cambiar o borrar ese texto.
    act(() => cambiarBorrador(`${yo}:a`, { texto: "" }));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("uno que espera «Enviar igual» también", async () => {
    render(<AvisosEnvios yo={yo} abierta={null} onIr={onIr} />);
    await mandar(new ErrorBandeja(409, "OTRO_RESPONDIO", "", { autor_nombre: "Persona dos", hace_s: 3 }));
    expect(screen.getByRole("alert")).toHaveTextContent("Persona dos le respondió a Cliente uno: falta que confirmes tu mensaje");
    act(() => cancelarEnvio(`${yo}:a`));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("sin respuesta dice que no se sabe", async () => {
    render(<AvisosEnvios yo={yo} abierta={null} onIr={onIr} />);
    await mandar(new ErrorBandeja(0, null, ""));
    expect(screen.getByRole("alert")).toHaveTextContent("No sabemos si salió tu mensaje a Cliente uno");
  });

  it("registrado pero FALLIDO avisa si nadie lo está mirando", async () => {
    render(<AvisosEnvios yo={yo} abierta={null} onIr={onIr} />);
    const fallido = { id: "m1", estado: "FALLIDO", fecha: "2026-12-01T10:00:00.000Z", autor_usuario_id: yo };
    const dejar = escucharEnvios(`${yo}:a`, () => undefined);
    await mandar(fallido);
    expect(screen.queryByRole("alert")).toBeNull();
    dejar();
    await mandar(fallido);
    expect(screen.getByRole("alert")).toHaveTextContent("Tu mensaje a Cliente uno no salió");
  });

  it("los de otra persona que usó esta pestaña no se muestran", async () => {
    render(<AvisosEnvios yo="otra" abierta={null} onIr={onIr} />);
    await mandar(new ErrorBandeja(409, "BOT_RESPONDIENDO", ""));
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
