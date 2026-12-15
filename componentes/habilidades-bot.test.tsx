// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { HabilidadDelBot, HabilidadesGuardadas } from "@/lib/panel";
import { HabilidadesBot } from "./habilidades-bot";

const DISPONIBLES: HabilidadDelBot[] = [
  { clave: "condiciones_comerciales", nombre: "Condiciones comerciales", libertades: ["INFORMA", "HACE"], falta: null },
  { clave: "cuotas", nombre: "Cuotas", libertades: ["INFORMA", "PROPONE"], falta: { codigo: "REQUIERE_HABILIDAD", mensaje: "Primero activá «Condiciones comerciales»." } },
];
const APAGADAS: HabilidadesGuardadas = { condiciones_comerciales: { activa: false, libertad: "INFORMA" }, cuotas: { activa: false, libertad: "INFORMA" } };

const campos = (c: HTMLElement) => Object.fromEntries([...c.querySelectorAll<HTMLInputElement>('input[type="hidden"]')].map((i) => [i.name, i.value]));
const montar = (disponibles = DISPONIBLES, guardadas = APAGADAS) => render(<HabilidadesBot disponibles={disponibles} guardadas={guardadas} />);

describe("HabilidadesBot", () => {
  it("una tarjeta por habilidad, apagada, con las libertades en palabras del usuario", () => {
    montar();
    expect(screen.getByText("Condiciones comerciales")).toBeTruthy();
    expect(screen.getByRole("switch", { name: /Condiciones comerciales/ }).getAttribute("aria-checked")).toBe("false");
    expect(screen.getAllByRole("radio", { name: /Solo informa/ })).toHaveLength(2);
    expect(screen.getAllByRole("radio", { name: /Lo hace/ })).toHaveLength(1);
    expect(screen.getByRole("radio", { name: /Prepara y una persona aprueba/ })).toBeTruthy();
    expect(screen.queryByText(/HACE|PROPONE|INFORMA/)).toBeNull();
  });
  it("Cuotas queda deshabilitada mientras Condiciones comerciales esté apagada, y dice cuál falta", () => {
    montar();
    const cuotas = screen.getByRole("switch", { name: /Cuotas/ });
    expect(cuotas.hasAttribute("disabled")).toBe(true);
    expect(screen.getByText("Primero activá «Condiciones comerciales».")).toBeTruthy();
    fireEvent.click(screen.getByRole("switch", { name: /Condiciones comerciales/ }));
    expect(screen.getByRole("switch", { name: /Cuotas/ }).hasAttribute("disabled")).toBe(false);
    expect(screen.queryByText("Primero activá «Condiciones comerciales».")).toBeNull();
  });
  it("apagar Condiciones comerciales apaga también Cuotas en lo que se envía", () => {
    const { container } = montar(DISPONIBLES, { condiciones_comerciales: { activa: true, libertad: "HACE" }, cuotas: { activa: true, libertad: "PROPONE" } });
    expect(campos(container)).toMatchObject({ hab_condiciones_comerciales_activa: "on", hab_cuotas_activa: "on", hab_cuotas_libertad: "PROPONE" });
    fireEvent.click(screen.getByRole("switch", { name: /Condiciones comerciales/ }));
    const c = campos(container);
    expect(c).not.toHaveProperty("hab_condiciones_comerciales_activa");
    expect(c).not.toHaveProperty("hab_cuotas_activa");
    expect(c.hab_cuotas_libertad).toBe("PROPONE");
  });
  it("elegir qué puede hacer cambia la libertad enviada", () => {
    const { container } = montar();
    expect(campos(container).hab_condiciones_comerciales_libertad).toBe("INFORMA");
    fireEvent.click(screen.getByRole("radio", { name: /Lo hace/ }));
    expect(campos(container).hab_condiciones_comerciales_libertad).toBe("HACE");
  });
  it("muestra el requisito que falta de la API (control de cifras) sin impedir activar", () => {
    montar([{ ...DISPONIBLES[0], falta: { codigo: "VALIDADOR_BAJO", mensaje: "Para que el bot no diga precios equivocados, en Integración CRM el campo «Validador de números» tiene que estar en «Aplicar»." } }, DISPONIBLES[1]]);
    expect(screen.getByText(/Validador de números/)).toBeTruthy();
    expect(screen.getByRole("switch", { name: /Condiciones comerciales/ }).hasAttribute("disabled")).toBe(false);
  });
  it("un error de habilidades se muestra dentro de la tarjeta", () => {
    render(<HabilidadesBot disponibles={DISPONIBLES} guardadas={APAGADAS} error="Para usar «Cuotas» primero activá «Condiciones comerciales»." />);
    expect(screen.getByRole("alert").textContent).toContain("Para usar «Cuotas»");
  });
  it("al encender Condiciones comerciales avisa que el bot revisa cada precio", () => {
    montar();
    expect(screen.queryByText("Al activarla, el bot revisa cada precio antes de enviarlo.")).toBeNull();
    fireEvent.click(screen.getByRole("switch", { name: /Condiciones comerciales/ }));
    expect(screen.getByText("Al activarla, el bot revisa cada precio antes de enviarlo.")).toBeTruthy();
  });
  it("una libertad sin texto conocido muestra solo su nombre, sin romper", () => {
    montar([{ clave: "otra", nombre: "Otra", libertades: ["INFORMA", "PROPONE", "HACE"], falta: null }], { otra: { activa: false, libertad: "INFORMA" } });
    expect(screen.getAllByRole("radio")).toHaveLength(3);
    montar([{ clave: "nueva", nombre: "Nueva", libertades: ["AUTONOMA" as never], falta: null }], undefined);
    expect(screen.getByRole("radio", { name: "AUTONOMA" })).toBeTruthy();
  });
});
