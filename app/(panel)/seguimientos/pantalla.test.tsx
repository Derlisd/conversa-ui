import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("./acciones", () => ({ guardarConfigAction: vi.fn(), reactivarMotivoAction: vi.fn(), cancelarSeguimientoAction: vi.fn(), registrarMarketingAction: vi.fn() }));

import { avisoDeCarrito, type ConfigSeguimiento } from "@/lib/seguimiento";
import { ConfigSeguimientoForm } from "./config";
import { CanalesYPlantillas, FranjaDelMes } from "./resumen";

/** El HTML sin los comentarios que React deja entre textos pegados. */
const html = (e: React.ReactElement) => renderToStaticMarkup(e).replace(/<!-- -->/g, "");
/** El `<input>` de ese nombre (y valor, si lo hay), con todos sus atributos. */
const entrada = (h: string, name: string, value?: string) => (h.match(/<input[^>]*>/g) ?? []).find((t) => t.includes(`name="${name}"`) && (value === undefined || t.includes(`value="${value}"`))) ?? "";

const config = (o: Partial<ConfigSeguimiento> = {}): ConfigSeguimiento => ({
  motivos: [
    { clave: "CARRITO", nombre: "Carrito sin terminar", activo: true, disponible: true, intentos_horas: [3, 22], pausado: null },
    { clave: "LO_PIENSA", nombre: "Lo está pensando", activo: false, disponible: true, intentos_horas: [3, 22], pausado: null },
  ],
  horario: null,
  horario_efectivo: { lun: [{ desde: "09:00", hasta: "20:00" }] },
  tope_por_contacto_7d: 2,
  canales: [{ canal_id: "c1", nombre: "+595 981 000 000", calidad: "YELLOW", plantillas: [{ clave: "carrito_marketing", estado: "PENDIENTE" }] }],
  costo_plantilla: { importe: "0.0625", moneda: "USD", sin_dato: 0 },
  ...o,
});

describe("canales y plantillas", () => {
  it("dice el costo de Meta y explica la calidad amarilla", () => {
    const h = html(<CanalesYPlantillas config={config()} />);
    expect(h).toContain("Fuera de las 24 h cada recordatorio es un mensaje de marketing que te cobra Meta (≈ US$ 0,06)");
    expect(h).toContain("Calidad del número: Regular");
    expect(h).toContain("solo dentro de las 24 horas");
    expect(h).toContain("En revisión de Meta");
  });
  it("costo nulo dice «Sin dato», nunca cero", () => {
    const h = html(<CanalesYPlantillas config={config({ costo_plantilla: null })} />);
    expect(h).toContain("te cobra Meta (Sin dato)");
    expect(h).not.toMatch(/US\$ 0/);
  });
  it("calidad roja avisa que no sale nada; sin dato no inventa", () => {
    const rojo = html(<CanalesYPlantillas config={config({ canales: [{ canal_id: "c", nombre: "x", calidad: "RED", plantillas: [] }] })} />);
    expect(rojo).toContain("no sale ningún recordatorio por este canal");
    expect(rojo).toContain("Todavía no hay plantillas");
    expect(html(<CanalesYPlantillas config={config({ canales: [{ canal_id: "c", nombre: "x", calidad: null, plantillas: [] }] })} />)).toContain("sin dato");
  });
  it("sin canales de Meta lo dice", () => {
    expect(html(<CanalesYPlantillas config={config({ canales: [] })} />)).toContain("No tenés canales de WhatsApp con Meta");
  });
});

describe("franja del mes", () => {
  it("muestra las seis cifras con el mes", () => {
    const h = html(<FranjaDelMes mes="2026-12" r={{ programados: 10, enviados: 8, respondieron: 3, compraron: 2, bajas: 1, sin_via: 0 }} />);
    expect(h).toContain("diciembre de 2026");
    for (const t of ["Programados", "Enviados", "Respondieron", "Compraron", "Bajas", "No enviados"]) expect(h).toContain(t);
  });
});

