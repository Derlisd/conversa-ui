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
    expect(screen.getByText(/al menos un equipo con miembros o un vendedor vinculado/)).toBeTruthy();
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

describe("avisos de lo que hoy no rige", () => {
  const con = (props: { sinMiembros?: boolean; sinNombreVisible?: boolean }, c: Partial<ConfigRuteo> = {}) =>
    render(<FormularioConfig config={{ ...config, por_nombre: true, ...c }} estado={estado({})} equipos={[]} guardar={vi.fn(async () => ({}))} activar={vi.fn(async () => ({}))} desactivar={vi.fn(async () => ({}))} {...props} />);

  it("equipo del área sin miembros: avisa; con miembros o apagado, no", async () => {
    const aviso = /ningún equipo tiene miembros/;
    con({ sinMiembros: true });
    expect(screen.getByText(aviso)).toBeTruthy();
    await userEvent.click(screen.getByRole("checkbox", { name: /Al equipo del área/ }));
    expect(screen.queryByText(aviso)).toBeNull();
    cleanup();
    con({});
    expect(screen.queryByText(aviso)).toBeNull();
  });
  it("pedido por nombre sin nadie visible: avisa; si hay alguien o está apagado, no", () => {
    const aviso = /nadie tiene «Mostrar su nombre al cliente»/;
    con({ sinNombreVisible: true });
    expect(screen.getByText(aviso)).toBeTruthy();
    cleanup();
    con({});
    expect(screen.queryByText(aviso)).toBeNull();
    cleanup();
    con({ sinNombreVisible: true }, { por_nombre: false });
    expect(screen.queryByText(aviso)).toBeNull();
  });
  it("decir con quién habla sin nadie visible: avisa; si hay alguien o está apagado, no", () => {
    const aviso = /nadie eligió mostrar su nombre/;
    con({ sinNombreVisible: true }, { nombrar_al_agente: true });
    expect(screen.getByText(aviso)).toBeTruthy();
    cleanup();
    con({}, { nombrar_al_agente: true });
    expect(screen.queryByText(aviso)).toBeNull();
    cleanup();
    con({ sinNombreVisible: true }, { nombrar_al_agente: false });
    expect(screen.queryByText(aviso)).toBeNull();
  });
  it("con bandeja propia no muestra el aviso de Chatwoot y la lista de faltantes es la de la API", () => {
    montar(estado({ bandeja_propia: true, requisitos: { ok: false, faltan: ["equipo_o_vinculo"] } }));
    expect(screen.queryByText("Aviso de Chatwoot")).toBeNull();
    expect(screen.getByText(/al menos un equipo con miembros/)).toBeTruthy();
    cleanup();
    montar(estado({}));
    expect(screen.getByText("Aviso de Chatwoot")).toBeTruthy();
  });
});
