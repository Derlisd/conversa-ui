import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("./acciones", () => ({ darDeBajaAction: vi.fn() }));

import { DarDeBaja } from "./baja";
import { RegistroDeBaja } from "./registro-de-baja";

const base = { tenantId: "t1", webhookId: "w1", destino: "https://cliente.example/hook", pendientes: 2, rendidas: 1 };
const form = (c: Partial<Parameters<typeof DarDeBaja>[0]> = {}) => renderToStaticMarkup(<DarDeBaja {...base} activo {...c} />);
const sinEtiquetas = (h: string) => h.replace(/<[^>]*>/g, "");

describe("DarDeBaja: dice lo que va a pasar de verdad", () => {
  it("un endpoint ACTIVO: 'va a desactivar este endpoint y a cancelar sus entregas'", () => {
    expect(sinEtiquetas(form())).toContain("Va a desactivar este endpoint y a cancelar sus entregas pendientes (2) y rendidas (1)");
  });
  it("un endpoint YA inactivo no dice que lo va a desactivar: dice que va a cancelar lo que le queda", () => {
    const t = sinEtiquetas(form({ activo: false }));
    expect(t).not.toContain("desactivar");
    expect(t).toContain("ya está dado de baja");
    expect(t).toContain("cancelar las entregas que le quedan");
    expect(t).toContain("pendientes (2) y rendidas (1)");
  });
  it("y no sugiere que la baja anterior se pisa: dice que su registro no cambia", () => {
    expect(sinEtiquetas(form({ activo: false }))).toContain("El registro de la baja anterior (quién, cuándo y por qué) no cambia");
  });
});

describe("DarDeBaja: nombres accesibles que distinguen un endpoint de otro (M6)", () => {
  it("el summary y el botón llevan el destino del endpoint, para quien navega por lista de botones", () => {
    const h = form();
    expect(h).toMatch(/<summary>[^<]*Dar de baja este endpoint<span[^>]*>[^<]*https:\/\/cliente\.example\/hook[^<]*<\/span><\/summary>/);
    expect(h).toMatch(/<button[^>]*>[^<]*Dar de baja y cancelar sus entregas<span[^>]*>[^<]*https:\/\/cliente\.example\/hook/);
  });
  it("dos endpoints no tienen el mismo nombre accesible", () => {
    const a = sinEtiquetas(form({ destino: "https://uno.example/a" }));
    const b = sinEtiquetas(form({ destino: "https://dos.example/b" }));
    expect(a).not.toBe(b);
  });
  it("el campo motivo se describe con su ayuda y con el efecto de la baja (aria-describedby apunta a ids que existen)", () => {
    const h = form();
    const ids = /<input[^>]*aria-describedby="([^"]+)"/.exec(h)?.[1]?.split(" ") ?? [];
    expect(ids.length).toBe(2);
    for (const id of ids) expect(h).toContain(`id="${id}"`);
  });
  it("los ids de la ayuda no se repiten entre endpoints (la pantalla tiene N formularios)", () => {
    const ids = (w: string) => /aria-describedby="([^"]+)"/.exec(form({ webhookId: w }))?.[1]?.split(" ") ?? [];
    const [a, b] = [ids("w1"), ids("w2")];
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
