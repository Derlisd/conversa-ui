import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./acciones", () => ({ guardarTopesAction: vi.fn(), guardarClaveAction: vi.fn(), probarClaveAction: vi.fn(), borrarClaveAction: vi.fn() }));

import type { FilaConversacion, ResumenCostos } from "@/lib/costos";
import { ClaveIa } from "./clave-ia";
import { Resumen, esVacio } from "./resumen";
import { TablaConversaciones } from "./tabla-conversaciones";
import { Topes } from "./topes";

const resumen = (parcial: Partial<ResumenCostos> = {}): ResumenCostos => ({
  mes: "2026-12",
  desde_cuando: "2026-11-20T12:00:00Z",
  plan: { incluidas: 1000, usadas: 850, extra_usadas: 0, tope_extra: null, precio_extra: null },
  a_pagar: [{ a: "META", totales: [{ importe: null, moneda: "USD", sin_dato: 4 }] }],
  sin_conversacion: [],
  por_habilidad: [{ habilidad: "atencion", respuestas: 850, mensajes: 900, totales: [], incluido: true, habilidad_deducida: true, estimado: false }],
  gratis_meta: [],
  avisos: [{ tipo: "RESPUESTAS_INCLUIDAS", umbral: 80, desde: "2026-12-10T00:00:00Z" }],
  ...parcial,
});

describe("Resumen", () => {
  it("un importe nulo se ve «Sin dato», nunca como 0", () => {
    const html = renderToStaticMarkup(<Resumen r={resumen()} vacio={false} />);
    expect(html).toContain("Sin dato");
    expect(html).toContain("Incluido en tu plan");
    expect(html).toContain("Cuánto debés y a quién");
    // Los avisos de gasto los pinta `AvisosDeGasto` (una sola fuente): el resumen no repite el suyo.
    expect(html).not.toContain("Ya usaste el 80 % de las respuestas incluidas");
    expect(html).toContain('aria-valuenow="85"');
    expect(html).not.toMatch(/US\$ 0|Gs\. 0|>0,00</);
  });
  it("las secciones salen en el orden del diseño", () => {
    const html = renderToStaticMarkup(<Resumen r={resumen()} vacio={false} />);
    expect(html.indexOf("Respuestas incluidas")).toBeLessThan(html.indexOf("Cuánto debés"));
    expect(html.indexOf("Cuánto debés")).toBeLessThan(html.indexOf("Por habilidad"));
  });
  it("con todo vacío explica desde cuándo se mide", () => {
    const r = resumen({ plan: { incluidas: 10, usadas: 0, extra_usadas: 0, tope_extra: null, precio_extra: null }, a_pagar: [], por_habilidad: [], avisos: [] });
    expect(esVacio(r, false)).toBe(true);
    const html = renderToStaticMarkup(<Resumen r={r} vacio />);
    expect(html).toContain("Medimos tus costos desde el 20 nov 2026");
    expect(html).not.toContain("Cuánto debés");
  });
  it("sin ningún dato todavía, lo dice", () => {
    const html = renderToStaticMarkup(<Resumen r={resumen({ desde_cuando: null, avisos: [] })} vacio />);
    expect(html).toContain("Todavía no medimos ningún consumo");
  });
  it("no menciona nada que Novasis no deba mostrar", () => {
    const html = renderToStaticMarkup(<Resumen r={resumen()} vacio={false} />);
    expect(html).not.toMatch(/token|inferencia|payer|modelo|margen|tarifa/i);
  });
});

describe("TablaConversaciones", () => {
  const fila: FilaConversacion = {
    conversacion_id: "11111111-1111-4111-8111-111111111111",
    contacto: { nombre: "Ana Pérez", telefono: "+595981000000" },
    canal: "x", ultima: "2026-12-10T12:00:00Z", respuestas: 3, mensajes: 4, incluidas: 3, extra: 0, totales: [],
  };
  const consulta = { mes: "2026-12", q: "", pagina: 1, tamanio: 20, orden: "fecha", dir: "desc", habilidad: "" } as const;
  it("busca por GET (sin JavaScript), pagina con enlaces y enlaza al detalle", () => {
    const html = renderToStaticMarkup(<TablaConversaciones filas={[fila]} total={45} consulta={consulta} mesActual="2026-12" />);
    expect(html).toContain('method="get"');
    expect(html).toContain("/costos/11111111-1111-4111-8111-111111111111");
    expect(html).toContain("Página 1 de 3");
    expect(html).toContain("/costos?pagina=2#conversaciones");
    expect(html).toContain("Incluido en tu plan");
  });
  it("sin resultados de una búsqueda lo dice y ofrece limpiar", () => {
    const html = renderToStaticMarkup(<TablaConversaciones filas={[]} total={0} consulta={{ ...consulta, q: "zzz" }} mesActual="2026-12" />);
    expect(html).toContain("Ninguna conversación coincide");
    expect(html).toContain("Limpiar");
  });
});

