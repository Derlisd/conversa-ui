// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const qr = vi.hoisted(() => ({ toString: vi.fn(async () => "<svg></svg>") }));
vi.mock("qrcode", () => ({ default: qr }));

import type { Tarjeta } from "@/lib/ruteo-tipos";
import { TarjetaTransicion } from "./tarjeta";

const base: Tarjeta = {
  vinculoId: "v1",
  vendedorNombre: "Juan",
  codigo: "K7MJ",
  enlace: "https://wa.me/595981000000?text=Hola%2C%20soy%20cliente%20de%20Juan%20(K7MJ)",
  motivoSinEnlace: null,
  textoEnlace: "Hola, soy cliente de Juan (K7MJ)",
  respuestaAutomatica: "¡Hola! Escribinos acá: https://wa.me/595981000000?text=Hola%2C%20soy%20cliente%20de%20Juan%20(K7MJ)",
  finSugerido: "2027-01-07T00:00:00.000Z",
};
let escrito = "";
beforeEach(() => {
  escrito = "";
  qr.toString.mockClear();
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: vi.fn(async (t: string) => void (escrito = t)) } });
});
afterEach(cleanup);

describe("TarjetaTransicion", () => {
  it("copia el enlace url-encoded", async () => {
    render(<TarjetaTransicion tarjeta={base} />);
    await userEvent.click(screen.getByRole("button", { name: /Copiar el enlace/ }));
    expect(escrito).toBe("https://wa.me/595981000000?text=Hola%2C%20soy%20cliente%20de%20Juan%20(K7MJ)".replace("(K7MJ)", "(K7MJ)"));
    expect(escrito).toContain("text=Hola%2C%20soy%20cliente");
  });
  it("al editar el texto, el enlace, la respuesta y el QR siguen al texto nuevo", async () => {
    render(<TarjetaTransicion tarjeta={base} />);
    const caja = screen.getByRole("textbox");
    await userEvent.clear(caja);
    await userEvent.type(caja, "Hola Juan & CIA (K7MJ)");
    await userEvent.click(screen.getByRole("button", { name: /Copiar el enlace/ }));
    expect(escrito).toBe(`https://wa.me/595981000000?text=${encodeURIComponent("Hola Juan & CIA (K7MJ)")}`);
    await userEvent.click(screen.getByRole("button", { name: /Copiar la respuesta/ }));
    expect(escrito).toContain(encodeURIComponent("Hola Juan & CIA (K7MJ)"));
    expect(escrito.startsWith("¡Hola!")).toBe(true);
  });
  it("el QR codifica el enlace", async () => {
    render(<TarjetaTransicion tarjeta={base} />);
    await waitFor(() => expect(qr.toString).toHaveBeenCalled());
    expect((qr.toString.mock.calls[0] as unknown[])[0]).toBe(base.enlace);
  });
  it("sin canal de WhatsApp muestra el motivo en vez del enlace", () => {
    render(<TarjetaTransicion tarjeta={{ ...base, enlace: null, motivoSinEnlace: "sin_canal_whatsapp", respuestaAutomatica: null }} />);
    expect(screen.getByText(/no hay un canal de WhatsApp conectado/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Copiar el enlace/ })).toBeNull();
    expect(qr.toString).not.toHaveBeenCalled();
  });
  it("muestra el porcentaje de cartera migrada y los pasos de WhatsApp Business", () => {
    render(<TarjetaTransicion tarjeta={base} migrado={{ porcentaje: 42.4, migrados: 21, total: 50 }} />);
    expect(screen.getByText("42 %")).toBeTruthy();
    expect(screen.getByText(/Mensaje de ausencia/)).toBeTruthy();
  });
});
