// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { UiNueva } from "./UiNueva";
import { Badge } from "./badge";
import { Button } from "./button";
import { Card, CardContent, CardHeader, CardTitle } from "./card";
import { Checkbox } from "./checkbox";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger, dentroDeAvisos } from "./dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "./dropdown-menu";
import { Input } from "./input";
import { Label } from "./label";
import { Skeleton } from "./skeleton";
import { Switch } from "./switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs";
import { Textarea } from "./textarea";

const enKit = (ui: React.ReactNode) => render(<UiNueva>{ui}</UiNueva>);

describe("primitivas del kit", () => {
  it("Button expone su nombre accesible", () => {
    enKit(<Button>Guardar</Button>);
    expect(screen.getByRole("button", { name: "Guardar" })).toBeInTheDocument();
  });

  it("Input queda asociado a su Label", () => {
    enKit(<><Label htmlFor="ruc">RUC</Label><Input id="ruc" /></>);
    expect(screen.getByLabelText("RUC")).toBeInTheDocument();
  });

  it("Checkbox y Switch son controles con rol propio", () => {
    enKit(<><Checkbox aria-label="Aceptar" /><Switch aria-label="Activo" /></>);
    expect(screen.getByRole("checkbox", { name: "Aceptar" })).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Activo" })).toBeInTheDocument();
  });

  it("Tabs cambia de panel con el teclado/click", async () => {
    enKit(
      <Tabs defaultValue="a">
        <TabsList><TabsTrigger value="a">Facturas</TabsTrigger><TabsTrigger value="b">Remisiones</TabsTrigger></TabsList>
        <TabsContent value="a">panel A</TabsContent><TabsContent value="b">panel B</TabsContent>
      </Tabs>,
    );
    await userEvent.click(screen.getByRole("tab", { name: "Remisiones" }));
    expect(screen.getByText("panel B")).toBeVisible();
  });

  it("el Dialog se monta dentro del portal del kit (data-ui=nueva)", async () => {
    enKit(
      <Dialog>
        <DialogTrigger>Abrir</DialogTrigger>
        <DialogContent><DialogTitle>Anular factura</DialogTitle><DialogDescription>Detalle</DialogDescription></DialogContent>
      </Dialog>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Abrir" }));
    expect(screen.getByRole("dialog").closest('[data-ui="nueva"]')).not.toBeNull();
  });

  it("dentroDeAvisos: un clic en un aviso no cuenta como clic afuera del Dialog (el e2e del extracto lo prueba en el navegador)", () => {
    const region = document.createElement("div");
    region.setAttribute("data-avisos", "");
    const boton = document.createElement("button");
    region.appendChild(boton);
    document.body.appendChild(region);
    const afuera = document.createElement("button");
    document.body.appendChild(afuera);
    expect(dentroDeAvisos(boton)).toBe(true);
    expect(dentroDeAvisos(afuera)).toBe(false);
    expect(dentroDeAvisos(null)).toBe(false);
    region.remove();
    afuera.remove();
  });

  it("el DropdownMenu también se monta dentro del kit", async () => {
    enKit(
      <DropdownMenu>
        <DropdownMenuTrigger>Más</DropdownMenuTrigger>
        <DropdownMenuContent><DropdownMenuItem>Anular</DropdownMenuItem></DropdownMenuContent>
      </DropdownMenu>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Más" }));
    expect(screen.getByRole("menuitem", { name: "Anular" }).closest('[data-ui="nueva"]')).not.toBeNull();
  });

  it("Badge, Card y Skeleton renderizan", () => {
    enKit(<><Badge>Pagada</Badge><Card><CardHeader><CardTitle>Total</CardTitle></CardHeader><CardContent>x</CardContent></Card><Skeleton data-testid="sk" /></>);
    expect(screen.getByText("Pagada")).toBeInTheDocument();
    expect(screen.getByText("Total")).toBeInTheDocument();
    expect(screen.getByTestId("sk")).toBeInTheDocument();
  });

  it("Textarea queda asociado a su Label", () => {
    enKit(<><Label htmlFor="motivo">Motivo</Label><Textarea id="motivo" /></>);
    expect(screen.getByRole("textbox", { name: "Motivo" })).toBeInTheDocument();
  });
});

describe("Select", () => {
  it("abre la lista debajo del campo (popper), no superpuesta: el modo item-aligned de Radix entraba en bucle", async () => {
    const { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } = await import("./select");
    render(
      <UiNueva>
        <Select defaultOpen value="a">
          <SelectTrigger aria-label="Depósito">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="a">Matriz</SelectItem>
          </SelectContent>
        </Select>
      </UiNueva>,
    );
    const lista = await screen.findByRole("listbox");
    expect(lista.closest("[data-radix-popper-content-wrapper]")).not.toBeNull();
  });
});
