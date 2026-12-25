/**
 * Las tarjetas del panel del cliente: la API manda un objeto distinto por tipo y acá se vuelve texto. Puro. Una tarjeta sin nada
 * para decir da `null`.
 */
import { textoImporte } from "../../componentes/importe";
import { formatearFecha, formatearHora, formatearNumero } from "../formato";
import type { TarjetaLeida, TarjetaPanel } from "./tipos";

export type TonoTarjeta = "ok" | "warn" | "bad" | "info" | "neutro";
export type Chip = { texto: string; tono: TonoTarjeta };
export type LineaTarjeta = { id?: string; texto: string; valor?: string; cancelable?: boolean; href?: string };
export type DatosTarjeta = { estado?: Chip; total?: string; chips?: Chip[]; lineas: LineaTarjeta[] };

export const TITULOS_TARJETA: Record<TarjetaPanel, string> = {
  cliente: "Cliente",
  carrito: "Carrito activo",
  descuento: "Descuento",
  pedidos: "Pedidos",
  oportunidad: "Oportunidad",
  seguimientos: "Seguimientos programados",
  resumenes: "Resúmenes anteriores",
  ruteo: "Historial de ruteo",
  costo: "Costo de la conversación",
};

type Cliente = {
  marketing: { consentimiento: string | null; baja_en: string | null } | null;
  erp: {
    cliente: { nombre: string; ruc_enmascarado: string | null; vendedor: string | null; ultima_compra: string | null; saldo?: { saldo_pendiente: number; limite_credito: number | null; moneda: string } | null } | null;
    lead: { estado: string; vendedor: string | null } | null;
    pedidos?: { codigo: string; fecha: string; estado: string; total: number; moneda: string }[];
    oportunidades?: { titulo: string; etapa: string; valor: number | null }[] | null;
  } | null;
  ficha_url: string | null;
};
type Importe = { importe: string | number | null; moneda: string; sin_dato: number };
type Datos = {
  cliente: Cliente;
  carrito: { items: { cantidad: number; nombre: string | null }[]; total: string | null; moneda: string | null; entrega_cargada: boolean; comprador_cargado: boolean; cant_cuotas: number | null };
  descuento: { estado: string; porcentaje: number | null; vence_en: string | null };
  pedidos: { avisos: { codigo: string; evento: string; estado: string; creado_en: string; /** Falló, pero no se sabe si le llegó. Una API anterior no lo manda. */ envio_incierto?: boolean }[] };
  oportunidad: { hechos: { hecho: string; ocurrido_en: string }[] };
  seguimientos: { seguimientos: { id: string; motivo: string; proximo_en: string }[] };
  resumenes: { resumenes: { resumen: string; resultado: string | null; proximo_paso: string | null; atendio: string | null; creado_en: string }[] };
  ruteo: { eventos: { tipo: string; usuario_nombre: string | null; equipo_nombre: string | null; creado_en: string }[] };
  costo: { costo: Importe[]; venta: Importe[] };
};

/** Un valor que no se conoce todavía (algo nuevo de la API) se muestra legible, nunca como código. */
const legible = (v: string) => {
  const t = v.replaceAll("_", " ").toLocaleLowerCase("es");
  return t.charAt(0).toLocaleUpperCase("es") + t.slice(1);
};
const de = (textos: Record<string, string>, v: string) => textos[v] ?? legible(v);

/** La plata, como en el resto de la consola (`componentes/importe`). Sin moneda, solo la cifra. */
function dinero(monto: string | number, moneda: string | null): string {
  if (!moneda) return formatearNumero(Number(monto));
  const cero = moneda === "PYG" ? "Gs. 0" : moneda === "USD" ? "US$ 0,00" : `${moneda} 0,00`;
  return textoImporte({ importe: String(monto), moneda, sin_dato: 0 }, cero);
}

