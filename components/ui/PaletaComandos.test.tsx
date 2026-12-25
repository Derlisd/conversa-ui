// @vitest-environment jsdom
import { useState } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PaletaComandos, type Comando } from "./PaletaComandos";

const comando = (id: string, titulo: string, grupo = "Acciones", ejecutar: () => void = () => {}, atajo?: string): Comando => ({
  id,
  titulo,
  grupo,
  atajo,
  ejecutar,
});

const sinBusqueda = () => Promise.resolve<Comando[]>([]);

function Prueba({ comandos, onBuscar = sinBusqueda }: { comandos: Comando[]; onBuscar?: (q: string) => Promise<Comando[]> }) {
  const [abierta, setAbierta] = useState(false);
  return (
    <>
      <button onClick={() => setAbierta(true)}>Abrir</button>
      <input aria-label="Redactor" />
      <PaletaComandos abierta={abierta} onCambio={setAbierta} comandos={comandos} onBuscar={onBuscar} />
    </>
  );
}

const abrir = () => {
  const boton = screen.getByRole("button", { name: "Abrir" });
  boton.focus();
  fireEvent.click(boton);
  return screen.getByRole("combobox");
};
const escribir = (texto: string) => fireEvent.change(screen.getByRole("combobox"), { target: { value: texto } });
const pasar = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const opciones = () => screen.queryAllByRole("option").map((o) => o.textContent);

const FIJOS = [comando("a", "Asignación rápida"), comando("r", "Resolver"), comando("v", "Ver métricas", "Ir a")];

afterEach(() => {
  vi.useRealTimers();
});

