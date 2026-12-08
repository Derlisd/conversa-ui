// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("./acciones", () => ({ darDeBajaAction: vi.fn() }));

import { DarDeBaja } from "./baja";
import { RegistroDeBaja } from "./registro-de-baja";

const base = { tenantId: "t1", webhookId: "w1", destino: "https://cliente.example/hook", pendientes: 2, rendidas: 1 };
const sinEtiquetas = (h: string) => h.replace(/<[^>]*>/g, "");

/** Abre el diálogo de la baja (el formulario vive adentro) y devuelve su contenido. */
async function abrir(c: Partial<Parameters<typeof DarDeBaja>[0]> = {}) {
  render(<DarDeBaja {...base} activo {...c} />);
  await userEvent.click(screen.getByRole("button", { name: /^(Dar de baja este endpoint|Cancelar las entregas que le quedan)/ }));
  return screen.getByRole("dialog");
}

describe("DarDeBaja: dice lo que va a pasar de verdad", () => {
  it("la baja está detrás de un botón: el formulario no está en pantalla hasta abrirlo", () => {
    render(<DarDeBaja {...base} activo />);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByLabelText(/Motivo/)).toBeNull();
  });
  it("un endpoint ACTIVO: 'va a desactivar este endpoint y a cancelar sus entregas'", async () => {
    expect((await abrir()).textContent).toContain("Va a desactivar este endpoint y a cancelar sus entregas pendientes (2) y rendidas (1)");
  });
  it("un endpoint YA inactivo no dice que lo va a desactivar: dice que va a cancelar lo que le queda", async () => {
    const t = (await abrir({ activo: false })).textContent ?? "";
    expect(t).not.toContain("desactivar");
    expect(t).toContain("ya está dado de baja");
    expect(t).toContain("cancelar las entregas que le quedan");
    expect(t).toContain("pendientes (2) y rendidas (1)");
  });
  it("y no sugiere que la baja anterior se pisa: dice que su registro no cambia", async () => {
    expect((await abrir({ activo: false })).textContent).toContain("El registro de la baja anterior (quién, cuándo y por qué) no cambia");
  });
  it("el motivo es obligatorio y tiene los límites de la API", async () => {
    await abrir();
    const motivo = screen.getByLabelText(/Motivo \(obligatorio\)/);
    expect(motivo).toBeRequired();
    expect(motivo).toHaveAttribute("minlength", "3");
    expect(motivo).toHaveAttribute("maxlength", "200");
  });
});

describe("DarDeBaja: nombres accesibles que distinguen un endpoint de otro (M6)", () => {
  it("el botón que abre y el que confirma llevan el destino del endpoint, para quien navega por lista de botones", async () => {
    const d = await abrir();
    expect(screen.getByRole("button", { name: /Dar de baja este endpoint\s*\(https:\/\/cliente\.example\/hook\)/, hidden: true })).toBeInTheDocument();
    expect(d.querySelector("button[type=submit]")?.textContent).toMatch(/Dar de baja y cancelar sus entregas\s*\(https:\/\/cliente\.example\/hook\)/);
  });
  it("dos endpoints no tienen el mismo nombre accesible", () => {
    const a = sinEtiquetas(renderToStaticMarkup(<DarDeBaja {...base} destino="https://uno.example/a" activo />));
    const b = sinEtiquetas(renderToStaticMarkup(<DarDeBaja {...base} destino="https://dos.example/b" activo />));
    expect(a).not.toBe(b);
  });
  it("el campo motivo se describe con su ayuda y con el efecto de la baja (aria-describedby apunta a ids que existen)", async () => {
    const d = await abrir();
    const ids = screen.getByLabelText(/Motivo \(obligatorio\)/).getAttribute("aria-describedby")?.split(" ") ?? [];
    expect(ids.length).toBe(2);
    for (const id of ids) expect(d.ownerDocument.getElementById(id)).not.toBeNull();
  });
  it("los ids de la ayuda no se repiten entre endpoints (la pantalla tiene N formularios)", async () => {
    const ids = async (w: string) => {
      const { unmount } = render(<DarDeBaja {...base} webhookId={w} activo />);
      await userEvent.click(screen.getByRole("button", { name: /Dar de baja este endpoint/ }));
      const r = screen.getByLabelText(/Motivo \(obligatorio\)/).getAttribute("aria-describedby")?.split(" ") ?? [];
      unmount();
      return r;
    };
    const [a, b] = [await ids("w1"), await ids("w2")];
    expect(a).toHaveLength(2);
    for (const id of a) expect(b).not.toContain(id);
  });
});

describe("RegistroDeBaja: el motivo que se guardó, se ve (M5)", () => {
  const reg = (baja: Partial<Parameters<typeof RegistroDeBaja>[0]>) => sinEtiquetas(renderToStaticMarkup(<RegistroDeBaja baja_por={null} baja_en={null} baja_motivo={null} {...baja} />));

  it("muestra quién, cuándo y por qué", () => {
    const t = reg({ baja_por: "operador@conversa.test", baja_en: "2026-11-20T15:00:00.000Z", baja_motivo: "el cliente cerró ese endpoint" });
    expect(t).toContain("por el usuario operador@conversa.test");
    expect(t).toContain("20 nov 2026");
    expect(t).toContain("el cliente cerró ese endpoint");
  });
  it("el motivo es texto, no HTML", () => {
    const h = renderToStaticMarkup(<RegistroDeBaja baja_por="x" baja_en="2026-11-20T15:00:00.000Z" baja_motivo="<b>hola</b>" />);
    expect(h).not.toContain("<b>hola</b>");
    expect(h).toContain("&lt;b&gt;hola&lt;/b&gt;");
  });
  it("una baja sin registro dice que no quedó registrada: no inventa autor, fecha ni motivo", () => {
    const t = reg({});
    expect(t).toContain("no quedó registrado");
    expect(t).not.toContain("Motivo:");
  });
  it("con sólo una parte (sin motivo) muestra lo que hay y dice que falta el motivo", () => {
    const t = reg({ baja_por: "ana", baja_en: "2026-11-20T15:00:00.000Z" });
    expect(t).toContain("ana");
    expect(t).toContain("Sin motivo registrado");
  });
});
