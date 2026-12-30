/** Cómo se dice en el hilo cada evento y quién escribió cada mensaje. Puro. */
import { etiquetaHabilidad } from "../costos";
import { textoDeMotivo } from "./columnas";
import { formatearFecha, formatearHora } from "../formato";
import type { IdsPorClase, Nombres } from "./nombres";
import type { AutorMensaje, EventoHilo, MotivoDerivacion } from "./tipos";

const ELIMINADO = "(eliminado)";

const MOTIVOS: Record<MotivoDerivacion, string> = {
  PEDIDO_CLIENTE: "el cliente pidió hablar con una persona",
  NO_PUEDE_RESOLVER: "el bot no pudo resolverlo",
  FRUSTRACION: "el cliente estaba molesto",
  FUERA_DE_ALCANCE: "el tema no es del bot",
  TOPE_MENSAJES: "llegó al máximo de mensajes con el bot",
  TOPE_INFERENCIA: "llegó al tope de uso del bot",
  FALLA_MODELO: "el bot tuvo un problema",
  FALLA_ENVIO: "no se pudo enviar la respuesta del bot",
  TOMADA_POR_AGENTE: "la tomó una persona",
  DATO_NO_VERIFICADO: "había un dato sin verificar",
  CUPO_AGOTADO: "se agotaron las respuestas del plan",
  CLAVE_IA_RECHAZADA: "la clave de IA fue rechazada",
  FUERA_DEL_PLAN: "el plan no incluye al bot",
  COMPROBANTE_PAGO: "el cliente mandó un comprobante de pago",
};

const detalleDe = (e: EventoHilo) => (typeof e.detalle === "object" && e.detalle !== null ? e.detalle : {}) as Record<string, unknown>;
const texto = (v: unknown) => (typeof v === "string" && v ? v : null);
const lista = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === "string") : []);

/** Los ids de esos eventos que hay que cambiar por nombres. */
export function idsDeEventos(eventos: EventoHilo[]): Required<IdsPorClase> {
  const ids = { personas: new Set<string>(), equipos: new Set<string>(), resultados: new Set<string>(), etiquetas: new Set<string>() };
  for (const e of eventos) {
    const d = detalleDe(e);
    for (const v of [d.a, d.de]) if (texto(v)) ids.personas.add(v as string);
    if (texto(d.equipo_id)) ids.equipos.add(d.equipo_id as string);
    if (texto(d.resultado_id)) ids.resultados.add(d.resultado_id as string);
    for (const v of [...lista(d.agregadas), ...lista(d.quitadas)]) ids.etiquetas.add(v);
  }
  return { personas: [...ids.personas], equipos: [...ids.equipos], resultados: [...ids.resultados], etiquetas: [...ids.etiquetas] };
}

export function fraseDeEvento(e: EventoHilo, nombre: Nombres["nombre"]): string {
  const d = detalleDe(e);
  const quien = e.usuario ? e.usuario.nombre || ELIMINADO : null;
  const llamar = (clase: Parameters<Nombres["nombre"]>[0], id: string) => {
    const n = nombre(clase, id);
    return n === undefined ? "…" : (n ?? ELIMINADO);
  };
  const etiquetas = (ids: string[]) => `${ids.length === 1 ? "la etiqueta" : "las etiquetas"} ${ids.map((id) => llamar("etiquetas", id)).join(", ")}`;

  switch (e.tipo) {
    case "DERIVADA": {
      const motivo = MOTIVOS[d.motivo as MotivoDerivacion];
      return `El bot derivó la conversación${motivo ? ` · Motivo: ${motivo}` : ""}`;
    }
    case "ASIGNADA": {
      const persona = texto(d.a) && llamar("personas", d.a as string);
      const equipo = texto(d.equipo_id) && llamar("equipos", d.equipo_id as string);
      const destino = persona ? `a ${persona}${equipo ? ` (equipo ${equipo})` : ""}` : equipo ? `al equipo ${equipo}` : null;
      if (d.por === "baja_persona") return `${destino ? `Quedó asignada ${destino}` : "Quedó sin asignar"}: ${texto(d.de) ? llamar("personas", d.de as string) : "quien la atendía"} ya no está en la empresa`;
      if (!destino) return "Cambió la asignación de la conversación";
      return quien ? `${quien} asignó la conversación ${destino}` : `Asignación automática ${destino}`;
    }
    case "TOMADA":
      return `${quien ?? "Una persona"} tomó la conversación`;
    case "DEVUELTA_AL_BOT":
      return quien ? `${quien} devolvió la conversación al bot` : "La conversación volvió al bot";
    case "POSPUESTA": {
      const hasta = texto(d.hasta);
      const plazo = hasta ? ` hasta el ${formatearFecha(hasta).slice(0, -5)} a las ${formatearHora(new Date(hasta))}` : d.hasta_respuesta ? " hasta que el cliente conteste" : "";
      return `${quien ?? "Una persona"} pospuso la conversación${plazo}`;
    }
    case "REAPARECIO":
      if (d.por === "entrante") return "Volvió a la lista: escribió el cliente";
      if (d.por === "persona" && quien) return `${quien} la volvió a la lista`;
      return "Volvió a la lista: se cumplió el plazo";
    case "RESUELTA": {
      const resultado = texto(d.resultado_id) && llamar("resultados", d.resultado_id as string);
      return `${quien ? `${quien} resolvió la conversación` : "La conversación se resolvió"}${resultado ? ` · Resultado: ${resultado}` : ""}`;
    }
    case "REABIERTA":
      if (d.deshacer) return quien ? `${quien} deshizo el cierre` : "Se deshizo el cierre";
      return quien ? `${quien} reabrió la conversación` : "La conversación se reabrió";
    // Los nombres de las etapas vienen en el evento: valen aunque después se renombren o se borren.
    case "ETAPA_CAMBIADA": {
      const a = texto(d.a_nombre) ?? "otra etapa";
      const motivo = textoDeMotivo(texto(d.motivo));
      if (d.origen === "PERSONA") return `${quien ?? "Una persona"} la pasó a ${a}${motivo ? `: ${motivo}` : ""}`;
      return `Pasó a ${a}${motivo ? `: ${motivo.charAt(0).toLowerCase()}${motivo.slice(1)}` : ""}`;
    }
    case "ETIQUETADA": {
      const [agregadas, quitadas] = [lista(d.agregadas), lista(d.quitadas)];
      const partes = [agregadas.length > 0 && `agregó ${etiquetas(agregadas)}`, quitadas.length > 0 && `quitó ${etiquetas(quitadas)}`].filter(Boolean);
      return `${quien ?? "Una persona"} ${partes.join(" y ") || "cambió las etiquetas"}`;
    }
    default:
      return "Hubo un cambio en la conversación";
  }
}

export function autorVisible(a: AutorMensaje, yo: string): string {
  if (a.tipo === "cliente") return "Cliente";
  if (a.tipo === "bot") return "Bot";
  if (a.tipo === "persona") {
    if (!a.usuario_id) return "Una persona del equipo";
    return a.usuario_id === yo ? "Vos" : a.nombre || ELIMINADO;
  }
  const habilidad = a.habilidad ? etiquetaHabilidad(a.habilidad) : "Otra";
  return habilidad === "Otra" ? "Automático" : `Automático: ${habilidad}`;
}
