// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const acciones = vi.hoisted(() => ({ cambiarModoDeEmpresaAction: vi.fn() }));
vi.mock("./acciones", () => acciones);

import { ModoDeLaBandeja } from "./modo";

const T = "11111111-1111-4111-8111-111111111111";
const SIN_TOPE = /no tiene un límite mensual de IA/;
const pintar = (actual: { modo: "CHATWOOT" | "CONECTA"; sin_tope?: boolean }) => render(<ModoDeLaBandeja tenantId={T} empresa="Cliente SA" actual={actual} />);

beforeEach(() => void acciones.cambiarModoDeEmpresaAction.mockReset().mockResolvedValue({ hecho: "Listo." }));
afterEach(cleanup);

it("pasar a la bandeja nueva nombra a la empresa, exige escribir CONECTA y avisa si falta el tope, sin bloquear", async () => {
  pintar({ modo: "CHATWOOT", sin_tope: true });
  expect(screen.getByText(SIN_TOPE)).toBeTruthy();
  await userEvent.click(screen.getByRole("button", { name: "Pasar a la bandeja de Conecta" }));
  const dialogo = screen.getByRole("dialog");
  expect(dialogo.textContent).toContain("Cliente SA");
  expect(dialogo.textContent).toMatch(SIN_TOPE);
  const confirmar = screen.getByRole("button", { name: "Pasar a Conecta" }) as HTMLButtonElement;
  expect(confirmar.disabled).toBe(true);
  await userEvent.type(screen.getByRole("textbox"), "CONECTA");
  await userEvent.click(confirmar);
  await waitFor(() => expect(acciones.cambiarModoDeEmpresaAction).toHaveBeenCalledWith(T, "CONECTA"));
  expect(await screen.findByText("Listo.")).toBeTruthy();
});

it("volver a Chatwoot se confirma sin escribir, y si falla se dice ahí", async () => {
  acciones.cambiarModoDeEmpresaAction.mockResolvedValue({ error: "No pudimos." });
  pintar({ modo: "CONECTA", sin_tope: false });
  expect(screen.queryByText(SIN_TOPE)).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "Volver a Chatwoot" }));
  await userEvent.click(screen.getByRole("button", { name: "Sí, volver a Chatwoot" }));
  expect(await screen.findByText("No pudimos.")).toBeTruthy();
  expect(acciones.cambiarModoDeEmpresaAction).toHaveBeenCalledWith(T, "CHATWOOT");
});

it("sin el dato del tope no avisa", () => {
  pintar({ modo: "CHATWOOT" });
  expect(screen.queryByText(SIN_TOPE)).toBeNull();
});
