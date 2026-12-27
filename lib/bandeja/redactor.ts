/**
 * Lo que se está escribiendo en cada conversación. Vive en memoria mientras la página está abierta (nunca en `localStorage`), fuera
 * de los componentes: cambiar de conversación no lo pierde y un envío que falla sabe a cuál devolverle el texto.
 */
import { useCallback, useEffect, useSyncExternalStore } from "react";
import type { Tono } from "@/components/ui/tonos";
import { formatearFecha, formatearHora } from "../formato";
import { olvidarDudas } from "./dudas";
import type { Aviso, Envio } from "./envio";
import { olvidarConLaPersona, usuarioActual } from "./persona";
import type { Reintento } from "./reintentos";
import type { CapacidadesCanal, DetalleConversacion, PersonaHilo, Ventana } from "./tipos";

export const TOPES = { texto: 4096, pie: 1024, nota: 4000, menciones: 20 } as const;

export type Borrador = {
  modo: "respuesta" | "nota";
  /** Para el cliente (o el pie del archivo). */
  texto: string;
  /** Para el equipo: otro campo, así un texto nunca cambia de destinatario. */
  nota: string;
  archivo: File | null;
  /** La `clave_cliente` de un envío que no terminó bien: repetirlo tal cual la reusa. */
  clave: string | null;
  /** Las personas elegidas con «@» en la nota. */
  menciones: PersonaHilo[];
};

/** La plantilla a medio completar. */
export type BorradorPlantilla = { nombre: string; idioma: string; variables: string[]; clave: string | null };

export type Entrada = {
  borrador: Borrador;
  plantilla: BorradorPlantilla | null;
  /** Lo que está saliendo: uno a la vez, así llegan en orden. */
  envio: Envio | null;
  aviso: Aviso | null;
  /** Los «Reintentar» de mensajes que fallaron, por el id del que falló. */
  reintentos?: Record<string, Reintento>;
  /** Lo que no pasó el control antes de salir (el largo, el tipo de archivo). */
  validacion?: string | null;
  /** Se registró pero falló sin que nadie tuviera la conversación a la vista: con quién era. Se ve en el hilo al abrirla. */
  falloEnHilo?: { nombre: string | null } | null;
  /** La API dijo que la ventana está cerrada con este como último mensaje del cliente; si escribe otro, deja de valer. */
  cerradaCon?: string | null;
  /** El mensaje del cliente cuya sugerencia ya se usó o se descartó: no vuelve sola. */
  sugerenciaVista?: string | null;
  /** Los datos sin comprobar de la sugerencia que se aceptó: valen mientras el texto siga siendo ese. */
  porRevisar?: { texto: string; datos: string[] } | null;
  /** Lo escrito empezó como una sugerencia de la IA. Hasta que se borra entero. */
  deIa?: boolean;
};

const VACIA: Entrada = { borrador: { modo: "respuesta", texto: "", nota: "", archivo: null, clave: null, menciones: [] }, plantilla: null, envio: null, aviso: null };

const entradas = new Map<string, Entrada>();
const oyentes = new Set<() => void>();

let version = 0;
const avisarCambio = () => {
  version++;
  oyentes.forEach((f) => f());
};

/** `llave`: la persona y la conversación. */
export const leerEntrada = (llave: string): Entrada => entradas.get(llave) ?? VACIA;

export function cambiarEntrada(llave: string, cambio: Partial<Entrada>): void {
  // Un envío de quien estaba antes puede terminar tarde: ya no es de esta pantalla.
  const usuario = usuarioActual();
  if (usuario && !llave.startsWith(`${usuario}:`)) return;
  entradas.set(llave, { ...leerEntrada(llave), ...cambio });
  avisarCambio();
}

/** Cambió lo que había fallado: ya no hay qué reintentar. Que venció la sesión sigue siendo cierto. */
const sinFallido = (a: Aviso | null): Aviso | null => (a?.sesion ? { ...a, fallido: undefined } : null);

