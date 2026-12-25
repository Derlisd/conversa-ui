// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const buscar = vi.hoisted(() => vi.fn());
vi.mock("./acciones", () => ({ buscarPersonasAction: buscar }));

import type { Equipo } from "@/lib/ruteo-tipos";
import { FormularioEquipo } from "./equipos/formulario";
import { SelectorPersona } from "./selector-persona";

afterEach(() => { cleanup(); buscar.mockReset(); });
const A = { usuario_id: "11111111-1111-4111-8111-111111111111", email: "ana@x.co" };
const B = { usuario_id: "22222222-2222-4222-8222-222222222222", email: "beto@x.co" };
const Z = { usuario_id: "99999999-9999-4999-8999-999999999999", email: "zeta@x.co" };

describe("SelectorPersona", () => {
  it("con todas las personas cargadas no ofrece buscador", () => {
    render(<SelectorPersona name="p" valor="" personas={[A, B]} total={2} vacio="Elegir…" etiqueta="Persona" />);
    expect(screen.queryByRole("button", { name: "Buscar" })).toBeNull();
  });
  it("con más de las cargadas busca en el servidor, y la persona ya elegida (no cargada) sigue como opción", async () => {
    buscar.mockResolvedValue({ personas: [Z] });
    render(<SelectorPersona name="p" valor={B.usuario_id} nombreActual="beto@x.co" personas={[A]} total={250} vacio="Elegir…" etiqueta="Persona" />);
    const sel = screen.getByRole("combobox", { name: "Persona" }) as HTMLSelectElement;
    expect(sel.value).toBe(B.usuario_id);
    await userEvent.type(screen.getByRole("textbox"), "zeta");
    await userEvent.click(screen.getByRole("button", { name: "Buscar" }));
    await waitFor(() => expect(buscar).toHaveBeenCalledWith("", "zeta"));
    expect(await screen.findByRole("option", { name: "zeta@x.co" })).toBeTruthy();
    expect(sel.value).toBe(B.usuario_id);
    expect(screen.getByRole("option", { name: "beto@x.co" })).toBeTruthy();
  });
});

describe("FormularioEquipo con más personas de las cargadas", () => {
  it("no suelta a un miembro que no entró en la lista: sigue marcado y viaja al guardar", async () => {
    const equipo: Equipo = { id: "e", clave: "ventas", nombre: "Ventas", descripcion_bot: null, ignora_duenio: false, activo: true, chatwoot_team_id: 1, sincronizado: true, miembros: [{ usuario_id: Z.usuario_id, email: Z.email, con_chatwoot: true }] };
    const accion = vi.fn(async () => ({}));
    render(<FormularioEquipo equipo={equipo} personas={[A, B]} totalPersonas={300} accion={accion} />);
    expect((screen.getByRole("checkbox", { name: "zeta@x.co" }) as HTMLInputElement).checked).toBe(true);
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(accion).toHaveBeenCalled());
    const datos = (accion.mock.calls[0] as unknown as [unknown, FormData])[1];
    expect(datos.getAll("miembros")).toEqual([Z.usuario_id]);
  });
});
