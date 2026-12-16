import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

import type { CanalTablero, FilaTablero } from "@/lib/alertas";
import { leerConsulta } from "@/lib/listado";
import { TablaEmpresas, TablaEmpresasPaginada } from "./tabla-empresas";

function fila(c: Partial<FilaTablero> = {}): FilaTablero {
  return {
    id: "1", nombre: "Uno", slug: "uno", ruc: null, estado: "ACTIVO", creado_en: new Date().toISOString(),
    techo_mensual: null, canales: [], mensajes_enviados: 0, mensajes_fallados: 0, mensajes_enviados_24h: 0, mensajes_fallados_24h: 0, entregas_rendidas: 0, entregas_rendidas_sin_resolver: 0, entregas_rendidas_sin_resolver_desde: null,
    personas: 1, es_operador_propio: false, mensajes_sin_despachar: 0, mensajes_sin_despachar_desde: null, mensajes_sin_acuse: 0,
    mensajes_sin_acuse_desde: null, mensajes_trabados_en_enviado: 0, mensajes_trabados_en_enviado_desde: null,
    entregas_estancadas: 0, entregas_estancadas_desde: null, costos_asientos_fallidos: 0, costos_asientos_fallidos_desde: null, ...c,
  };
}
/** Lo que la tabla no mira de un canal (lo mira la alerta). */
const RESTO = {
  creado_en: "2026-08-02T12:00:00.000Z",
  chequeo: { estado: null, en: null, desde: null, rancio: false },
  fallando_desde: null,
  recibe_entrantes: true,
  ultimo_entrante_en: null,
  webhook_verificado_en: null,
};
const render = (f: FilaTablero) => renderToStaticMarkup(<TablaEmpresas filas={[f]} />);
/** El nivel con que se pinta la barra (`data-nivel`), o "" si no tiene (por debajo del umbral). */
const nivel = (html: string) => /<div[^>]*data-nivel="(\w+)"[^>]*role="meter"/.exec(html)?.[1] ?? "";

describe("TablaEmpresas: la barra de techo usa el umbral de las alertas", () => {
  it.each([
    [79, false, false],
    [80, true, false],
    [99, true, false],
    [100, false, true],
    [130, false, true],
  ])("al %i%%: media=%s alta=%s", (pct, media, alta) => {
    const html = render(fila({ techo_mensual: 100, mensajes_enviados: pct }));
    expect(html).toContain('role="meter"');
    expect(nivel(html) === "media").toBe(media);
    expect(nivel(html) === "alta").toBe(alta);
  });

  it("pasado el 100% el dibujo se queda en 100 y el texto dice el porcentaje real", () => {
    // El tope tenía red en `BarraDeTecho` y no acá, aunque las dos copian el mismo `Math.min(pct, 100)`. Lo único que lo
    // cubría era el bucle de `hoy.spec.ts`, que recorre TODAS las barras de la página pero sólo puede fallar si por
    // casualidad pasa por ahí una empresa excedida: cobertura que depende de datos ajenos no es cobertura (deuda 35).
    const html = render(fila({ techo_mensual: 100, mensajes_enviados: 130 }));
    expect(html).toContain('aria-valuenow="100"');
    expect(html).toContain('aria-valuetext="130%"');
    expect(html).toContain("width:100%");
  });

  it("techo 0 y techo null dicen 'sin techo' y no dibujan barra", () => {
    for (const techo of [0, null]) {
      const html = render(fila({ techo_mensual: techo, mensajes_enviados: 500 }));
      expect(html).toContain("sin techo");
      expect(html).not.toContain('role="meter"');
    }
  });

  it("un canal fallando se dibuja roto y lo dice sin color; uno sano, no", () => {
    const roto = render(fila({ canales: [{ id: "c", tipo: "WHATSAPP", proveedor: "META_CLOUD", fallando: true, ...RESTO }] }));
    expect(roto).toMatch(/_roto_/);
    expect(roto).toContain("(fallando");
    expect(roto).toContain("! WA");
    const sano = render(fila({ canales: [{ id: "c", tipo: "WHATSAPP", proveedor: "META_CLOUD", fallando: false, ...RESTO, chequeo: { estado: "CONECTADO", en: null, desde: null, rancio: false } }] }));
    expect(sano).toMatch(/_vivo_/);
    expect(sano).not.toContain("fallando");
  });
});

describe("TablaEmpresas: el chip dice el estado de la sesión, no sólo si fallan mensajes", () => {
  const canal = (chequeo: CanalTablero["chequeo"]) => ({ id: "c1", tipo: "WHATSAPP", proveedor: "META_CLOUD", fallando: false, ...RESTO, chequeo });
  it("un canal DESCONECTADO no se dibuja como sano", () => {
    const html = render(fila({ canales: [canal({ estado: "DESCONECTADO", en: null, desde: null, rancio: false })] }));
    expect(html).toContain("! WA");
    expect(html).toContain("desconectado");
  });
  it("un canal NO_SONDEABLE dice que no se puede saber", () => {
    const html = render(fila({ canales: [canal({ estado: "NO_SONDEABLE", en: null, desde: null, rancio: false })] }));
    expect(html).toContain("? WA");
  });
});

describe("TablaEmpresasPaginada", () => {
  const dibujar = (filas: FilaTablero[], total: number, q: Record<string, string> = {}) =>
    renderToStaticMarkup(<TablaEmpresasPaginada filas={filas} total={total} consulta={leerConsulta(q)} />);

  it("trae el buscador y el conteo del total, no de la página", () => {
    const h = dibujar([fila()], 45);
    expect(h).toContain('aria-label="Buscar empresas"');
    expect(h).toContain("45 empresas");
  });
  it("con búsqueda sin resultados lo dice y no afirma que no haya empresas", () => {
    const h = dibujar([], 0, { q: "zzz" });
    expect(h).toContain("Ninguna empresa coincide con la búsqueda.");
    expect(h).not.toContain("Todavía no hay ninguna empresa");
  });
});
