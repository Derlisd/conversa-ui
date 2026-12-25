// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const acciones = vi.hoisted(() => ({ crearRespuestaAction: vi.fn(), editarRespuestaAction: vi.fn() }));
vi.mock("./acciones", () => acciones);

import { FormularioRespuesta } from "./formulario";

const E1 = "1d9c7a10-5b2e-4a77-9a54-6f0b2f2c9a11";
const montar = (respuesta?: Parameters<typeof FormularioRespuesta>[0]["respuesta"]) =>
  render(<FormularioRespuesta respuesta={respuesta} equipos={[{ id: E1, nombre: "Equipo uno", utilizable: true }]} empresa="Empresa de prueba" alTerminar={vi.fn()} alCancelar={vi.fn()} />);
const texto = () => screen.getByLabelText(/^Texto/) as HTMLTextAreaElement;
const escribir = async (atajo: string) => {
  await userEvent.type(screen.getByLabelText(/^Atajo/), atajo);
  await userEvent.type(screen.getByLabelText(/^Título/), "Saludo");
  fireEvent.change(texto(), { target: { value: "Hola" } });
};

beforeEach(() => {
  vi.clearAllMocks();
  acciones.crearRespuestaAction.mockResolvedValue({ hecho: "ok" });
});
afterEach(cleanup);

describe("formulario de respuesta rápida", () => {
  it("insertar variable en el cursor", async () => {
    montar();
    fireEvent.change(texto(), { target: { value: "Hola , soy yo" } });
    texto().setSelectionRange(5, 5);
    await userEvent.click(screen.getByRole("button", { name: "Insertar el nombre del cliente" }));
    expect(texto().value).toBe("Hola {{cliente}}, soy yo");
    expect(texto().selectionStart).toBe(16);
  });

  it("la vista previa completa las variables", () => {
    montar();
    fireEvent.change(texto(), { target: { value: "Hola {{cliente}}, soy {{persona}} de {{empresa}} {{otra}}" } });
    expect(screen.getByText("Hola Cliente, soy Ana de Empresa de prueba {{otra}}")).toBeTruthy();
  });

  it("un atajo inválido no llama a la API", async () => {
    montar();
    await escribir("con espacio");
    await userEvent.click(screen.getByRole("button", { name: "Crear respuesta" }));
    expect(screen.getByRole("alert").textContent).toContain("atajo");
    expect(acciones.crearRespuestaAction).not.toHaveBeenCalled();
  });

  it("crear para toda la empresa manda equipo_id nulo", async () => {
    montar();
    await escribir("/hola");
    await userEvent.click(screen.getByRole("button", { name: "Crear respuesta" }));
    await waitFor(() => expect(acciones.crearRespuestaAction).toHaveBeenCalledWith("", { atajo: "hola", titulo: "Saludo", texto: "Hola", equipo_id: null }));
  });

  it("ATAJO_REPETIDO se muestra", async () => {
    acciones.editarRespuestaAction.mockResolvedValue({ error: "Ya hay una respuesta rápida con ese atajo." });
    montar({ id: "r1", atajo: "hola", titulo: "Saludo", texto: "Hola", equipo_id: E1 });
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));
    expect(await screen.findByText("Ya hay una respuesta rápida con ese atajo.")).toBeTruthy();
    expect(acciones.editarRespuestaAction).toHaveBeenCalledWith("", "r1", { atajo: "hola", titulo: "Saludo", texto: "Hola", equipo_id: E1 });
  });
});
