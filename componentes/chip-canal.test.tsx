import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { CanalTablero } from "@/lib/alertas";
import { ChipCanal } from "./chip-canal";

type Chequeo = CanalTablero["chequeo"];
const chq = (estado: Chequeo["estado"], rancio = false): Chequeo => ({ estado, en: "2026-11-28T12:00:00.000Z", desde: null, rancio });
const html = (chequeo: Chequeo, fallando = false, tipo = "WHATSAPP") => renderToStaticMarkup(<ChipCanal tipo={tipo} fallando={fallando} chequeo={chequeo} />);
// CSS modules en vitest: clases estables `<archivo>_<local>_<hash>`.
const clase = (h: string) => /class="([^"]*)"/.exec(h)?.[1] ?? "";
const lector = (h: string) => /<span class="[^"]*soloLector[^"]*">([^<]*)<\/span>/.exec(h)?.[1] ?? "";
const titulo = (h: string) => /title="([^"]*)"/.exec(h)?.[1] ?? "";

describe("ChipCanal: sano sólo con conocimiento fresco y bueno", () => {
  it("CONECTADO vigente: verde, y lo dice", () => {
    const h = html(chq("CONECTADO"));
    expect(clase(h)).toMatch(/_vivo_/);
    expect(lector(h)).toContain("conectado");
  });
  it("CONECTADO RANCIO: NO es verde (una medición vieja no es una medición)", () => {
    const h = html(chq("CONECTADO", true));
    expect(clase(h)).not.toMatch(/_vivo_/);
    expect(clase(h)).toMatch(/_incierto_/);
  });
  it("CONECTADO rancio dice que no se puede saber, con su marca visible", () => {
    const h = html(chq("CONECTADO", true));
    expect(lector(h)).toContain("no se puede saber");
    expect(h).toContain("? WA");
  });
});

describe("ChipCanal: lo que sabemos que está mal", () => {
  it.each([
    ["DESCONECTADO", "desconectado"],
    ["QR_PENDIENTE", "QR"],
    ["FALLA_INTERNA", "no se pudo consultar"],
    ["CREDENCIAL_RECHAZADA", "el proveedor rechazó nuestras credenciales"],
  ] as const)("%s: marca visible '! ', texto para el lector y no verde", (estado, texto) => {
    const h = html(chq(estado));
    expect(clase(h)).not.toMatch(/_vivo_|_incierto_/);
    expect(h).toContain("! WA");
    expect(lector(h)).toContain(texto);
    expect(titulo(h)).toContain(texto);
  });
  it("QR_PENDIENTE y DESCONECTADO no se dibujan igual (uno es ámbar, el otro rojo)", () => {
    expect(clase(html(chq("QR_PENDIENTE")))).not.toBe(clase(html(chq("DESCONECTADO"))));
  });
  it("CREDENCIAL_RECHAZADA es rojo y no se confunde ni con 'no se puede saber' ni con 'desconectado'", () => {
    const h = html(chq("CREDENCIAL_RECHAZADA"));
    expect(clase(h)).toMatch(/_roto_/);
    expect(lector(h)).not.toContain("no se puede saber");
    expect(lector(h)).not.toContain("desconectado");
  });
  it("CREDENCIAL_RECHAZADA con la medición rancia ya no se afirma: no se puede saber", () => {
    expect(clase(html(chq("CREDENCIAL_RECHAZADA", true)))).toMatch(/_incierto_/);
  });
  it("fallando con chequeo sano: roto y dice (fallando)", () => {
    const h = html(chq("CONECTADO"), true);
    expect(clase(h)).toMatch(/_roto_/);
    expect(h).toContain("! WA");
    expect(lector(h)).toContain("fallando");
  });
});

describe("ChipCanal: 'no se puede saber' es neutro y nunca verde", () => {
  it.each([
    ["NO_SONDEABLE", false, "no se puede sondear"],
    ["DESCONOCIDO", false, "no contestó"],
    ["CONECTADO", true, "medición vencida"],
    [null, true, "sin medir"],
  ] as const)("estado %s rancio=%s", (estado, rancio, texto) => {
    const h = html(chq(estado, rancio));
    expect(clase(h)).toMatch(/_incierto_/);
    expect(clase(h)).not.toMatch(/_vivo_|_roto_/);
    expect(h).toContain("? WA");
    expect(lector(h)).toContain("no se puede saber");
    expect(lector(h)).toContain(texto);
    expect(titulo(h)).toContain(texto);
  });
  it("un DESCONECTADO rancio ya no se afirma: no se puede saber", () => {
    const h = html(chq("DESCONECTADO", true));
    expect(clase(h)).toMatch(/_incierto_/);
  });
});

describe("ChipCanal: dos ejes, se muestra el peor y se dicen los dos", () => {
  it("fallando + DESCONECTADO: los dos en el texto del lector y en el title", () => {
    const h = html(chq("DESCONECTADO"), true);
    expect(clase(h)).toMatch(/_roto_/);
    expect(lector(h)).toContain("fallando");
    expect(lector(h)).toContain("desconectado");
    expect(titulo(h)).toContain("fallando en las últimas 24 h");
    expect(titulo(h)).toContain("desconectado");
  });
  it("fallando + chequeo rancio: es mal (los mensajes fallaron) y también dice que el estado no se sabe", () => {
    const h = html(chq("CONECTADO", true), true);
    expect(clase(h)).toMatch(/_roto_/);
    expect(lector(h)).toContain("fallando");
    expect(lector(h)).toContain("no se puede saber");
  });
});
