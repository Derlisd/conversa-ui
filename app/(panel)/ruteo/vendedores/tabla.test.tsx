// @vitest-environment jsdom
import { cleanup, render as dibujar, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("./acciones", () => ({ vincularAction: vi.fn(), desvincularAction: vi.fn(), confirmarSugeridasAction: vi.fn(), darAccesoAction: vi.fn(), enviarAccesoAction: vi.fn() }));

import type { FilaVendedor, PersonaOpcion } from "@/lib/ruteo-tipos";
import { ProveedorPersona } from "../../persona";
import { AvisoSinAcceso, FormularioVinculo, personaInicial } from "./tabla";

afterEach(cleanup);
const render = (pantalla: ReactNode) => dibujar(<ProveedorPersona persona="e:u">{pantalla}</ProveedorPersona>);

const ANA = "11111111-1111-4111-8111-111111111111";
const BETO = "22222222-2222-4222-8222-222222222222";
const personas: PersonaOpcion[] = [
  { usuario_id: ANA, email: "ana@x.co" },
  { usuario_id: BETO, email: "beto@x.co" },
];
const sugerida: FilaVendedor = { vendedor_ref: "V1", nombre: "Juan", email: "beto@x.co", activo: true, clientes_con_telefono: 10, estado: "sugerido", vinculo: null, sugerencia: { usuario_id: BETO, email: "beto@x.co" } };

describe("vendedores", () => {
  it("la fila sugerida trae preseleccionado al sugerido", () => {
    expect(personaInicial(sugerida)).toBe(BETO);
    render(<FormularioVinculo fila={sugerida} personas={personas} accion={vi.fn()} />);
    expect((screen.getByLabelText("Persona que atiende a Juan") as HTMLSelectElement).value).toBe(BETO);
  });

  it("confirmar una sugerida llama a la acción con el usuario sugerido", async () => {
    const accion = vi.fn(async () => ({ hecho: "ok" }));
    render(<FormularioVinculo fila={sugerida} personas={personas} accion={accion as never} />);
    await userEvent.click(screen.getByRole("button", { name: "Confirmar" }));
    await waitFor(() => expect(accion).toHaveBeenCalled());
    const [persona, ref, , datos] = accion.mock.calls[0] as unknown as [string, string, unknown, FormData];
    expect(persona).toBe("e:u");
    expect(ref).toBe("V1");
    expect(datos.get("usuario_id")).toBe(BETO);
    expect(datos.get("respaldo_usuario_id")).toBe("");
  });

  it("una fila ya vinculada muestra a su persona y el botón dice Guardar", () => {
    const f: FilaVendedor = { ...sugerida, estado: "vinculado", sugerencia: null, vinculo: { id: "v", usuario_id: ANA, usuario_email: "ana@x.co", codigo: "ABCD", respaldo_usuario_id: null, respaldo_equipo_id: null, politica: null, roto: false, confirmado_en: null } };
    render(<FormularioVinculo fila={f} personas={personas} accion={vi.fn()} />);
    expect((screen.getByLabelText("Persona que atiende a Juan") as HTMLSelectElement).value).toBe(ANA);
    expect(screen.getByRole("button", { name: "Guardar" })).toBeTruthy();
  });
});

describe("vincular no borra lo que el formulario no edita", () => {
  it("reenvía la política y el equipo de respaldo ya cargados", async () => {
    const f: FilaVendedor = { ...sugerida, estado: "vinculado", sugerencia: null, vinculo: { id: "v", usuario_id: ANA, usuario_email: "ana@x.co", codigo: "ABCD", respaldo_usuario_id: null, respaldo_equipo_id: "33333333-3333-4333-8333-333333333333", politica: "RESPALDO", roto: false, confirmado_en: null } };
    const accion = vi.fn(async () => ({ hecho: "ok" }));
    render(<FormularioVinculo fila={f} personas={personas} accion={accion as never} />);
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(accion).toHaveBeenCalled());
    const datos = (accion.mock.calls[0] as unknown as [string, string, unknown, FormData])[3];
    expect(datos.get("politica")).toBe("RESPALDO");
    expect(datos.get("respaldo_equipo_id")).toBe("33333333-3333-4333-8333-333333333333");
  });
});

describe("sin acceso a la bandeja", () => {
  const sin: FilaVendedor = { ...sugerida, estado: "vinculado", sugerencia: null, vinculo: { id: "i", usuario_id: BETO, usuario_email: "beto@x.co", codigo: "AB12", respaldo_usuario_id: null, respaldo_equipo_id: null, politica: null, roto: false, confirmado_en: null, chatwoot_acceso: "sin_acceso" } };
  it("muestra la etiqueta y el botón; confirma y llama a la acción con la persona", async () => {
    const accion = vi.fn(async () => ({ hecho: "Listo" }));
    render(<AvisoSinAcceso fila={sin} accion={accion as never} />);
    expect(screen.getByText("Sin acceso a la bandeja")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: /Dar acceso a la bandeja a beto@x.co/ }));
    await userEvent.click(screen.getByRole("button", { name: "Dar acceso" }));
    await waitFor(() => expect(accion).toHaveBeenCalledWith("e:u", BETO));
    expect(await screen.findByText("Listo")).toBeTruthy();
  });
  it("con acceso ofrece enviar el correo y confirma el envío", async () => {
    const enviar = vi.fn(async () => ({ hecho: "Le enviamos un correo para que entre a la bandeja." }));
    render(<AvisoSinAcceso fila={{ ...sin, vinculo: { ...sin.vinculo!, chatwoot_acceso: "con_acceso" } }} enviar={enviar as never} />);
    await userEvent.click(screen.getByRole("button", { name: /Enviar acceso por correo a beto@x.co/ }));
    await userEvent.click(screen.getByRole("button", { name: "Enviar correo" }));
    await waitFor(() => expect(enviar).toHaveBeenCalledWith("e:u", BETO));
    expect(await screen.findByText(/Le enviamos un correo/)).toBeTruthy();
  });
  it("un 409 de dar acceso se muestra tal cual y no se da por hecho", async () => {
    const accion = vi.fn(async () => ({ error: "Falta la cuenta de Chatwoot." }));
    render(<AvisoSinAcceso fila={sin} accion={accion as never} />);
    await userEvent.click(screen.getByRole("button", { name: /Dar acceso a la bandeja/ }));
    await userEvent.click(screen.getByRole("button", { name: "Dar acceso" }));
    expect(await screen.findByText("Falta la cuenta de Chatwoot.")).toBeTruthy();
    expect(screen.getByText("Sin acceso a la bandeja")).toBeTruthy();
  });
  it("no disponible no muestra nada", () => {
    const { container } = render(<AvisoSinAcceso fila={{ ...sin, vinculo: { ...sin.vinculo!, chatwoot_acceso: "no_disponible" } }} />);
    expect(container.textContent).toBe("");
  });
});
