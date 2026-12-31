// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const ruta = vi.hoisted(() => ({ actual: "/canales" }));
vi.mock("next/navigation", () => ({ usePathname: () => ruta.actual }));

import { AvisosDelBot, AvisosDelBotEnElPanel } from "./avisos-del-bot";

const aviso = (clave: string, gravedad = "ARREGLAR", ir: string | null = null) => ({ id: clave, clave, gravedad, titulo: `Falla ${clave}`, detalle: "Detalle.", ir, desde: "2026-12-30T12:00:00Z" });
const responder = (...r: Response[]) => {
  const f = vi.fn();
  r.forEach((x) => f.mockResolvedValueOnce(x));
  vi.stubGlobal("fetch", f);
  return f;
};
const con = (...avisos: unknown[]) => Response.json({ avisos });
const otraVez = () => document.dispatchEvent(new Event("visibilitychange"));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  ruta.actual = "/canales";
});

describe("avisos del bot", () => {
  it("dice qué dejó de funcionar y lleva a donde se arregla; al arreglarse se va", async () => {
    const f = responder(con(aviso("IA", "FRENA", "COSTOS"), aviso("AUDIOS")), con());
    render(<AvisosDelBot persona="e:u" />);
    expect((await screen.findAllByRole("alert"))[0].textContent).toContain("Falla IA.");
    expect(screen.getAllByRole("link").map((l) => l.getAttribute("href"))).toEqual(["/costos", "/bot"]);
    expect(new Headers(f.mock.calls[0][1].headers).get("x-bandeja-persona")).toBe("e:u");
    otraVez();
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });

  it("si no se pudo saber, queda lo que estaba; con la sesión de otra persona no se muestra nada", async () => {
    const f = responder(con(aviso("IA")), new Response(null, { status: 204 }), new Response(null, { status: 401 }));
    render(<AvisosDelBot persona="e:u" />);
    await screen.findByRole("alert");
    otraVez();
    await waitFor(() => expect(f).toHaveBeenCalledTimes(2));
    expect(screen.getByRole("alert")).toBeTruthy();
    otraVez();
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });

  it("en la bandeja no repite el canal caído, y con muchos muestra dos", async () => {
    responder(con(aviso("CANAL:1", "FRENA"), aviso("IA"), aviso("TIENDA"), aviso("AUDIOS")));
    render(<AvisosDelBot persona="e:u" sinCanales />);
    expect((await screen.findAllByRole("alert")).length).toBe(2);
    expect(screen.queryByText(/CANAL/)).toBeNull();
    expect(screen.getByRole("link", { name: "y 1 más" })).toBeTruthy();
  });

  it("en el panel sale en cualquier pantalla menos en «Bot», que ya tiene el diagnóstico", async () => {
    const f = responder(con(aviso("IA")), con(aviso("IA")));
    const { rerender } = render(<AvisosDelBotEnElPanel persona="e:u" />);
    await screen.findByRole("alert");
    ruta.actual = "/bot";
    rerender(<AvisosDelBotEnElPanel persona="e:u" />);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(f).toHaveBeenCalledTimes(1);
  });
});
