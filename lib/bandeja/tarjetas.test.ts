import { describe, expect, it, vi } from "vitest";
import { aTarjeta, TITULOS_TARJETA } from "./tarjetas";
import type { TarjetaPanel } from "./tipos";

const de = (tipo: TarjetaPanel, datos: unknown) => aTarjeta({ tipo, datos });
const F = "2026-12-20T15:30:00.000Z";

describe("aTarjeta", () => {
  it("cliente: chips de promociones, datos del registro con moneda y la ficha solo si es https", () => {
    const erp = {
      cliente: { id: "c", nombre: "Comercio de prueba", ruc_enmascarado: null, vendedor: null, ultima_compra: null, saldo: { saldo_pendiente: 200000, limite_credito: 5000000, moneda: "PYG" } },
      lead: null,
      pedidos: [{ codigo: "A1", fecha: F, estado: "LISTO_RETIRO", total: 1000, moneda: "PYG" }],
      oportunidades: [{ titulo: "Compra grande", etapa: "Cotizado", valor: null }],
      ficha_path: "/x",
    };
    const t = de("cliente", { contacto: {}, marketing: { consentimiento: "OTORGADO", baja_en: null }, erp, ficha_url: "https://ejemplo.com/f" })!;
    expect(t.chips).toEqual([{ texto: "Acepta promociones", tono: "ok" }]);
    expect(t.lineas.map((l) => l.texto)).toEqual(["Cliente registrado", "Saldo pendiente", "Límite de crédito", "Pedido A1 · 20 dic 2026 · Listo retiro", "Compra grande · Cotizado", "Abrir la ficha completa"]);
    expect(t.lineas[1].valor).toBe("Gs. 200.000");
    expect(t.lineas[2].valor).toBe("Gs. 5.000.000");
    expect(t.lineas[4].valor).toBeUndefined();
    expect(t.lineas.at(-1)!.href).toBe("https://ejemplo.com/f");
    const sinHttps = de("cliente", { marketing: null, erp, ficha_url: "javascript:alert(1)" })!;
    expect(sinHttps.lineas.some((l) => l.href)).toBe(false);
  });

  it("cliente sin registro ni marketing: no hay tarjeta", () => {
    expect(de("cliente", { contacto: {}, marketing: null, erp: null, ficha_url: null })).toBeNull();
  });

  it("una fecha sin hora es ese día, también en Asunción", () => {
    vi.stubEnv("TZ", "America/Asuncion");
    const erp = { cliente: { nombre: "Uno", ultima_compra: "2026-11-20", saldo: { saldo_pendiente: 0, limite_credito: null, moneda: "PYG" } }, lead: null, pedidos: [{ codigo: "A1", fecha: "2026-01-01", estado: "FACTURADO", total: 1, moneda: "PYG" }] };
    const lineas = de("cliente", { marketing: null, erp, ficha_url: null })!.lineas;
    expect(lineas.find((l) => l.texto === "Última compra")!.valor).toBe("20 nov 2026");
    expect(lineas.at(-1)!.texto).toContain("01 ene 2026");
    // Sin límite no se muestra, y un saldo en cero es un cero.
    expect(lineas.map((l) => l.texto)).not.toContain("Límite de crédito");
    expect(lineas.find((l) => l.texto === "Saldo pendiente")!.valor).toBe("Gs. 0");
    vi.unstubAllEnvs();
  });

  it("la baja de promociones manda sobre el consentimiento", () => {
    expect(de("cliente", { marketing: { consentimiento: "OTORGADO", baja_en: F }, erp: null })!.chips).toEqual([{ texto: "No quiere promociones", tono: "bad" }]);
  });

  it("carrito: total con su moneda, productos sin nombre y chips", () => {
    const t = de("carrito", { items: [{ id: "a", cantidad: 24, nombre: "Uno" }, { id: "b", cantidad: 1, nombre: null }], total: "1250000", moneda: "PYG", entrega_cargada: true, comprador_cargado: false, cant_cuotas: 3 })!;
    expect(t.total).toBe("Gs. 1.250.000");
    expect(t.lineas).toEqual([{ texto: "Uno", valor: "× 24" }, { texto: "Producto sin nombre", valor: "× 1" }]);
    expect(t.chips).toEqual([{ texto: "Entrega cargada", tono: "ok" }, { texto: "3 cuotas", tono: "info" }]);
    expect(de("carrito", { items: [{ id: "a", cantidad: 1, nombre: "Uno" }], total: null, moneda: null })!.total).toBeUndefined();
  });

  it("descuento: el estado con su tono", () => {
    expect(de("descuento", { estado: "PENDIENTE", porcentaje: 8, vence_en: null })!).toEqual({ estado: { texto: "Esperando aprobación", tono: "warn" }, lineas: [{ texto: "Descuento", valor: "8 %" }] });
    expect(de("descuento", { estado: "APROBADO", porcentaje: null, vence_en: F })!.estado!.tono).toBe("ok");
    expect(de("descuento", { estado: "RECHAZADO" })!.estado!.tono).toBe("bad");
  });

  it("pedidos, oportunidad, seguimientos, resúmenes y ruteo se cuentan en castellano", () => {
    expect(de("pedidos", { avisos: [{ codigo: "A1", evento: "EN_CAMINO", estado: "FUERA_DE_VENTANA", creado_en: F, enviado_en: null }] })!.lineas[0]).toEqual({ texto: "Pedido A1 · En camino · 20 dic 2026", valor: "Sin aviso: fuera de las 24 h" });
    expect(de("oportunidad", { hechos: [{ hecho: "ARMO_CARRITO", ocurrido_en: F }] })!.lineas[0]).toEqual({ texto: "Armó un carrito", valor: "20 dic 2026" });
    const s = de("seguimientos", { seguimientos: [{ id: "s1", motivo: "CARRITO", proximo_en: F, intentos_hechos: 1 }] })!;
    expect(s.lineas[0]).toMatchObject({ id: "s1", texto: "Carrito sin terminar", cancelable: true });
    expect(s.lineas[0].valor).toContain("20 dic 2026");
    const r = de("resumenes", { resumenes: [{ id: "r", resumen: "Consultó precios.", intencion: "COMPRA", resultado: "SIN_VENTA", proximo_paso: "Llamar", atendio: "BOT", creado_en: F }] })!;
    expect(r.lineas.map((l) => l.texto)).toEqual(["Consultó precios.", "Sin venta · Atendió el bot", "Próximo paso: Llamar"]);
    expect(r.lineas[0].valor).toBe("20 dic 2026");
    const ruteo = de("ruteo", { eventos: [{ tipo: "APLICADA", paso: "memoria", usuario_nombre: null, equipo_nombre: null, creado_en: F }, { tipo: "SLA_REASIGNA", paso: null, usuario_nombre: "Persona uno", equipo_nombre: "Equipo uno", creado_en: F }] })!;
    expect(ruteo.lineas.map((l) => l.texto)).toEqual(["Asignada", "Reasignada por demora · Persona uno · Equipo uno"]);
  });

  it.each([[true, "No sabemos si le llegó"], [false, "No se pudo avisar"], [undefined, "No se pudo avisar"]])("un aviso de pedido fallado con envio_incierto %s", (envio_incierto, valor) => {
    expect(de("pedidos", { avisos: [{ codigo: "A1", evento: "PAGADO", estado: "FALLIDO", creado_en: F, envio_incierto }] })!.lineas[0].valor).toBe(valor);
  });

  it("costo: sin importe no se muestra 0", () => {
    const t = de("costo", { costo: [{ importe: "0.0342", moneda: "USD", sin_dato: 1 }], venta: [{ importe: null, moneda: "USD", sin_dato: 2 }] })!;
    expect(t.lineas[0]).toEqual({ texto: "Pagado a proveedores", valor: "US$ 0,03 + 1 sin dato" });
    expect(t.lineas[1]).toEqual({ texto: "Se cobra como excedente", valor: "Sin dato" });
  });

  it("tipo desconocido, datos vacíos o tarjeta con error: nada", () => {
    expect(de("otra" as TarjetaPanel, {})).toBeNull();
    expect(de("pedidos", { avisos: [] })).toBeNull();
    expect(de("carrito", null)).toBeNull();
    expect(aTarjeta({ tipo: "carrito", error: "NO_DISPONIBLE" })).toBeNull();
  });

  it("cada tipo tiene su título", () => {
    expect(Object.values(TITULOS_TARJETA)).toEqual(["Cliente", "Carrito activo", "Descuento", "Pedidos", "Oportunidad", "Seguimientos programados", "Resúmenes anteriores", "Historial de ruteo", "Costo de la conversación"]);
  });
});
