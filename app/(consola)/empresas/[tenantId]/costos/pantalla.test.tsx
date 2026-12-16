import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../../costos-empresas/acciones", () => ({ guardarCondiciones: vi.fn(), guardarCuentaMeta: vi.fn(), completarSinDato: vi.fn(), borrarClavePropia: vi.fn() }));
vi.mock("next/link", () => ({ default: ({ children, ...p }: { children: React.ReactNode }) => <a {...p}>{children}</a> }));

import type { CondicionesHolding, DetalleCostosEmpresa } from "@/lib/costos-operador";
import { ClavePropia } from "./clave-propia";
import { Condiciones } from "./condiciones";
import { CuentaMeta } from "./cuenta-meta";
import { DetalleCostos } from "./detalle";

/** El `<input>` de ese nombre (y valor, si lo hay), con todos sus atributos: React no los escribe siempre en el mismo orden. */
const entrada = (h: string, name: string, value?: string) =>
  (h.match(/<input[^>]*>/g) ?? []).find((t) => t.includes(`name="${name}"`) && (value === undefined || t.includes(`value="${value}"`))) ?? "";

const usd = (importe: string | null, sin_dato = 0) => ({ importe, moneda: "USD", sin_dato });
const cond = (g: Partial<CondicionesHolding["guardadas"]> = {}, o: Partial<CondicionesHolding> = {}): CondicionesHolding => ({
  guardadas: {
    origen: "MANUAL", control: "REGISTROS", cupo_respuestas: 1000, precio_extra: "0.1000", moneda_extra: "USD", permite_extra: true, tope_extra_holding: 100, funciones: [],
    si_clave_falla: "DERIVAR", al_agotar: "DERIVAR", tope_extra_empresa: null, tope_clave_propia_usd: null, techo_inferencia_usd: "25.0000", erp_contratado: true, erp_verificado_en: null, ...g,
  },
  efectivas: { control: "REGISTROS", extra_habilitado: true, tope_extra: 100, contratado: true, erp_desactualizado: false },
  erp: { estado: "OK", plan: { contratado: true, cupo_respuestas: 800, precio_extra: "0.20", moneda: "USD", permite_extra: true, tope_extra: 50, funciones: null } },
  libro_habilitado: true,
  clave_propia: { guardada: false, estado: null, motivo: null },
  ...o,
});
const detalle = (o: Partial<DetalleCostosEmpresa> = {}): DetalleCostosEmpresa => ({
  mes: "2026-12", tenant_id: "t1", nombre: "Acme", costo: [usd("3.80", 2)], venta: [usd("4"), { importe: "9000", moneda: "PYG", sin_dato: 0 }], margen: null,
  por_pagador: [{ pagador: "PLAN", respuestas: 10, costo: [usd(null, 3)], venta: [] }],
  por_categoria: [{ categoria: "IA_BOT", pagador: "PLAN", eventos: 10, cantidad: "10", costo: [usd("1")], estimados: 2, habilidad_deducida: true }],
  por_modelo: [{ modelo: null, pagador: "PLAN", llamadas: 4, tokens_entrada: 1200, tokens_salida: 300, costo: [usd(null, 4)] }],
  estimados: 2, ...o,
});

describe("DetalleCostos", () => {
  it("margen nulo dice «Sin dato»; el costo parcial dice cuántos faltan; las monedas van aparte", () => {
    const h = renderToStaticMarkup(<DetalleCostos d={detalle()} />);
    expect(h).toMatch(/Margen<\/dt><dd[^>]*><span[^>]*>Sin dato/);
    expect(h).toContain("US$ 3,80 + 2 sin dato");
    expect(h).toContain("US$ 4,00 · Gs. 9.000");
  });
  it("marca lo estimado y la habilidad deducida, y un modelo sin nombre no inventa uno", () => {
    const h = renderToStaticMarkup(<DetalleCostos d={detalle()} />);
    expect(h).toContain("(estimado)");
    expect(h).toContain("Habilidad deducida");
    expect(h).toContain("2 estimados");
    expect(h).toContain("Sin modelo informado");
  });
  it("no usa las palabras que la empresa nunca ve en su pantalla (tokens, inferencia, payer)", () => {
    const h = renderToStaticMarkup(<DetalleCostos d={detalle()} />);
    expect(h).not.toMatch(/token|inferencia|payer/i);
  });
  it("sin movimientos lo dice en vez de mostrar tablas vacías", () => {
    const h = renderToStaticMarkup(<DetalleCostos d={detalle({ costo: [], venta: [], margen: null, por_pagador: [], por_categoria: [], por_modelo: [], estimados: 0 })} />);
    expect(h).toContain("No hay movimientos de costos");
    expect(h).not.toContain("<table");
  });
});