export function cambiarPlantilla(llave: string, plantilla: BorradorPlantilla | null): void {
  const { aviso } = leerEntrada(llave);
  cambiarEntrada(llave, { plantilla, aviso: aviso?.fallido && aviso.fallido.contenido.clase !== "plantilla" ? aviso : sinFallido(aviso) });
}

export function cambiarBorrador(llave: string, p: Partial<Borrador>): void {
  const { borrador, aviso } = leerEntrada(llave);
  const cambia = (["texto", "archivo"] as const).some((k) => k in p && p[k] !== borrador[k]);
  const cambiaNota = "nota" in p && p.nota !== borrador.nota;
  const escribe = cambia || cambiaNota;
  const clase = aviso?.fallido?.contenido.clase;
  // Lo que falló se olvida solo si se cambia eso: escribir en otro campo no lo resuelve.
  const resuelve = clase === "nota" ? cambiaNota : clase === "plantilla" ? false : clase ? cambia : escribe;
  // Otro contenido es otro mensaje: con la clave vieja la API devolvería el anterior.
  const clave = "clave" in p ? p.clave! : cambia ? null : borrador.clave;
  cambiarEntrada(llave, { borrador: { ...borrador, ...p, clave }, aviso: resuelve ? sinFallido(aviso) : aviso, ...(escribe && { validacion: null }), ...(p.texto === "" && { deIa: false }) });
}

/** Todas las de una persona, por conversación. Cambian de identidad con cada cambio: se leen con `useVersionEntradas`. */
export const entradasDe = (yo: string): [conversacionId: string, Entrada][] =>
  [...entradas].filter(([llave]) => llave.startsWith(`${yo}:`)).map(([llave, e]) => [llave.slice(yo.length + 1), e]);

export const hayAlgoSinEnviar = () => [...entradas.values()].some(hayAlgo);
export function vaciarEntradas(): void {
  entradas.clear();
  olvidarDudas();
  avisarCambio();
}
olvidarConLaPersona(vaciarEntradas);

const suscribir = (f: () => void) => {
  oyentes.add(f);
  return () => {
    oyentes.delete(f);
  };
};

export function useEntrada(llave: string): Entrada {
  const leer = () => leerEntrada(llave);
  return useSyncExternalStore(suscribir, leer, leer);
}

const leerVersion = () => version;
/** Cambia con cualquier cambio de cualquier conversación. */
export const useVersionEntradas = (): number => useSyncExternalStore(suscribir, leerVersion, leerVersion);

export function useBorradores(llave: string): [Borrador, (p: Partial<Borrador>) => void] {
  const { borrador } = useEntrada(llave);
  return [borrador, useCallback((p) => cambiarBorrador(llave, p), [llave])];
}

const hayAlgo = ({ borrador: b, plantilla, envio }: Entrada) => Boolean(b.texto.trim() || b.nota.trim() || b.archivo || envio || plantilla?.variables.some((v) => v.trim()));

/** Quedó algo escrito, para el cliente o en una nota. */
export function hayTextoSinEnviar(llave: string): boolean {
  const { texto, nota, archivo } = leerEntrada(llave).borrador;
  return Boolean(texto.trim() || nota.trim() || archivo);
}

/** Cerrar o recargar la página con algo sin mandar pide confirmación: los borradores son solo de esta pestaña. */
export function useAvisoAlSalir(): void {
  useEffect(() => {
    const alSalir = (e: BeforeUnloadEvent) => {
      if (hayAlgoSinEnviar()) e.preventDefault();
    };
    window.addEventListener("beforeunload", alSalir);
    return () => window.removeEventListener("beforeunload", alSalir);
  }, []);
}

/** `crypto.randomUUID` solo existe en páginas seguras (https o localhost). */
export function nuevaClave(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const MB = 1024 * 1024;
const TIPO_POR_EXTENSION: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  txt: "text/plain",
};
const DOCUMENTOS = Object.values(TIPO_POR_EXTENSION).filter((t) => !t.startsWith("image/"));

