// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const acciones = vi.hoisted(() => ({ guardarAjustesAction: vi.fn(), cambiarModoAction: vi.fn() }));
vi.mock("./acciones", () => acciones);

import type { ConfigBandeja } from "@/lib/bandeja/ajustes";
import { General } from "./general";

const config: ConfigBandeja = {
  modo: "CHATWOOT",
  visibilidad_agente: "EQUIPO",
  agente_puede_tomar: true,
  agente_puede_reasignar: false,
  agente_puede_devolver: true,
  resultado_obligatorio: false,
  ia_activa: true,
  tarjetas: [],
};

const SIN_TOPE = /no tiene un límite mensual de IA/;

beforeEach(() => {
  vi.clearAllMocks();
  acciones.guardarAjustesAction.mockResolvedValue({ hecho: "Guardamos los cambios." });
  acciones.cambiarModoAction.mockResolvedValue({ hecho: "Listo." });
});
afterEach(cleanup);

describe("ajustes generales", () => {
  it("cambiar de modo no llama a la API hasta confirmar", async () => {
    render(<General config={config} estadoIa={null} />);
    await userEvent.click(screen.getByRole("button", { name: "Atender desde Novasis Conecta" }));
    expect(acciones.cambiarModoAction).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Volver" }));
    expect(acciones.cambiarModoAction).not.toHaveBeenCalled();
  });

  it("el diálogo muestra las consecuencias y exige escribir CONECTA", async () => {
    render(<General config={config} estadoIa={null} />);
    await userEvent.click(screen.getByRole("button", { name: "Atender desde Novasis Conecta" }));
    expect(screen.getByRole("dialog").textContent).toContain("Chatwoot deja de actualizarse y lo que alguien responda desde ahí no le llega al cliente.");
    const boton = screen.getByRole("button", { name: "Pasar a Conecta" }) as HTMLButtonElement;
    expect(boton.disabled).toBe(true);
    await userEvent.type(screen.getByRole("textbox"), "CONECTA");
    await userEvent.click(boton);
    await waitFor(() => expect(acciones.cambiarModoAction).toHaveBeenCalledWith("", "CONECTA"));
  });

  it("volver a Chatwoot confirma sin escribir y muestra por qué la API se negó", async () => {
    acciones.cambiarModoAction.mockResolvedValue({ error: "No se puede cambiar ahora." });
    render(<General config={{ ...config, modo: "CONECTA" }} estadoIa={null} />);
    await userEvent.click(screen.getByRole("button", { name: "Volver a atender en Chatwoot" }));
    expect(screen.getByRole("dialog").textContent).toContain("Las notas escritas en Conecta no se suben");
    await userEvent.click(screen.getByRole("button", { name: "Volver a Chatwoot" }));
    expect(await screen.findByText("No se puede cambiar ahora.")).toBeTruthy();
  });

  it("con «solo en línea» en el ruteo avisa antes de pasar a Conecta", async () => {
    render(<General config={config} estadoIa={null} exigirEnLinea />);
    await userEvent.click(screen.getByRole("button", { name: "Atender desde Novasis Conecta" }));
    expect(screen.getByRole("dialog").textContent).toContain("si nadie tiene la bandeja abierta, ninguna conversación se asigna");
  });

  it("guardar permisos no manda modo", async () => {
    render(<General config={config} estadoIa={{ estado: "DISPONIBLE", sinTope: false }} />);
    await userEvent.click(screen.getByRole("switch", { name: "Reasignar conversaciones" }));
    await userEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() => expect(acciones.guardarAjustesAction).toHaveBeenCalled());
    expect(acciones.guardarAjustesAction.mock.calls[0][1]).toEqual({ agente_puede_reasignar: true });
  });

  it("SIN_TECHO avisa y deja el interruptor usable", async () => {
    render(<General config={config} estadoIa={{ estado: "SIN_TECHO", sinTope: false }} />);
    expect(screen.getByText(/tope de IA de este mes/)).toBeTruthy();
    const interruptor = screen.getByRole("switch", { name: "Preparar resumen y borrador de respuesta" }) as HTMLButtonElement;
    expect(interruptor.disabled).toBe(false);
    await userEvent.click(interruptor);
    await waitFor(() => expect(acciones.guardarAjustesAction).toHaveBeenCalledWith("", { ia_activa: false }));
  });

  it("sin tope mensual avisa junto al interruptor y al pasar a Conecta, sin bloquear", async () => {
    render(<General config={config} estadoIa={{ estado: "DISPONIBLE", sinTope: true }} />);
    expect(screen.getByText(SIN_TOPE)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Atender desde Novasis Conecta" }));
    expect(screen.getByRole("dialog").textContent).toMatch(SIN_TOPE);
    await userEvent.type(screen.getByRole("textbox"), "CONECTA");
    expect((screen.getByRole("button", { name: "Pasar a Conecta" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("con tope no avisa, y al volver a Chatwoot tampoco", async () => {
    const { unmount } = render(<General config={config} estadoIa={{ estado: "DISPONIBLE", sinTope: false }} />);
    expect(screen.queryByText(SIN_TOPE)).toBeNull();
    unmount();
    render(<General config={{ ...config, modo: "CONECTA" }} estadoIa={{ estado: "DISPONIBLE", sinTope: true }} />);
    await userEvent.click(screen.getByRole("button", { name: "Volver a atender en Chatwoot" }));
    expect(screen.getByRole("dialog").textContent).not.toMatch(SIN_TOPE);
  });

  it("sin el estado de la IA la pantalla funciona sin aviso", () => {
    render(<General config={config} estadoIa={null} />);
    expect(screen.queryByText(/tope de IA de este mes/)).toBeNull();
    expect(screen.getByRole("switch", { name: "Preparar resumen y borrador de respuesta" })).toBeTruthy();
  });
});

describe("si solo Novasis puede pasarla a Conecta", () => {
  it("en Chatwoot lo dice, sin el botón", () => {
    render(<General config={{ ...config, puede_habilitar_conecta: false }} estadoIa={null} />);
    expect(screen.getByText(/la habilita Novasis/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Atender desde Novasis Conecta" })).toBeNull();
  });

  it("en Conecta siempre se puede volver, y se avisa que después la habilita Novasis", async () => {
    render(<General config={{ ...config, modo: "CONECTA", puede_habilitar_conecta: false }} estadoIa={null} />);
    await userEvent.click(screen.getByRole("button", { name: "Volver a atender en Chatwoot" }));
    expect(screen.getByRole("dialog").textContent).toMatch(/la habilita Novasis/);
    await userEvent.click(screen.getByRole("button", { name: "Volver a Chatwoot" }));
    await waitFor(() => expect(acciones.cambiarModoAction).toHaveBeenCalledWith("", "CHATWOOT"));
  });

  it("si puede, el botón está", () => {
    render(<General config={{ ...config, puede_habilitar_conecta: true }} estadoIa={null} />);
    expect(screen.getByRole("button", { name: "Atender desde Novasis Conecta" })).toBeTruthy();
    expect(screen.queryByText(/la habilita Novasis/)).toBeNull();
  });
});

describe("dos personas editando", () => {
  const boton = () => screen.getByRole("button", { name: "Guardar cambios" }) as HTMLButtonElement;
  const prendido = (nombre: string) => screen.getByRole("switch", { name: nombre }).getAttribute("aria-checked");

  it("sin cambios no hay nada que guardar", () => {
    render(<General config={config} estadoIa={null} />);
    expect(boton().disabled).toBe(true);
  });

  it("al releer toma lo que cambió otra persona sin pisar lo que estoy cambiando", async () => {
    const { rerender } = render(<General config={config} estadoIa={null} />);
    await userEvent.click(screen.getByRole("switch", { name: "Reasignar conversaciones" }));
    rerender(<General config={{ ...config, visibilidad_agente: "PROPIAS", agente_puede_tomar: false, ia_activa: false }} estadoIa={null} />);
    expect((screen.getByLabelText("Conversaciones que ve cada agente") as HTMLSelectElement).value).toBe("PROPIAS");
    expect(prendido("Tomar conversaciones sin asignar")).toBe("false");
    expect(prendido("Reasignar conversaciones")).toBe("true");
    expect(prendido("Preparar resumen y borrador de respuesta")).toBe("false");
    await userEvent.click(boton());
    await waitFor(() => expect(acciones.guardarAjustesAction).toHaveBeenCalledWith("", { agente_puede_reasignar: true }));
  });
});

it("la IA apagada para toda la plataforma no es lo mismo que sin configurar", () => {
  const { rerender } = render(<General config={config} estadoIa={{ estado: "APAGADA_EN_SERVIDOR", sinTope: false }} />);
  expect(screen.getByText(/apagada para toda la plataforma.*Novasis/)).toBeTruthy();
  expect(screen.queryByText(/no está configurado/)).toBeNull();
  rerender(<General config={config} estadoIa={{ estado: "NO_CONFIGURADA", sinTope: false }} />);
  expect(screen.getByText(/no está configurado/)).toBeTruthy();
});