describe("contactos sin teléfono en la lista de gastos", () => {
  const base: FilaConversacion = { conversacion_id: "22222222-2222-4222-8222-222222222222", contacto: { nombre: null, telefono: null, correo: "ana@ejemplo.com" }, canal: "x", ultima: "2026-12-10T12:00:00Z", respuestas: 1, mensajes: 1, incluidas: 1, extra: 0, totales: [] };
  const consulta = { mes: "2026-12", q: "", pagina: 1, tamanio: 20, orden: "fecha", dir: "desc", habilidad: "" } as const;
  it("muestra el correo cuando no hay teléfono", () => {
    const html = renderToStaticMarkup(<TablaConversaciones filas={[base]} total={1} consulta={consulta} mesActual="2026-12" />);
    expect(html).toContain("ana@ejemplo.com");
    expect(html).not.toContain("Sin nombre");
    expect(html).not.toContain("Meta no cobra");
  });
  it("de Instagram sin nombre: dice de dónde es y su usuario", () => {
    const fila = { ...base, canal_tipo: "INSTAGRAM", contacto: { nombre: null, telefono: null, correo: null, usuario_red: "rita.deco" } };
    const html = renderToStaticMarkup(<TablaConversaciones filas={[fila]} total={1} consulta={consulta} mesActual="2026-12" />);
    expect(html).toContain("Cliente de Instagram");
    expect(html).toContain("@rita.deco");
  });
  it("con Instagram o Messenger conectados dice que Meta no cobra esos mensajes", () => {
    const html = renderToStaticMarkup(<TablaConversaciones filas={[base]} total={1} consulta={consulta} mesActual="2026-12" redes={["Instagram", "Messenger"]} />);
    expect(html).toContain("Instagram y Messenger: Meta no cobra estos mensajes.");
  });
});

describe("Topes", () => {
  const topes = { al_agotar: "DERIVAR", tope_extra_empresa: 50, tope_clave_propia_usd: null, puede_extra: true, tope_extra_maximo: 100 } as const;
  it("muestra el máximo del plan y el tope actual", () => {
    const html = renderToStaticMarkup(<Topes topes={topes} conClavePropia={false} />);
    expect(html).toContain("Tu plan permite hasta 100");
    expect(html).toContain('value="50"');
    expect(html).toContain('value="extra"');
    expect(html).not.toContain("tope_clave_propia_usd");
  });
  it("el tope de la clave se muestra en es-PY, sin ceros finales", () => {
    const con = (v: string) => renderToStaticMarkup(<Topes topes={{ ...topes, tope_clave_propia_usd: v }} conClavePropia />);
    expect(con("25.0000")).toContain('value="25"');
    expect(con("25.5000")).toContain('value="25,50"');
    expect(con("25.0000")).not.toContain("25.0000");
  });
  it("sin permiso de extra no se ofrece, y con clave propia aparece su tope", () => {
    const html = renderToStaticMarkup(<Topes topes={{ ...topes, puede_extra: false, tope_extra_maximo: null }} conClavePropia />);
    expect(html).toContain("Tu plan no incluye respuestas extra");
    expect(html).not.toContain("tope_extra_empresa");
    expect(html).toContain("tope_clave_propia_usd");
    expect(html).toContain('value="clave"');
  });
});

describe("ClaveIa", () => {
  const sin = { usa_clave_propia: false, terminada_en: null, estado: null, motivo: null, probada_en: null } as const;
  it("el campo es de contraseña, sin autocompletar y sin valor", () => {
    const html = renderToStaticMarkup(<ClaveIa estado={sin} />);
    const campo = /<input[^>]*name="clave"[^>]*>/.exec(html)?.[0] ?? "";
    expect(campo).toContain('type="password"');
    expect(campo).toContain('autoComplete="off"');
    expect(campo).not.toMatch(/value=/);
    expect(html).not.toContain("Borrar la clave");
  });
  it("con clave muestra solo los últimos 4 y ofrece borrar con la consecuencia dicha", () => {
    const html = renderToStaticMarkup(<ClaveIa estado={{ usa_clave_propia: true, terminada_en: "cdef", estado: "ACTIVA", motivo: null, probada_en: "2026-12-14T10:00:00Z" }} />);
    expect(html).toContain("cdef");
    expect(html).toContain("Las respuestas vuelven a usar el plan de Novasis");
  });
  it("rechazada por falta de saldo lo explica", () => {
    const html = renderToStaticMarkup(<ClaveIa estado={{ usa_clave_propia: true, terminada_en: "cdef", estado: "RECHAZADA", motivo: "SIN_SALDO", probada_en: null }} />);
    expect(html).toContain("no tiene saldo");
  });
});