describe("PaletaComandos", () => {
  it("filtra los comandos fijos sin distinguir tildes ni mayúsculas", () => {
    render(<Prueba comandos={FIJOS} />);
    abrir();
    expect(opciones()).toHaveLength(3);
    escribir("ASIGNACION");
    expect(opciones()).toEqual(["Asignación rápida"]);
    escribir("metricas ir");
    expect(opciones()).toEqual(["Ver métricas"]);
  });

  it("agrupa los resultados y muestra el atajo", () => {
    render(<Prueba comandos={[comando("a", "Uno", "Acciones", undefined, "E"), comando("v", "Dos", "Ir a"), comando("b", "Tres")]} />);
    abrir();
    expect(screen.getByRole("group", { name: "Acciones" })).toHaveTextContent("Tres");
    expect(screen.getByRole("group", { name: "Ir a" })).toHaveTextContent("Dos");
    expect(opciones()).toEqual(["UnoE", "Tres", "Dos"]);
    expect(screen.getByText("E").tagName).toBe("KBD");
  });

  it("es un combobox con listbox y aria-activedescendant", async () => {
    render(<Prueba comandos={FIJOS} />);
    const caja = abrir();
    const lista = screen.getByRole("listbox");
    expect(caja).toHaveAttribute("aria-controls", lista.id);
    expect(caja).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("dialog", { name: "Paleta de comandos" })).toContainElement(caja);
    await waitFor(() => expect(caja).toHaveFocus());
    const [primera, segunda] = screen.getAllByRole("option");
    expect(caja).toHaveAttribute("aria-activedescendant", primera.id);
    expect(primera).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(caja, { key: "ArrowDown" });
    expect(caja).toHaveAttribute("aria-activedescendant", segunda.id);
    expect(segunda).toHaveAttribute("aria-selected", "true");
    expect(primera).toHaveAttribute("aria-selected", "false");
  });

  it("flechas y Enter ejecutan y cierran; el foco vuelve a donde estaba", async () => {
    const user = userEvent.setup();
    const uno = vi.fn();
    const dos = vi.fn();
    render(<Prueba comandos={[comando("1", "Uno", "Acciones", uno), comando("2", "Dos", "Acciones", dos)]} />);
    const boton = screen.getByRole("button", { name: "Abrir" });
    await user.click(boton);
    await user.keyboard("{ArrowUp}{Enter}"); // desde la primera, hacia arriba da la vuelta a la última
    await waitFor(() => expect(dos).toHaveBeenCalledOnce());
    expect(uno).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(boton).toHaveFocus();
  });

  it("un comando que mueve el foco se lo queda", async () => {
    const user = userEvent.setup();
    render(<Prueba comandos={[comando("1", "Escribir", "Acciones", () => screen.getByLabelText("Redactor").focus())]} />);
    await user.click(screen.getByRole("button", { name: "Abrir" }));
    await user.click(screen.getByRole("option", { name: "Escribir" }));
    await waitFor(() => expect(screen.getByLabelText("Redactor")).toHaveFocus());
    await act(() => new Promise((r) => setTimeout(r, 10)));
    expect(screen.getByLabelText("Redactor")).toHaveFocus();
  });

  it("Escape cierra sin ejecutar, devuelve el foco y al reabrir arranca de cero", async () => {
    const user = userEvent.setup();
    const ejecutar = vi.fn();
    render(<Prueba comandos={[comando("1", "Uno", "Acciones", ejecutar), comando("2", "Dos")]} />);
    const boton = screen.getByRole("button", { name: "Abrir" });
    await user.click(boton);
    await user.keyboard("dos{Escape}");
    await waitFor(() => expect(boton).toHaveFocus());
    expect(ejecutar).not.toHaveBeenCalled();
    await user.click(boton);
    expect(screen.getByRole("combobox")).toHaveValue("");
    expect(opciones()).toHaveLength(2);
  });

  it("con 2 o más letras llama a onBuscar tras 200 ms", async () => {
    vi.useFakeTimers();
    const onBuscar = vi.fn(async () => [comando("x", "Cliente", "Conversaciones")]);
    render(<Prueba comandos={[]} onBuscar={onBuscar} />);
    abrir();
    escribir(" c ");
    await pasar(500);
    expect(onBuscar).not.toHaveBeenCalled();
    escribir("cl");
    await pasar(199);
    expect(onBuscar).not.toHaveBeenCalled();
    await pasar(1);
    expect(onBuscar).toHaveBeenCalledExactlyOnceWith("cl");
    expect(opciones()).toEqual(["Cliente"]);
  });

  it("descarta la respuesta vieja", async () => {
    vi.useFakeTimers();
    const pendientes = new Map<string, (c: Comando[]) => void>();
    const onBuscar = (q: string) => new Promise<Comando[]>((ok) => pendientes.set(q, ok));
    render(<Prueba comandos={[]} onBuscar={onBuscar} />);
    abrir();
    escribir("uno");
    await pasar(200);
    escribir("dos");
    await pasar(200);
    await act(async () => pendientes.get("dos")!([comando("2", "Resultado dos")]));
    await act(async () => pendientes.get("uno")!([comando("1", "Resultado uno")]));
    expect(opciones()).toEqual(["Resultado dos"]);
    escribir("tres");
    expect(opciones()).toEqual([]); // lo de otra búsqueda no se puede elegir mientras llega la nueva
  });

  it("estados buscando y sin resultados", async () => {
    vi.useFakeTimers();
    render(<Prueba comandos={FIJOS} />);
    abrir();
    escribir("zz");
    expect(screen.getByRole("status")).toHaveTextContent("Buscando");
    expect(screen.queryByText("Sin resultados")).toBeNull();
    await pasar(200);
    expect(screen.getByRole("status")).toHaveTextContent("Sin resultados");
    expect(screen.getByText("Probá con otras palabras.")).toBeInTheDocument();
    expect(screen.getByRole("combobox")).not.toHaveAttribute("aria-activedescendant");
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "Enter" });
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("error con Reintentar, sin perder los comandos fijos ni lo escrito", async () => {
    vi.useFakeTimers();
    const onBuscar = vi
      .fn<(q: string) => Promise<Comando[]>>()
      .mockRejectedValueOnce(new Error("detalle interno"))
      .mockResolvedValue([comando("x", "Encontrado", "Conversaciones")]);
    render(<Prueba comandos={FIJOS} onBuscar={onBuscar} />);
    abrir();
    escribir("resol");
    await pasar(200);
    expect(screen.getByRole("alert")).toHaveTextContent("No se pudo buscar");
    expect(screen.queryByText("detalle interno")).toBeNull();
    expect(opciones()).toEqual(["Resolver"]);
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(screen.getByRole("combobox")).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent("Buscando");
    await pasar(200);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("combobox")).toHaveValue("resol");
    expect(opciones()).toEqual(["Resolver", "Encontrado"]);
  });
});
