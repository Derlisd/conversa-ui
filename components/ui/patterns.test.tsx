// @vitest-environment jsdom
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { UiNueva } from "./UiNueva";
import { EmptyState } from "./EmptyState";
import { BarraListado, BotonIcono } from "./BarraListado";
import { ErrorState } from "./ErrorState";
import { Esqueleto } from "./Esqueleto";
import { MetricStrip } from "./MetricStrip";
import { PageHeader } from "./PageHeader";
import { StatusBadge } from "./StatusBadge";

const enKit = (ui: React.ReactNode) => render(<UiNueva>{ui}</UiNueva>);

const ESTADOS = { ACTIVO: { label: "Activo", color: "success" } } as const;

describe("patrones del kit", () => {
  it("BarraListado: con `formulario` la búsqueda es un GET con name=q, el resto del estado oculto y un envío", () => {
    render(
      <UiNueva>
        <BarraListado
          busqueda={{ valor: "ana", onCambiar: () => {}, placeholder: "Buscar", etiqueta: "Buscar empresas", formulario: { accion: "/empresas", ocultos: [["tamanio", "50"], ["estado", "ACTIVO"]] } }}
          filtrosSinJs={[{ nombre: "estado", etiqueta: "Estado", opciones: [{ valor: "ACTIVO", etiqueta: "Activas" }] }]}
        />
      </UiNueva>,
    );
    const caja = screen.getByLabelText("Buscar empresas");
    const form = caja.closest("form");
    expect(form?.getAttribute("action")).toBe("/empresas");
    expect(form?.getAttribute("method")).toBe("get");
    expect(caja.getAttribute("name")).toBe("q");
    const ocultos = [...form!.querySelectorAll("input[type=hidden]")].map((i) => `${i.getAttribute("name")}=${(i as HTMLInputElement).value}`);
    expect(ocultos).toEqual(["tamanio=50"]); // `estado` lo lleva su propio select
    expect(screen.getByRole("button", { name: "Aplicar búsqueda" }).getAttribute("type")).toBe("submit");
  });

  it("BotonIcono: deshabilitado no clickea ni gira el ícono; cargando sí gira", async () => {
    const onClick = vi.fn();
    const { rerender } = enKit(
      <BotonIcono etiqueta="PDF" onClick={onClick} deshabilitado>
        <svg data-testid="icono" />
      </BotonIcono>,
    );
    const boton = screen.getByRole("button", { name: "PDF" });
    expect(boton).toBeDisabled();
    expect(boton.className).not.toContain("animate-spin");
    await userEvent.click(boton);
    expect(onClick).not.toHaveBeenCalled();
    rerender(
      <UiNueva>
        <BotonIcono etiqueta="PDF" onClick={onClick} cargando>
          <svg />
        </BotonIcono>
      </UiNueva>,
    );
    expect(screen.getByRole("button", { name: "PDF" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "PDF" }).className).toContain("animate-spin");
  });

  it("PageHeader: un h1 con el título, eyebrow y acciones", () => {
    enKit(<PageHeader eyebrow="Ventas" titulo="Facturas" descripcion="Emitidas" acciones={<button>Nueva</button>} />);
    expect(screen.getByRole("heading", { level: 1, name: "Facturas" })).toBeInTheDocument();
    expect(screen.getByText("Ventas")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Nueva" })).toBeInTheDocument();
  });

  it("StatusBadge muestra la etiqueta del enum y cae en 'Desconocido'", () => {
    enKit(
      <>
        <StatusBadge estado="ACTIVO" enumeracion={ESTADOS} />
        <StatusBadge estado="NO_EXISTE" enumeracion={ESTADOS} />
      </>,
    );
    expect(screen.getByText(ESTADOS.ACTIVO.label)).toHaveAttribute("data-tono", "ok");
    expect(screen.getByText("Desconocido")).toHaveAttribute("data-tono", "neutro");
  });

  it("EmptyState expone su acción como botón", async () => {
    const crear = vi.fn();
    enKit(<EmptyState titulo="Sin facturas" descripcion="Todavía no emitiste" accion={{ etiqueta: "Nueva factura", onClick: crear }} />);
    await userEvent.click(screen.getByRole("button", { name: "Nueva factura" }));
    expect(crear).toHaveBeenCalled();
  });

  it("ErrorState muestra el error y Reintentar llama a onReintentar", async () => {
    const reintentar = vi.fn();
    enKit(<ErrorState error={new Error("timeout")} onReintentar={reintentar} />);
    expect(screen.getByRole("alert")).toHaveTextContent("No se pudo cargar");
    await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(reintentar).toHaveBeenCalled();
  });

  it("Esqueleto.Tabla avisa que está cargando (aria-busy) con la forma pedida", () => {
    enKit(<Esqueleto.Tabla columnas={4} filas={3} />);
    const tabla = screen.getByRole("status");
    expect(tabla).toHaveAttribute("aria-busy", "true");
    expect(tabla.querySelectorAll("[data-fila]")).toHaveLength(3);
  });

  it("Esqueleto.Tarjetas apagado (la carga falló): la forma queda, sin animar y sin anunciar «Cargando»", () => {
    const { container } = enKit(<Esqueleto.Tarjetas n={3} apagado />);
    expect(screen.queryByRole("status")).toBeNull();
    const apagado = container.querySelector("[data-apagado]") as HTMLElement;
    expect(apagado).toHaveAttribute("aria-hidden");
    expect(apagado.className).toContain("[&_[data-slot=skeleton]]:animate-none");
    expect(apagado.querySelectorAll("[data-slot=skeleton]")).toHaveLength(6);
  });

  it("MetricStrip: valores, y esqueleto solo si la carga tarda", () => {
    vi.useFakeTimers();
    const { rerender } = enKit(<MetricStrip metricas={[{ etiqueta: "Facturado", valor: "Gs. 10" }]} cargando />);
    expect(screen.queryByRole("status")).toBeNull();
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(screen.getByRole("status")).toHaveAttribute("aria-busy", "true");
    rerender(
      <UiNueva>
        <MetricStrip metricas={[{ etiqueta: "Facturado", valor: "Gs. 10" }]} />
      </UiNueva>,
    );
    expect(screen.getByText("Gs. 10")).toBeInTheDocument();
    vi.useRealTimers();
  });

  it("MetricStrip: la acción de la tarjeta no activa el filtro", async () => {
    const onClick = vi.fn();
    const accion = vi.fn();
    enKit(
      <MetricStrip
        densa
        metricas={[{ etiqueta: "Vie 09/10", valor: "Gs. 10", detalle: "Total Gs. 10", detalleAbajo: true, onClick, accion: { etiqueta: "Generar OP", onClick: accion } }]}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Generar OP" }));
    expect(accion).toHaveBeenCalledTimes(1);
    expect(onClick).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Vie 09/10" }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("MetricStrip: la ayuda va como title de la tarjeta y el detalle abajo no se trunca al lado de la etiqueta", () => {
    enKit(
      <MetricStrip
        densa
        metricas={[{ etiqueta: "Vie 09/10", valor: "Gs. 10", detalle: "Total Gs. 10 · Queda Gs. 5", ayuda: "Se paga hoy", detalleAbajo: true, onClick: () => {} }]}
      />,
    );
    expect(screen.getByRole("button", { name: "Vie 09/10" }).closest("dt")).toHaveAttribute("title", "Se paga hoy");
    // El detalle está en su propia línea (un dd), no dentro del dt de la etiqueta.
    expect(screen.getByText("Total Gs. 10 · Queda Gs. 5").closest("dt")).toBeNull();
  });

  it("MetricStrip: la acción puede llevar su propio nombre accesible", () => {
    enKit(
      <MetricStrip densa metricas={[{ etiqueta: "Vie 09/10", valor: "Gs. 10", accion: { etiqueta: "Generar OP", ariaLabel: "Generar OP · Vie 09/10", onClick: () => {} } }]} />,
    );
    expect(screen.getByRole("button", { name: "Generar OP · Vie 09/10" })).toBeInTheDocument();
  });
});