export const tiposAdmitidos = (c: CapacidadesCanal) => [...c.imagenes_salientes, ...(c.documentos_salientes ?? [...DOCUMENTOS, ".docx", ".xlsx"])].join(",");

/** Hay sistemas que no dicen el tipo de un archivo (Office sin instalar): sale de la extensión. */
export function normalizarArchivo(f: File): File {
  const tipo = f.type ? undefined : TIPO_POR_EXTENSION[f.name.split(".").pop()!.toLowerCase()];
  return tipo ? new File([f], f.name, { type: tipo, lastModified: f.lastModified }) : f;
}

const NOMBRE_IMAGEN: Record<string, string> = { "image/jpeg": "JPG", "image/png": "PNG", "image/webp": "WebP", "image/gif": "GIF" };

/** Por qué no se puede mandar por ese canal, o `null`. La API vuelve a mirar todo. */
export function validarArchivo(f: File, c: CapacidadesCanal): string | null {
  if (!c.adjuntos) return "Este canal no admite archivos.";
  const tipo = f.type.split(";")[0].trim().toLowerCase();
  const esImagen = tipo.startsWith("image/");
  if (esImagen && !c.imagenes_salientes.includes(tipo)) {
    const admitidas = c.imagenes_salientes.map((t) => NOMBRE_IMAGEN[t] ?? t.replace("image/", ""));
    return `Este canal no admite ese formato de imagen${admitidas.length ? `: mandala en ${admitidas.join(" o ")}` : ""}.`;
  }
  if (!esImagen && c.documentos_salientes && !c.documentos_salientes.includes(tipo)) return "Este canal solo admite imágenes y archivos PDF.";
  if (!esImagen && !DOCUMENTOS.includes(tipo)) return "Ese tipo de archivo no se puede enviar. Se admiten imágenes, PDF, Word, Excel (docx y xlsx) y texto.";
  if (!f.size) return "El archivo está vacío.";
  if (esImagen && f.size > 5 * MB) return "La imagen supera el máximo de 5 MB.";
  return f.size > 16 * MB ? "El archivo supera el máximo de 16 MB." : null;
}

const direcciones = new WeakMap<File, string>();
/** Para ver el archivo sin subirlo. Una por archivo; se suelta con `soltarArchivo`. */
export function urlLocal(f: File): string | null {
  if (typeof URL.createObjectURL !== "function") return null;
  const url = direcciones.get(f) ?? URL.createObjectURL(f);
  direcciones.set(f, url);
  return url;
}
export function soltarArchivo(f: File): void {
  const url = direcciones.get(f);
  if (!url) return;
  direcciones.delete(f);
  URL.revokeObjectURL(url);
}

export type Token = { tipo: "rapida" | "mencion"; inicio: number; q: string };

/** «/algo» en una respuesta o «@alguien» en una nota, al inicio o tras un espacio y pegado al cursor. */
export function buscarToken(texto: string, cursor: number, modo: Borrador["modo"]): Token | null {
  const m = (modo === "respuesta" ? /(?:^|\s)\/([^\s/]{0,60})$/ : /(?:^|\s)@([^\s@]{0,60})$/).exec(texto.slice(0, cursor));
  return m ? { tipo: modo === "respuesta" ? "rapida" : "mencion", inicio: cursor - m[1].length - 1, q: m[1] } : null;
}

/**
 * De las personas elegidas, las que siguen nombradas en el texto. Primero los nombres más largos, así «@Ana María» no cuenta como
 * «@Ana». Si dos se llaman igual, tantas como veces aparece el nombre.
 */
