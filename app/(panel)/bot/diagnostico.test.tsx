// @vitest-environment jsdom
import { existsSync, readFileSync } from "node:fs";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { type Diagnostico, destinoDe, esDiagnostico, type PuntoDiagnostico } from "@/lib/diagnostico-bot";
import { DiagnosticoDelBot } from "./diagnostico";

const p = (clave: string, estado: PuntoDiagnostico["estado"], ir: string | null = null): PuntoDiagnostico => ({ clave, estado, titulo: `T ${clave}`, detalle: `D ${clave}`, ir });
const d = (x: Partial<Diagnostico> = {}): Diagnostico => ({ estado: "FUNCIONA", puntos: [], sin_revisar: [], actividad: { respondio: 0, paso_a_persona: 0, ultima_respuesta_en: null }, ...x });
const IR = ["ACTIVAR", "HORARIO", "INFORMACION", "REGLAS", "HERRAMIENTAS", "FOTOS", "HABILIDADES", "APRENDER", "GUIA", "CANALES", "COSTOS", "CRM", "RECORDATORIOS", "RUTEO", "EQUIPOS"];

afterEach(cleanup);

describe("diagnóstico del bot", () => {
  it("pone primero lo que lo frena, con su botón, y pliega lo que anda y lo apagado", () => {
    render(<DiagnosticoDelBot datos={d({ estado: "NO_RESPONDE", puntos: [p("bien", "BIEN", "CANALES"), p("mejora", "MEJORAR"), p("roto", "ARREGLAR", "FOTOS"), p("freno", "FRENA", "CANALES"), p("off", "APAGADO", "GUIA")] })} />);
    expect(screen.getByRole("heading").textContent).toBe("El bot no está contestando");
    const [vista, bien, off] = screen.getAllByRole("list", { hidden: true });
    expect(within(vista).getAllByRole("listitem").map((x) => x.textContent)).toEqual([expect.stringContaining("T freno"), expect.stringContaining("T roto"), expect.stringContaining("T mejora")]);
    expect(within(vista).getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual(["/canales", "#bot-fotos"]);
    expect(bien.closest("details")?.open).toBe(false);
    expect(within(bien).queryByRole("link", { hidden: true })).toBeNull();
    expect(off.textContent).toContain("T off");
  });

  it("cuenta los problemas y dice lo que no se pudo revisar", () => {
    render(<DiagnosticoDelBot datos={d({ estado: "CON_PROBLEMAS", puntos: [p("a", "ARREGLAR"), p("b", "MEJORAR")], sin_revisar: ["el tope de mensajes"], actividad: { respondio: 1, paso_a_persona: 2, ultima_respuesta_en: null } })} />);
    expect(screen.getByRole("heading").textContent).toBe("El bot contesta, con 1 cosa para arreglar");
    expect(screen.getByText(/no pudimos revisar el tope de mensajes/)).toBeTruthy();
    expect(screen.getByText("En los últimos 7 días contestó 1 vez y le pasó 2 conversaciones a tu equipo.")).toBeTruthy();
  });

  it("sin datos no dice que funciona", () => {
    render(<DiagnosticoDelBot datos={null} />);
    expect(screen.getByText(/No pudimos revisar cómo está el bot/)).toBeTruthy();
    expect([null, {}, [], d()].map(esDiagnostico)).toEqual([false, false, false, true]);
  });

  it("cada botón lleva a una pantalla o a una tarjeta que existe", () => {
    const tarjetas = ["componentes/formulario-bot.tsx", "componentes/reglas-bot.tsx", "componentes/habilidades-bot.tsx"].map((f) => readFileSync(f, "utf8")).join("");
    for (const ir of IR) {
      const href = destinoDe(ir)?.href ?? "";
      if (href.startsWith("#")) expect(tarjetas).toContain(`<Card id="${href.slice(1)}"`);
      else expect(existsSync(`app/(panel)${href}/page.tsx`), href).toBe(true);
    }
    expect(destinoDe("OTRO")).toBeNull();
    expect(destinoDe("constructor")).toBeNull();
  });
});
