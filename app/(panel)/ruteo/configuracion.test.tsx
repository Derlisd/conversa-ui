// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import type { ConfigRuteo, EstadoRuteo } from "@/lib/ruteo-tipos";
import { FormularioConfig } from "./configuracion";

afterEach(cleanup);

const config: ConfigRuteo = {
  activo: false, duenio_erp: true, por_equipo: true, por_nombre: false, nombrar_al_agente: false, memoria_dias: 30, politica_ausencia: "ESPERAR",
  equipo_defecto_id: null, sla_minutos: null, sla_accion: "AVISAR", tope_abiertas_por_persona: null, bandeja_por_vendedor: false, exigir_en_linea: false,
  transicion_hasta: null, habilitado_servidor: true,
};
const estado = (o: Partial<EstadoRuteo>): EstadoRuteo => ({ activo: false, habilitado_servidor: true, requisitos: { ok: false, faltan: [] }, webhook: { registrado: false, verificado: false }, ...o });
const montar = (e: EstadoRuteo, activar = vi.fn(async () => ({ hecho: "ok" }))) =>
  render(<FormularioConfig config={config} estado={e} equipos={[]} guardar={vi.fn(async () => ({}))} activar={activar} desactivar={vi.fn(async () => ({}))} />);

describe("configuración del ruteo", () => {
  it("muestra cada requisito que falta, en texto", () => {
    montar(estado({ requisitos: { ok: false, faltan: ["equipo_o_vinculo", "verificado_en"] } }));
    expect(screen.getByText(/al menos un equipo o un vendedor vinculado/)).toBeTruthy();
    expect(screen.getAllByText(/mové una conversación en Chatwoot/).length).toBeGreaterThan(0);
  });
  it("webhook registrado sin verificar: dice cómo verificarlo", () => {
    montar(estado({ webhook: { registrado: true, verificado: false } }));
    expect(screen.getByText("Registrado, sin verificar")).toBeTruthy();
    expect(screen.getByText(/asignala a otra persona o cambiale el estado/)).toBeTruthy();
  });
  it("webhook verificado: lo marca verificado y sin instrucciones", () => {
    montar(estado({ webhook: { registrado: true, verificado: true } }));
    expect(screen.getByText("Verificado")).toBeTruthy();
    expect(screen.queryByText(/mové una conversación/)).toBeNull();
  });
  it("activar llama a la acción", async () => {
    const activar = vi.fn(async () => ({ hecho: "Activamos el ruteo." }));
    montar(estado({}), activar);
    await userEvent.click(screen.getByRole("button", { name: "Activar el ruteo" }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Activar" }));
    await waitFor(() => expect(activar).toHaveBeenCalled());
    expect(await screen.findByText("Activamos el ruteo.")).toBeTruthy();
  });
  it("el servidor sin habilitar bloquea el botón y lo explica", () => {
    montar(estado({ habilitado_servidor: false }));
    expect((screen.getByRole("button", { name: "Activar el ruteo" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/todavía no está habilitado en este servidor/)).toBeTruthy();
  });
  it("la vista previa de los tres avisos usa «Novasis Conecta»-neutral: nunca dice WhatsApp", () => {
    const { container } = montar(estado({}));
    expect(container.textContent).not.toMatch(/whatsapp/i);
    expect(screen.getByText(/Te paso con el equipo de ventas/)).toBeTruthy();
  });
});

describe("«Solo a personas en línea»", () => {
  it("al marcarlo avisa claro que sin nadie conectado no se asigna", async () => {
    montar(estado({}));
    expect(screen.queryByText(/ninguna conversación se asigna/)).toBeNull();
    await userEvent.click(screen.getByRole("checkbox", { name: /Sólo a personas en línea/ }));
    expect(screen.getByText(/ninguna conversación se asigna/)).toBeTruthy();
  });
});