export function mencionesEn(texto: string, elegidas: PersonaHilo[]): PersonaHilo[] {
  const porNombre = new Map<string, Map<string, PersonaHilo>>();
  for (const p of elegidas) porNombre.set(p.nombre, (porNombre.get(p.nombre) ?? new Map()).set(p.usuario_id, p));
  let resto = texto;
  return [...porNombre]
    .sort(([a], [b]) => b.length - a.length)
    .flatMap(([nombre, personas]) => {
      const escrito = new RegExp(`@${nombre.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "gu");
      const veces = resto.match(escrito)?.length ?? 0;
      resto = resto.replace(escrito, "\n");
      return [...personas.values()].slice(0, veces);
    });
}

/** ¿Se le puede escribir libremente? Lo decide la API: el reloj de acá solo sirve para la cuenta regresiva. */
export const ventanaAbierta = (v: Ventana): boolean => !v.aplica || v.abierta;

/** La API dijo que está cerrada, y el cliente no volvió a escribir. */
export const cerradaPorLaApi = ({ cerradaCon }: Entrada, ultimoEntrante: string | null): boolean => cerradaCon !== undefined && cerradaCon === ultimoEntrante;

/** ¿Tiene sentido ofrecer una respuesta de la IA? Con la ventana cerrada solo sirve una plantilla. */
export const sePuedeSugerir = ({ permisos, brief }: Pick<DetalleConversacion, "permisos" | "brief">, ventana: Ventana): boolean =>
  permisos.puede_responder && permisos.puede_escribir && brief?.estado !== "DESACTIVADO" && ventanaAbierta(ventana);

/** La cuenta llegó a cero y lo último que dijo la API es que estaba abierta: hay que volver a preguntarle. */
export const hayQueConsultarVentana = (v: Ventana, ahora: Date): boolean => v.aplica && v.abierta && v.vence_en !== null && Date.parse(v.vence_en) <= ahora.getTime();

/**
 * Quién le puede escribir: cualquiera (también la IA), solo una persona (Instagram y Messenger, pasadas las 24 h) o nadie.
 */
export function plazoDeRespuesta(v: Ventana, ahora: Date): "libre" | "persona" | "cerrada" {
  if (ventanaAbierta(v)) return "libre";
  return v.humana_hasta && Date.parse(v.humana_hasta) > ahora.getTime() ? "persona" : "cerrada";
}

/** `corto`: donde no entra la frase, al lado de un reloj. */
export function textoDeVentana(v: Ventana, ahora: Date): { texto: string; corto: string; tono: Tono } | null {
  if (!v.aplica) return null;
  const plazo = plazoDeRespuesta(v, ahora);
  if (plazo === "cerrada") return { texto: "Ventana cerrada", corto: "Cerrada", tono: "bad" };
  if (plazo === "persona") {
    const hasta = v.humana_hasta!;
    const dia = formatearFecha(hasta).slice(0, -5);
    return { texto: `Podés responder hasta el ${formatearFecha(hasta)} a las ${formatearHora(new Date(hasta))}`, corto: `Hasta el ${dia}`, tono: "warn" };
  }
  if (v.vence_en === null) return null;
  const minutos = Math.floor((Date.parse(v.vence_en) - ahora.getTime()) / 60_000);
  const [h, m] = [Math.floor(minutos / 60), minutos % 60];
  const cuanto = minutos < 1 ? "menos de 1 min" : [h && `${h} h`, m && `${m} min`].filter(Boolean).join(" ");
  return { texto: `Ventana de 24 h: ${minutos < 2 ? "queda" : "quedan"} ${cuanto}`, corto: minutos < 1 ? "< 1 min" : cuanto, tono: minutos < 120 ? "warn" : "neutro" };
}

/**
 * Entre dos lecturas, la que vence más tarde es la más nueva: cada mensaje del cliente corre la ventana y nada la acorta. Con el
 * mismo vencimiento, la que ya la da por cerrada.
 */
export function ventanaVigente(leida: Ventana | null, delDetalle: Ventana): Ventana {
  if (!leida) return delDetalle;
  if (!leida.aplica) return leida;
  const [a, b] = [leida, delDetalle].map((v) => (v.vence_en ? Date.parse(v.vence_en) : -Infinity));
  return b > a || (a === b && !delDetalle.abierta) ? delDetalle : leida;
}