describe("Condiciones", () => {
  it("con origen manual muestra lo que informa el ERP para compararlo y deja editar el plan", () => {
    const h = renderToStaticMarkup(<Condiciones tenantId="t1" condiciones={cond()} />);
    expect(h).toContain("Lo que informa hoy el ERP");
    expect(h).toContain("cupo: 800");
    expect(entrada(h, "cupo_respuestas")).not.toMatch(/ disabled=""/);
  });
  it("con origen ERP el plan queda de solo lectura y se ven los valores del ERP", () => {
    const h = renderToStaticMarkup(<Condiciones tenantId="t1" condiciones={cond({ origen: "ERP" }, { erp: null })} />);
    expect(h).toContain("Lo que rige hoy, informado por el ERP");
    expect(entrada(h, "cupo_respuestas")).toMatch(/ disabled=""/);
  });
  it("con el libro apagado no ofrece pasar a él y dice por qué", () => {
    const h = renderToStaticMarkup(<Condiciones tenantId="t1" condiciones={cond({}, { libro_habilitado: false })} />);
    expect(entrada(h, "control", "LIBRO")).toMatch(/ disabled=""/);
    expect(h).toContain("está apagado en este servidor");
  });
  it("con clave propia guardada avisa que no se puede volver a solo registros", () => {
    const h = renderToStaticMarkup(<Condiciones tenantId="t1" condiciones={cond({ control: "LIBRO" }, { clave_propia: { guardada: true, estado: "ACTIVA", motivo: null } })} />);
    expect(h).toContain("no se puede volver a «Solo registros»");
  });
  it("el techo interno está a la vista, en dólares y marcado como interno", () => {
    const h = renderToStaticMarkup(<Condiciones tenantId="t1" condiciones={cond()} />);
    expect(h).toContain("Techo interno de gasto en IA");
    expect(entrada(h, "techo_inferencia_usd")).toContain('value="25"');
  });
  it("avisa si lo último que informó el ERP es viejo", () => {
    const c = cond();
    c.efectivas.erp_desactualizado = true;
    expect(renderToStaticMarkup(<Condiciones tenantId="t1" condiciones={c} />)).toContain("es viejo");
  });
});

describe("CuentaMeta", () => {
  const T = "22222222-2222-4222-8222-222222222222";
  it("precarga lo guardado y lo lleva como valor de partida oculto", () => {
    const h = renderToStaticMarkup(<CuentaMeta tenantId={T} canalId={T} identificador="+595" zonaGuardada="America/Sao_Paulo" monedaGuardada="BRL" />);
    expect(entrada(h, "zona_horaria", "America/Sao_Paulo")).not.toBe("");
    expect(entrada(h, "moneda", "BRL")).not.toBe("");
    expect(entrada(h, "zona_horaria_guardada", "America/Sao_Paulo")).not.toBe("");
    expect(entrada(h, "moneda_guardada", "BRL")).not.toBe("");
  });
  it("sin nada guardado arranca vacío y no avisa de ningún borrado", () => {
    const h = renderToStaticMarkup(<CuentaMeta tenantId={T} canalId={T} identificador="+595" zonaGuardada={null} monedaGuardada={null} />);
    expect(h).not.toMatch(/se borra/i);
  });
});

describe("ClavePropia (deuda 80)", () => {
  it("sin clave guardada no muestra nada", () => {
    expect(renderToStaticMarkup(<ClavePropia tenantId="t1" nombre="Acme" clave={{ guardada: false, estado: null, motivo: null }} />)).toBe("");
  });
  it("con clave guardada ofrece borrarla, con el estado y sin mostrar la clave", () => {
    const h = renderToStaticMarkup(<ClavePropia tenantId="t1" nombre="Acme" clave={{ guardada: true, estado: "RECHAZADA", motivo: "SIN_SALDO" }} />);
    expect(h).toContain("Clave propia de IA");
    expect(h).toContain("Borrar la clave propia");
    expect(h).toContain("rechazada por el proveedor");
    expect(h).toContain("sin saldo");
  });
});