describe("configuración", () => {
  it("muestra las horas de cada motivo y el tope elegido", () => {
    const h = html(<ConfigSeguimientoForm config={config()} />);
    expect(entrada(h, "motivo_CARRITO_horas")).toContain('value="3, 22"');
    expect(entrada(h, "tope", "2")).toContain("checked");
    expect(entrada(h, "tope", "1")).not.toContain("checked");
    expect(h).toContain("Hoy rige: Lunes 09:00–20:00");
  });
  it("un motivo pausado muestra el aviso rojo con la causa y «Reactivar», y no se puede editar", () => {
    const pausado = config({ motivos: [{ clave: "CARRITO", nombre: "Carrito sin terminar", activo: true, disponible: true, intentos_horas: [3, 22], pausado: { desde: "2026-12-15T10:00:00Z", causa: "BAJAS" } }] });
    const h = html(<ConfigSeguimientoForm config={pausado} />);
    expect(h).toContain("está pausado");
    expect(h).toContain("pidieron no recibir más mensajes");
    expect(h).toContain("Reactivar");
    expect(h).not.toContain("motivo_CARRITO_editable");
    // Ni las horas: el campo deshabilitado no viaja y la acción lo leería como «borró las horas».
    expect(entrada(h, "motivo_CARRITO_horas_antes")).toBe("");
  });
  it("«Descuento sin usar» con Descuento especial apagado: deshabilitado, dice que lo requiere y no viaja en el formulario", () => {
    const motivo = { clave: "DESCUENTO_SIN_USAR", nombre: "Descuento aprobado sin usar", activo: true, disponible: true, intentos_horas: [3, 22], pausado: null };
    const apagado = html(<ConfigSeguimientoForm config={config({ motivos: [{ ...motivo, requiere: { habilidad: "descuento_especial", nombre: "Descuento especial" } }] })} />);
    expect(apagado).toContain("Requiere Descuento especial");
    expect(apagado).not.toContain("motivo_DESCUENTO_SIN_USAR_editable");
    expect(apagado).not.toContain('name="motivo_DESCUENTO_SIN_USAR_activo"');
    expect(entrada(apagado, "motivo_DESCUENTO_SIN_USAR_horas")).toContain("disabled");
    const interruptor = (apagado.match(/<button[^>]*>/g) ?? []).find((t) => t.includes('id="seg-motivo-DESCUENTO_SIN_USAR"')) ?? "";
    expect(interruptor).toContain("disabled");
    expect(interruptor).toContain('aria-checked="false"');
    const prendido = html(<ConfigSeguimientoForm config={config({ motivos: [{ ...motivo, requiere: null }] })} />);
    expect(prendido).not.toContain("Requiere Descuento especial");
    expect(prendido).toContain("motivo_DESCUENTO_SIN_USAR_editable");
  });
  it("un motivo que todavía no está disponible no se puede encender", () => {
    const h = html(<ConfigSeguimientoForm config={config({ motivos: [{ clave: "LO_PIENSA", nombre: "Lo está pensando", activo: false, disponible: false, intentos_horas: [3, 22], pausado: null }] })} />);
    expect(h).toContain("Todavía no está disponible");
    expect(h).not.toContain("motivo_LO_PIENSA_editable");
  });
});

describe("«Carrito sin cerrar» sin herramientas de carrito", () => {
  const bot = (herramientas: string[], disponible = true) => ({ herramientas, herramientas_disponibles: [{ nombre: "agregar_al_carrito", disponible }] });
  const pantalla = (b: Parameters<typeof avisoDeCarrito>[0], c = config()) => html(<ConfigSeguimientoForm config={c} avisoCarrito={avisoDeCarrito(b)} />);

  it("avisa si el bot no arma carritos, con qué hacer", () => {
    expect(pantalla(bot([]))).toContain("Prendé «Agregar al carrito»");
    expect(pantalla(bot(["agregar_al_carrito"], false))).toContain("ERP vinculado con la tienda a la venta");
  });
  it("con la herramienta, sin el dato o con el recordatorio apagado no avisa", () => {
    expect(pantalla(bot(["agregar_al_carrito"]))).not.toContain("Hoy no sale");
    expect(pantalla(null)).not.toContain("Hoy no sale");
    const apagado = config({ motivos: [{ clave: "CARRITO", nombre: "Carrito sin terminar", activo: false, disponible: true, intentos_horas: [3], pausado: null }] });
    expect(pantalla(bot([]), apagado)).not.toContain("Hoy no sale");
  });
});
