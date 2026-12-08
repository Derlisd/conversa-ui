// @vitest-environment jsdom
import { useState } from "react";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { UiNueva } from "./UiNueva";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "./dropdown-menu";
import { DataTable, type Columna } from "./DataTable";

interface Factura {
  id: string;
  numero: string;
  cliente: string;
  total: string;
  vendedor: string;
}
const COLUMNAS: Columna<Factura>[] = [
  { id: "numero", encabezado: "Número", celda: (f) => f.numero, prioridad: 1 },
  { id: "cliente", encabezado: "Cliente", celda: (f) => f.cliente, prioridad: 1 },
  { id: "vendedor", encabezado: "Vendedor", celda: (f) => f.vendedor, prioridad: 3 },
  { id: "total", encabezado: "Total", celda: (f) => f.total, prioridad: 2, alinear: "derecha" },
];
const DATOS: Factura[] = [
  { id: "1", numero: "001-001-0000001", cliente: "Comercial Sur", total: "Gs. 150.000", vendedor: "Ana" },
  { id: "2", numero: "001-001-0000002", cliente: "Ferretería Norte", total: "Gs. 90.000", vendedor: "Luis" },
];

const tabla = (props: Partial<React.ComponentProps<typeof DataTable<Factura>>> = {}) =>
  render(
    <UiNueva>
      <DataTable<Factura> etiqueta="Facturas" columnas={COLUMNAS} datos={DATOS} getFilaId={(f) => f.id} vacio="Sin facturas" {...props} />
    </UiNueva>,
  );