/** Una fecha sin hora es ese día: leída como medianoche UTC, en Asunción daría el anterior. */
const fecha = (iso: string) => formatearFecha(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T12:00:00Z` : iso);

const fechaYHora = (iso: string) => (Number.isNaN(Date.parse(iso)) ? "—" : `${formatearFecha(iso)}, ${formatearHora(new Date(iso))}`);

const DESCUENTO: Record<string, Chip> = {
  PENDIENTE: { texto: "Esperando aprobación", tono: "warn" },
  APROBADO: { texto: "Aprobado", tono: "ok" },
  RECHAZADO: { texto: "Rechazado", tono: "bad" },
  VENCIDO: { texto: "Vencido", tono: "neutro" },
  USADO: { texto: "Usado", tono: "info" },
};
const EVENTO_PEDIDO: Record<string, string> = { PAGADO: "Pagado", VENCIDO: "Vencido", PAGADO_TRAS_VENCER: "Pagado después de vencer", LISTO_RETIRO: "Listo para retirar", EN_CAMINO: "En camino", ENTREGADO: "Entregado", CANCELADO: "Cancelado" };
const AVISO_PEDIDO: Record<string, string> = {
  ENVIADO: "Avisado",
  PENDIENTE: "Por avisar",
  FUERA_DE_VENTANA: "Sin aviso: fuera de las 24 h",
  FALLIDO: "No se pudo avisar",
  ESPERANDO_PLANTILLA: "Esperando la plantilla",
  SIN_PLANTILLA: "Sin plantilla para avisar",
};
const HECHO: Record<string, string> = {
  CONSULTO_PRECIO: "Consultó precios",
  ARMO_CARRITO: "Armó un carrito",
  PIDIO_DESCUENTO: "Pidió un descuento",
  CONFIRMO_COMPRA: "Confirmó la compra",
  PAGO: "Pagó",
  SEGUIMIENTO_SIN_RESPUESTA: "No contestó el seguimiento",
  ASIGNADA: "Pasó a una persona",
};
const MOTIVO: Record<string, string> = { CARRITO: "Carrito sin terminar", LO_PIENSA: "Lo está pensando", DESCUENTO_SIN_USAR: "Descuento sin usar" };
const RESULTADO: Record<string, string> = { VENTA: "Venta", SIN_VENTA: "Sin venta", DERIVADA: "Pasó a una persona", PENDIENTE: "Quedó pendiente" };
const ATENDIO: Record<string, string> = { BOT: "Atendió el bot", HUMANO: "Atendió una persona", MIXTO: "Atendieron el bot y una persona" };
const RUTEO: Record<string, string> = {
  DECISION: "Se eligió quién atiende",
  APLICADA: "Asignada",
  FALLO_APLICAR: "No se pudo asignar",
  SLA_AVISO: "Aviso de demora",
  SLA_REASIGNA: "Reasignada por demora",
  MANUAL: "Cambiada a mano",
  RESPUESTA_AJENA: "Contestó otra persona",
  DUENIO_TARDIO: "Se conoció tarde quién lleva al cliente",
  ENLACE_DESCARTADO: "No se usó el enlace",
};

function cliente({ marketing, erp, ficha_url }: Cliente): DatosTarjeta {
  const chips: Chip[] = [];
  if (marketing?.baja_en) chips.push({ texto: "No quiere promociones", tono: "bad" });
  else if (marketing?.consentimiento === "OTORGADO") chips.push({ texto: "Acepta promociones", tono: "ok" });
  else if (marketing?.consentimiento === "REVOCADO") chips.push({ texto: "No acepta promociones", tono: "warn" });

  const lineas: LineaTarjeta[] = [];
  const dato = (texto: string, valor: string | null | undefined) => valor && lineas.push({ texto, valor });
  const c = erp?.cliente;
  if (c) {
    dato("Cliente registrado", c.nombre);
    dato("Documento", c.ruc_enmascarado);
    dato("Lo atiende", c.vendedor);
    dato("Última compra", c.ultima_compra && fecha(c.ultima_compra));
    if (c.saldo) {
      const { saldo_pendiente, limite_credito, moneda } = c.saldo;
      dato("Saldo pendiente", dinero(saldo_pendiente, moneda));
      dato("Límite de crédito", limite_credito === null ? null : dinero(limite_credito, moneda));
    }
  }
  if (erp?.lead) {
    dato("Interesado", legible(erp.lead.estado));
    if (!c) dato("Lo atiende", erp.lead.vendedor);
  }
  for (const p of erp?.pedidos ?? []) lineas.push({ texto: `Pedido ${p.codigo} · ${fecha(p.fecha)} · ${legible(p.estado)}`, valor: dinero(p.total, p.moneda) });
  for (const o of erp?.oportunidades ?? []) lineas.push({ texto: `${o.titulo} · ${o.etapa}`, ...(o.valor !== null && { valor: dinero(o.valor, null) }) });
  if (ficha_url?.startsWith("https://")) lineas.push({ texto: "Abrir la ficha completa", href: ficha_url });
  return { ...(chips.length && { chips }), lineas };
}

const importes = (texto: string, lista: Importe[]): LineaTarjeta[] => lista.map((i) => ({ texto, valor: textoImporte({ ...i, importe: i.importe === null ? null : String(i.importe) }) }));

const ARMADORES: { [K in TarjetaPanel]: (datos: Datos[K]) => DatosTarjeta } = {
  cliente,
  carrito: ({ items, total, moneda, entrega_cargada, comprador_cargado, cant_cuotas }) => {
    const chips: Chip[] = [];
    if (entrega_cargada) chips.push({ texto: "Entrega cargada", tono: "ok" });
    if (comprador_cargado) chips.push({ texto: "Datos de compra cargados", tono: "ok" });
    if (cant_cuotas && cant_cuotas > 1) chips.push({ texto: `${cant_cuotas} cuotas`, tono: "info" });
    return { ...(total !== null && { total: dinero(total, moneda) }), ...(chips.length && { chips }), lineas: items.map((i) => ({ texto: i.nombre ?? "Producto sin nombre", valor: `× ${i.cantidad}` })) };
  },
  descuento: ({ estado, porcentaje, vence_en }) => ({
    estado: DESCUENTO[estado] ?? { texto: legible(estado), tono: "neutro" },
    lineas: [...(porcentaje !== null && porcentaje !== undefined ? [{ texto: "Descuento", valor: `${porcentaje} %` }] : []), ...(vence_en ? [{ texto: "Vence", valor: fechaYHora(vence_en) }] : [])],
  }),
  pedidos: ({ avisos }) => ({ lineas: avisos.map((a) => ({ texto: `Pedido ${a.codigo} · ${de(EVENTO_PEDIDO, a.evento)} · ${formatearFecha(a.creado_en)}`, valor: a.envio_incierto === true ? "No sabemos si le llegó" : de(AVISO_PEDIDO, a.estado) })) }),
  oportunidad: ({ hechos }) => ({ lineas: hechos.map((h) => ({ texto: de(HECHO, h.hecho), valor: formatearFecha(h.ocurrido_en) })) }),
  seguimientos: ({ seguimientos }) => ({ lineas: seguimientos.map((s) => ({ id: s.id, texto: de(MOTIVO, s.motivo), valor: fechaYHora(s.proximo_en), cancelable: true })) }),
  resumenes: ({ resumenes }) => ({
    lineas: resumenes.flatMap((r) => [
      { texto: r.resumen, valor: formatearFecha(r.creado_en) },
      ...(r.resultado || r.atendio ? [{ texto: [r.resultado && de(RESULTADO, r.resultado), r.atendio && de(ATENDIO, r.atendio)].filter(Boolean).join(" · ") }] : []),
      ...(r.proximo_paso ? [{ texto: `Próximo paso: ${r.proximo_paso}` }] : []),
    ]),
  }),
  ruteo: ({ eventos }) => ({ lineas: eventos.map((e) => ({ texto: [de(RUTEO, e.tipo), e.usuario_nombre, e.equipo_nombre].filter(Boolean).join(" · "), valor: fechaYHora(e.creado_en) })) }),
  costo: ({ costo, venta }) => ({ lineas: [...importes("Pagado a proveedores", costo), ...importes("Se cobra como excedente", venta)] }),
};

export function aTarjeta(t: TarjetaLeida): DatosTarjeta | null {
  if ("error" in t || !t.datos || !Object.hasOwn(ARMADORES, t.tipo)) return null;
  const armada = (ARMADORES[t.tipo] as (datos: unknown) => DatosTarjeta)(t.datos);
  return armada.lineas.length || armada.chips?.length || armada.estado ? armada : null;
}
