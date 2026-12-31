// @vitest-environment jsdom
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { leerReglasDelFormulario, REGLA_NUEVA, type ReglaDelBot } from "@/lib/reglas-bot";
import { ReglasBot } from "./reglas-bot";

const QUEJA: ReglaDelBot = { cuando: "se queja", accion: "PERSONA", texto: "Lamentamos lo que pasó.", preguntar: "qué pasó", equipo: "soporte", activa: true };
const EQUIPOS = { ruteo: true, equipos: [{ clave: "soporte", nombre: "Soporte" }] };
const pintar = (p: Partial<Parameters<typeof ReglasBot>[0]> = {}) => render(<form><ReglasBot iniciales={[]} sugeridas={[]} equipos={EQUIPOS} rubro="Comercio" {...p} /></form>);
const viajan = () => JSON.parse(document.querySelector<HTMLInputElement>('input[name="reglas"]')!.value) as ReglaDelBot[];

describe("reglas del bot", () => {
  it("agrega una sugerida, la saca de las sugerencias y viaja completa", () => {
    pintar({ sugeridas: [{ cuando: "se queja", accion: "PERSONA", texto: "", preguntar: "", equipo: "no_existe" }] });
    fireEvent.click(screen.getByRole("button", { name: "Cuando se queja" }));
    expect(viajan()).toEqual([{ cuando: "se queja", accion: "PERSONA", texto: "", preguntar: "", equipo: null, activa: true }]);
    expect(screen.queryByRole("group", { name: "Reglas sugeridas" })).toBeNull();
  });

  it("escribir, apagar, ordenar y quitar cambian lo que viaja", () => {
    pintar({ iniciales: [QUEJA] });
    fireEvent.click(screen.getByRole("button", { name: "Agregar una regla" }));
    const segunda = within(screen.getByRole("listitem", { name: "Regla 2" }));
    fireEvent.change(segunda.getByLabelText("Cuando el cliente…"), { target: { value: "pide factura" } });
    fireEvent.change(segunda.getByLabelText("Qué tiene que hacer o decir"), { target: { value: "Pedile el RUC" } });
    fireEvent.click(screen.getByRole("switch", { name: "Regla 1" }));
    fireEvent.click(screen.getByRole("button", { name: "Subir la regla 2" }));
    expect(viajan()).toEqual([{ ...REGLA_NUEVA, cuando: "pide factura", texto: "Pedile el RUC" }, { ...QUEJA, activa: false }]);
    fireEvent.click(screen.getByRole("button", { name: "Quitar la regla 1" }));
    expect(viajan()).toEqual([{ ...QUEJA, activa: false }]);
  });

  it("avisa si el equipo no rige o ya no existe", () => {
    const { unmount } = pintar({ iniciales: [QUEJA], equipos: { ...EQUIPOS, ruteo: false } });
    expect(screen.getByText(/todavía no tiene efecto/)).toBeInTheDocument();
    unmount();
    pintar({ iniciales: [QUEJA], equipos: { ruteo: true, equipos: [] } });
    expect(screen.getByText(/ya no existe: elegí otro/)).toBeInTheDocument();
  });

  it("al guardar: descarta la que quedó en blanco y dice cuál está incompleta", () => {
    const leer = (reglas?: ReglaDelBot[]) => {
      const f = new FormData();
      if (reglas) f.set("reglas", JSON.stringify(reglas));
      return leerReglasDelFormulario(f);
    };
    expect(leer()).toEqual({ valor: undefined });
    expect(leer([])).toEqual({ valor: [] });
    expect(leer([QUEJA, REGLA_NUEVA])).toEqual({ valor: [QUEJA] });
    expect(leer([QUEJA, { ...REGLA_NUEVA, cuando: "x" }])).toEqual({ error: expect.stringContaining("Regla 2") });
    expect(leer([{ ...QUEJA, cuando: " " }])).toEqual({ error: expect.stringContaining("Regla 1") });
  });
});