describe("DataTable", () => {
  it("muestra filas y celdas", () => {
    tabla();
    const t = screen.getByRole("table", { name: "Facturas" });
    expect(within(t).getAllByRole("row")).toHaveLength(3);
    expect(within(t).getByRole("cell", { name: "Ferretería Norte" })).toBeInTheDocument();
  });

  it("con carga larga muestra el esqueleto con las columnas visibles", () => {
    vi.useFakeTimers();
    tabla({ datos: undefined, cargando: true });
    expect(screen.queryByRole("status")).toBeNull();
    act(() => {
      vi.advanceTimersByTime(200);
    });
    const sk = screen.getByRole("status");
    expect(sk.querySelector("[data-fila]")?.children).toHaveLength(COLUMNAS.length);
    vi.useRealTimers();
  });

  it("con error muestra ErrorState y Reintentar llama a onReintentar", async () => {
    const reintentar = vi.fn();
    tabla({ datos: undefined, error: new Error("500"), onReintentar: reintentar });
    await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(reintentar).toHaveBeenCalled();
  });

  it("sin datos muestra el vacío recibido", () => {
    tabla({ datos: [] });
    expect(screen.getByText("Sin facturas")).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("las columnas se ocultan por el ancho del contenedor según su prioridad", () => {
    tabla();
    const t = screen.getByRole("table");
    expect(within(t).getByRole("columnheader", { name: "Vendedor" })).toHaveClass("@max-[900px]:hidden");
    expect(within(t).getByRole("columnheader", { name: "Total" })).toHaveClass("@max-[640px]:hidden");
    expect(within(t).getByRole("columnheader", { name: "Cliente" }).className).not.toMatch(/hidden/);
  });

  it("una columna fija queda pegada a la derecha y copia el fondo de la fila", () => {
    tabla({ columnas: [...COLUMNAS, { id: "acciones", encabezado: "Acciones", celda: () => "…", ocultable: false, fija: true }], onFilaClick: () => {} });
    const t = screen.getByRole("table");
    expect(within(t).getByRole("columnheader", { name: "Acciones" })).toHaveClass("sticky", "right-0");
    const celda = within(t).getAllByRole("cell", { name: "…" })[0];
    expect(celda).toHaveClass("sticky", "group-hover:bg-accent");
    expect(within(t).getByRole("columnheader", { name: "Cliente" })).not.toHaveClass("sticky");
  });

  it("claseFila agrega su clase solo a las filas que la piden", () => {
    tabla({ claseFila: (f) => (f.id === "2" ? "opacity-60" : undefined) });
    const t = screen.getByRole("table");
    expect(within(t).getByRole("row", { name: /Ferretería Norte/ })).toHaveClass("opacity-60");
    expect(within(t).getByRole("row", { name: /Comercial Sur/ })).not.toHaveClass("opacity-60");
  });

  it("el menú Columnas oculta una columna", async () => {
    tabla();
    await userEvent.click(screen.getByRole("button", { name: "Columnas" }));
    await userEvent.click(screen.getByRole("menuitemcheckbox", { name: "Cliente" }));
    await userEvent.keyboard("{Escape}");
    expect(within(screen.getByRole("table")).queryByRole("columnheader", { name: "Cliente" })).toBeNull();
  });

  it("menuColumnas={false} quita el botón Columnas (y la barra si no hay barra)", () => {
    const { container } = tabla({ menuColumnas: false });
    expect(screen.queryByRole("button", { name: "Columnas" })).toBeNull();
    expect(container.querySelector("section > div.border-b")).toBeNull();
    expect(screen.getByRole("table", { name: "Facturas" })).toBeInTheDocument();
  });

  it("onFilaClick responde al click y al Enter", async () => {
    const abrir = vi.fn();
    tabla({ onFilaClick: abrir });
    const fila = within(screen.getByRole("table")).getByRole("row", { name: /Comercial Sur/ });
    await userEvent.click(fila);
    fila.focus();
    await userEvent.keyboard("{Enter}");
    expect(abrir).toHaveBeenCalledTimes(2);
    expect(abrir).toHaveBeenCalledWith(DATOS[0]);
  });

  describe("las celdas conservan su estado cuando el padre se vuelve a dibujar", () => {
    // Columnas y getFilaId en línea, como en casi todos los listados: cada render del padre los crea de nuevo.
    function Pantalla({ inicial }: { inicial: Factura[] }) {
      const [datos, setDatos] = useState(inicial);
      const [monto, setMonto] = useState("");
      return (
        <UiNueva>
          <button onClick={() => setDatos((d) => d.map((f) => ({ ...f, total: `${f.total}!` })))}>Refrescar</button>
          <button onClick={() => setDatos([...inicial].reverse())}>Datos nuevos</button>
          <DataTable<Factura>
            etiqueta="Facturas"
            datos={datos}
            vacio="Sin facturas"
            getFilaId={(f) => f.id}
            columnas={[
              {
                id: "acciones",
                encabezado: "Acciones",
                celda: (f) => (
                  <DropdownMenu>
                    <DropdownMenuTrigger>{`Acciones ${f.numero}`}</DropdownMenuTrigger>
                    <DropdownMenuContent>
                      <DropdownMenuItem>Anular</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                ),
              },
              { id: "total", encabezado: "Total", celda: (f) => f.total },
              { id: "monto", encabezado: "Monto", celda: (f) => <input aria-label={`Monto ${f.id}`} value={monto} onChange={(e) => setMonto(e.target.value)} /> },
            ]}
          />
        </UiNueva>
      );
    }

    it("un menú de fila abierto sigue abierto tras un refresco con datos nuevos", async () => {
      render(<Pantalla inicial={DATOS} />);
      await userEvent.click(within(screen.getByRole("table")).getByRole("button", { name: "Acciones 001-001-0000001" }));
      expect(await screen.findByRole("menuitem", { name: "Anular" })).toBeInTheDocument();
      await act(async () => screen.getByRole("button", { name: "Refrescar", hidden: true }).click());
      expect(within(screen.getByRole("table", { hidden: true })).getByText("Gs. 150.000!")).toBeInTheDocument();
      expect(screen.getByRole("menuitem", { name: "Anular" })).toBeInTheDocument();
    });

    it("un input de una celda conserva el foco mientras se escribe", async () => {
      render(<Pantalla inicial={DATOS} />);
      const campo = within(screen.getByRole("table")).getByLabelText("Monto 1");
      await userEvent.click(campo);
      await userEvent.keyboard("1234");
      expect(within(screen.getByRole("table")).getByLabelText("Monto 1")).toBe(campo);
      expect(campo).toHaveFocus();
      expect(campo).toHaveValue("1234");
    });

    it("al reordenar las filas con datos nuevos cada celda sigue a su fila", async () => {
      render(<Pantalla inicial={DATOS} />);
      const campo = within(screen.getByRole("table")).getByLabelText("Monto 1");
      await act(async () => screen.getByRole("button", { name: "Datos nuevos", hidden: true }).click());
      expect(within(screen.getByRole("table")).getByLabelText("Monto 1")).toBe(campo);
    });
  });

  describe("selección", () => {
    const sel = (ids: string[], alCambiar = vi.fn()) => ({
      ids,
      alCambiar,
      esSeleccionable: (f: Factura) => f.id === "1",
      etiquetaFila: (f: Factura) => `Seleccionar ${f.numero}`,
      etiquetaTodas: "Seleccionar todas",
    });

    it("cada fila tiene su casilla; las no seleccionables quedan deshabilitadas", () => {
      tabla({ seleccion: sel([]) });
      const t = screen.getByRole("table");
      expect(within(t).getByRole("checkbox", { name: "Seleccionar 001-001-0000001" })).toBeEnabled();
      expect(within(t).getByRole("checkbox", { name: "Seleccionar 001-001-0000002" })).toBeDisabled();
    });

    it("marcar una fila avisa y no dispara el clic de la fila", async () => {
      const alCambiar = vi.fn();
      const abrir = vi.fn();
      tabla({ seleccion: sel([], alCambiar), onFilaClick: abrir });
      await userEvent.click(within(screen.getByRole("table")).getByRole("checkbox", { name: "Seleccionar 001-001-0000001" }));
      expect(alCambiar).toHaveBeenCalledWith(["1"]);
      expect(abrir).not.toHaveBeenCalled();
    });

    it("la casilla del encabezado selecciona todas las seleccionables y queda indeterminada con algunas", async () => {
      const alCambiar = vi.fn();
      const { rerender } = tabla({ seleccion: sel([], alCambiar) });
      await userEvent.click(within(screen.getByRole("table")).getByRole("checkbox", { name: "Seleccionar todas" }));
      expect(alCambiar).toHaveBeenCalledWith(["1"]);
      rerender(
        <UiNueva>
          <DataTable<Factura>
            etiqueta="Facturas"
            columnas={COLUMNAS}
            datos={[...DATOS, { ...DATOS[0], id: "3", numero: "001-001-0000003" }]}
            getFilaId={(f) => f.id}
            vacio="Sin facturas"
            seleccion={{ ...sel(["1"]), esSeleccionable: (f: Factura) => f.id !== "2" }}
          />
        </UiNueva>,
      );
      expect(within(screen.getByRole("table")).getByRole("checkbox", { name: "Seleccionar todas" })).toHaveAttribute("data-state", "indeterminate");
    });
  });

  describe("columnas elegidas por el usuario", () => {
    it("muestra solo las elegidas y el menú avisa el cambio; las no ocultables no están en el menú", async () => {
      const alternar = vi.fn();
      const cols: Columna<Factura>[] = [...COLUMNAS, { id: "acciones", encabezado: "Acciones", celda: () => "…", ocultable: false }];
      tabla({ columnas: cols, visibles: ["numero", "cliente"], alAlternarColumna: alternar });
      const t = screen.getByRole("table");
      expect(within(t).queryByRole("columnheader", { name: "Total" })).toBeNull();
      expect(within(t).getByRole("columnheader", { name: "Acciones" })).toBeInTheDocument();
      await userEvent.click(screen.getByRole("button", { name: "Columnas" }));
      expect(screen.queryByRole("menuitemcheckbox", { name: "Acciones" })).toBeNull();
      await userEvent.click(screen.getByRole("menuitemcheckbox", { name: "Total" }));
      expect(alternar).toHaveBeenCalledWith("total");
    });
  });

  it("orden: el encabezado ordenable pide el cambio y marca aria-sort", async () => {
    const alCambiar = vi.fn();
    const columnas = COLUMNAS.map((c) => (c.id === "total" ? { ...c, orden: "monto_total" } : c.id === "numero" ? { ...c, orden: "numero" } : c));
    const { rerender } = tabla({ columnas, orden: { por: "numero", direccion: "desc", alCambiar } });
    const t = screen.getByRole("table", { name: "Facturas" });
    expect(within(t).getByRole("columnheader", { name: /Número/ })).toHaveAttribute("aria-sort", "descending");
    expect(within(t).getByRole("columnheader", { name: /Total/ })).toHaveAttribute("aria-sort", "none");
    expect(within(t).getByRole("columnheader", { name: /Cliente/ })).not.toHaveAttribute("aria-sort");
    await userEvent.click(within(t).getByRole("button", { name: /Total/ }));
    expect(alCambiar).toHaveBeenLastCalledWith("monto_total", "asc");
    await userEvent.click(within(t).getByRole("button", { name: /Número/ }));
    expect(alCambiar).toHaveBeenLastCalledWith("numero", "asc");
    rerender(
      <UiNueva>
        <DataTable<Factura>
          etiqueta="Facturas"
          columnas={columnas}
          datos={DATOS}
          getFilaId={(f) => f.id}
          vacio="Sin facturas"
          orden={{ por: "monto_total", direccion: "asc", alCambiar }}
        />
      </UiNueva>,
    );
    await userEvent.click(within(screen.getByRole("table", { name: "Facturas" })).getByRole("button", { name: /Total/ }));
    expect(alCambiar).toHaveBeenLastCalledWith("monto_total", "desc");
  });

  it("pie: total real de registros y filas por página", async () => {
    const alCambiar = vi.fn();
    tabla({ total: 137, filasPorPagina: { valor: 20, opciones: [20, 50], alCambiar } });
    expect(screen.getByText("137 filas")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("combobox", { name: "Filas por página" }));
    await userEvent.click(screen.getByRole("option", { name: "50" }));
    expect(alCambiar).toHaveBeenCalledWith(50);
  });
});

describe("DataTable: paginación con href", () => {
  it("Anterior/Siguiente son enlaces reales; un clic simple va por onCambiar sin navegar", async () => {
    const onCambiar = vi.fn();
    render(
      <UiNueva>
        <DataTable
          etiqueta="Facturas"
          columnas={COLUMNAS}
          datos={DATOS}
          getFilaId={(f) => f.id}
          vacio={<p>vacío</p>}
          paginacion={{ pagina: 2, totalPaginas: 3, onCambiar, href: (p) => `/x?pagina=${p}` }}
        />
      </UiNueva>,
    );
    const sig = screen.getByRole("link", { name: "Siguiente" });
    expect(sig.getAttribute("href")).toBe("/x?pagina=3");
    expect(screen.getByRole("link", { name: "Anterior" }).getAttribute("href")).toBe("/x?pagina=1");
    await userEvent.click(sig);
    expect(onCambiar).toHaveBeenCalledWith(3);
  });
});
