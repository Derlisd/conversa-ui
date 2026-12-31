// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const acciones = vi.hoisted(() => ({ guardarAvisosBotAction: vi.fn(), probarAvisosBotAction: vi.fn() }));
vi.mock("./avisos-acciones", () => acciones);

import type { AvisosBotPanel } from "@/lib/avisos-bot";
import { ProveedorPersona } from "../persona";
import { AjustesDeAvisos } from "./avisos";

const BASE: AvisosBotPanel = { por_email: true, emails: [], administradores: ["jefa@prueba.example"], correo_disponible: true, historial: [] };
const ver = (d: Partial<AvisosBotPanel> = {}) =>
  render(
    <ProveedorPersona persona="e:u">
      <AjustesDeAvisos datos={{ ...BASE, ...d }} />
    </ProveedorPersona>,
  );

beforeEach(() => {
  acciones.guardarAvisosBotAction.mockReset().mockResolvedValue({ hecho: "Avisos guardados." });
  acciones.probarAvisosBotAction.mockReset().mockResolvedValue({ hecho: "Mandamos 1 correo de prueba." });
});
afterEach(cleanup);

describe("ajustes de los avisos del bot", () => {
  it("dice a quién le llegan si no se elige a nadie, y guarda lo elegido", async () => {
    ver();
    expect(screen.getByText(/a los administradores \(jefa@prueba.example\)/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("A quién"), { target: { value: "a@prueba.example, b@prueba.example" } });
    expect((screen.getByRole("button", { name: "Mandar una prueba" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Guardar avisos" }));
    await vi.waitFor(() => expect(acciones.guardarAvisosBotAction).toHaveBeenCalled());
    const [persona, , f] = acciones.guardarAvisosBotAction.mock.calls[0] as [string, unknown, FormData];
    expect([persona, f.get("por_email"), f.get("emails")]).toEqual(["e:u", "si", "a@prueba.example, b@prueba.example"]);
  });

  it("manda la prueba y muestra el resultado", async () => {
    ver();
    fireEvent.click(screen.getByRole("button", { name: "Mandar una prueba" }));
    expect(await screen.findByText("Mandamos 1 correo de prueba.")).toBeTruthy();
  });

  it("sin correo en la plataforma lo dice y no ofrece la prueba", () => {
    ver({ correo_disponible: false });
    expect(screen.getByText(/los avisos salen solo en el panel y en la bandeja/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Mandar una prueba" })).toBeNull();
  });

  it("cuenta cómo terminó cada cosa", () => {
    const h = { id: "1", titulo: "Tu tienda no respondió", desde: "2026-12-30T12:00:00Z", resuelta_en: null, recuperada: false, avisado: true };
    ver({ historial: [h, { ...h, id: "2", resuelta_en: "2026-12-30T13:00:00Z", recuperada: true, avisado: false }, { ...h, id: "3", resuelta_en: "2026-12-30T13:00:00Z", avisado: false }] });
    const textos = screen.getAllByRole("listitem").map((l) => l.textContent);
    expect(textos[0]).toMatch(/sigue sin funcionar\. Se avisó por email\./);
    expect(textos[1]).toContain("se resolvió el");
    expect(textos[2]).toContain("dejó de usarse el");
  });
});
