/**
 * Mandar algo desde el redactor. El texto sale del redactor en el momento y se ve en el hilo como «Enviando»; si no sale, vuelve al
 * redactor con la misma `clave_cliente`, así repetirlo nunca lo duplica. Trabaja sobre la conversación en la que se escribió,
 * aunque la persona ya esté mirando otra. Uno a la vez por conversación: llegan en el orden en que se escribieron.
 */
import { pedir } from "./cliente";
import { ErrorBandeja, mensajeDeError } from "./errores";
import type { ItemConFecha } from "./hilo";
import { cambiarBorrador, cambiarEntrada, leerEntrada, nuevaClave, soltarArchivo, urlLocal } from "./redactor";
import type { EstadoMensaje, MensajeEnviado, MensajeHilo, NotaHilo, PersonaHilo } from "./tipos";

export type Contenido =
  | { clase: "texto"; texto: string }
  | { clase: "adjunto"; archivo: File; texto: string }
  | { clase: "plantilla"; nombre: string; idioma: string; variables: string[]; texto: string }
  | { clase: "nota"; texto: string; menciones: PersonaHilo[]; elegidas: PersonaHilo[] };

export type Envio = {
  llave: string;
  conversacionId: string;
  /** Quién lo manda. */
  yo: string;
  contenido: Contenido;
  clave: string;
  vistoHasta: string | null;
  /** El último mensaje del cliente que se veía. */
  ultimoEntrante: string | null;
  fecha: string;
  /** `confirmar`: otra persona respondió y hay que decidir. `fallo`: no salió y en el redactor ya había otro texto. */
  fase: "enviando" | "confirmar" | "fallo";
  otro?: { nombre: string | null; haceS: number };
  /** Por qué falló. */
  motivo?: string;
  /** Salió: la lista quedó vieja. `null` en una nota. Se llama aunque ya se esté mirando otra conversación. */
  onEnviado(m: MensajeEnviado | null): void;
};

export type Aviso = { texto: string; reintentar?: boolean; sesion?: boolean; /** Lo que no salió era una nota (o no). */ nota?: boolean };

export type Suceso = { tipo: "listo"; item: ItemConFecha } | { tipo: "fallo"; error: unknown; nota: boolean };
const escuchas = new Map<string, Set<(s: Suceso) => void>>();

/** Lo que pasa con los envíos de esa conversación, para quien la tenga a la vista. */
export function escucharEnvios(llave: string, f: (s: Suceso) => void): () => void {
  const propias = escuchas.get(llave) ?? new Set();
  escuchas.set(llave, propias.add(f));
  return () => {
    propias.delete(f);
    if (!propias.size && escuchas.get(llave) === propias) escuchas.delete(llave);
  };
}
const contar = (llave: string, s: Suceso) => escuchas.get(llave)?.forEach((f) => f(s));

/** Cómo se ve en el hilo lo que está saliendo o acaba de salir. */
export function itemDeEnvio(e: Envio, m: { id: string; estado: EstadoMensaje; fecha: string } = { id: e.clave, estado: "ENCOLADO", fecha: e.fecha }): MensajeHilo | NotaHilo {
  const { contenido: c, conversacionId: conversacion_id, yo } = e;
  const texto = c.texto.trim();
  if (c.clase === "nota") return { clase: "nota", id: m.id, conversacion_id, fecha: m.fecha, texto, autor: { tipo: "persona", usuario_id: yo }, menciones: c.menciones };
  return {
    clase: "mensaje",
    ...m,
    conversacion_id,
    direccion: "SALIENTE",
    tipo: c.clase === "adjunto" ? "ADJUNTO" : "TEXTO",
    texto: texto || null,
    transcripcion: null,
    adjunto: c.clase === "adjunto" ? { mime: c.archivo.type, url: urlLocal(c.archivo) } : null,
    ubicacion: null,
    error_legible: null,
    plantilla: c.clase === "plantilla",
    autor: { tipo: "persona", usuario_id: yo },
  };
}

function pedirEnvio({ conversacionId, contenido: c, clave, vistoHasta }: Envio, confirmar: boolean): Promise<MensajeEnviado | NotaHilo> {
  const ruta = `conversaciones/${conversacionId}`;
  if (c.clase === "nota") return pedir(`${ruta}/notas`, { metodo: "POST", cuerpo: { texto: c.texto.trim(), menciones: c.menciones.map((p) => p.usuario_id) } });
  const comun = { clave_cliente: clave, ...(vistoHasta && { visto_hasta: vistoHasta }), ...(confirmar && { confirmar }) };
  if (c.clase === "texto") return pedir(`${ruta}/mensajes`, { metodo: "POST", cuerpo: { texto: c.texto.trim(), ...comun } });
  if (c.clase === "plantilla") return pedir(`${ruta}/plantilla`, { metodo: "POST", cuerpo: { nombre: c.nombre, idioma: c.idioma, variables: c.variables, ...comun } });
  const cuerpo = new FormData();
  cuerpo.set("archivo", c.archivo, c.archivo.name);
  if (c.texto.trim()) cuerpo.set("pie", c.texto.trim());
  for (const [campo, valor] of Object.entries(comun)) cuerpo.set(campo, String(valor));
  return pedir(`${ruta}/adjuntos`, { metodo: "POST", cuerpo });
}

/** Saca del redactor lo que se está por mandar. La plantilla queda a la vista (bloqueada) hasta que salga. */
function vaciar(llave: string, c: Contenido) {
  if (c.clase === "nota") cambiarBorrador(llave, { nota: "", menciones: [] });
  else if (c.clase !== "plantilla") cambiarBorrador(llave, { texto: "", archivo: null });
}

/** Devuelve lo que no salió a su lugar. Si ahí ya se escribió otra cosa no se toca: queda en el hilo, para reintentar o descartar. */
function devolver(e: Envio, aviso: Aviso | null, clave: string | null = e.clave) {
  const { llave, contenido: c } = e;
  const { borrador: b, plantilla } = leerEntrada(llave);
  const libre = c.clase === "nota" ? !b.nota : c.clase === "plantilla" || (!b.texto && !b.archivo);
  if (!libre) return cambiarEntrada(llave, { envio: { ...e, clave: clave ?? nuevaClave(), fase: "fallo", otro: undefined, motivo: aviso?.texto }, aviso: aviso?.sesion ? aviso : null });
  if (c.clase === "nota") cambiarBorrador(llave, { nota: c.texto, menciones: c.elegidas });
  else if (c.clase === "plantilla") cambiarEntrada(llave, { plantilla: plantilla && { ...plantilla, clave } });
  else cambiarBorrador(llave, { texto: c.texto, archivo: c.clase === "adjunto" ? c.archivo : null, clave });
  cambiarEntrada(llave, { envio: null, aviso });
}

/** Sin respuesta (o con la de un intermediario) no se sabe si la API llegó a hacerlo. */
const incierto = (e: unknown) => !(e instanceof ErrorBandeja) || e.status === 0 || e.status === 502 || e.status === 504;

function avisoDe(error: unknown, nota: boolean): Aviso {
  const e = error instanceof ErrorBandeja ? error : null;
  if (e?.status === 401) return { texto: mensajeDeError(e), sesion: true, reintentar: true };
  // Una nota no lleva clave: repetirla a ciegas podría dejarla dos veces.
  if (nota && incierto(error)) return { texto: "Se cortó la conexión y no sabemos si la nota se guardó: fijate en el hilo antes de guardarla de nuevo." };
  if (e?.codigo === "BOT_RESPONDIENDO") return { texto: "El bot está terminando de responder. Probá en unos segundos.", reintentar: true };
  if (e?.codigo === "CLAVE_REPETIDA") return { texto: "No salió. Revisalo y volvé a enviarlo." };
  if (e?.codigo === "CAMBIO_CONCURRENTE") return { texto: e.extra.asignado_nombre ? `Ahora la atiende ${e.extra.asignado_nombre}. Tu texto no salió.` : "La conversación cambió mientras escribías. Tu texto no salió." };
  return { texto: mensajeDeError(error), reintentar: incierto(error) || e?.status === 429 || e?.status === 500 || e?.status === 503 };
}

async function mandar(e: Envio, confirmar = false): Promise<void> {
  const { llave, contenido } = e;
  const nota = contenido.clase === "nota";
  cambiarEntrada(llave, { envio: { ...e, fase: "enviando", otro: undefined, motivo: undefined }, aviso: null });
  let r: MensajeEnviado | NotaHilo;
  try {
    r = await pedirEnvio(e, confirmar);
  } catch (error) {
    const codigo = error instanceof ErrorBandeja ? error.codigo : null;
    if (codigo === "OTRO_RESPONDIO") {
      const { autor_nombre, hace_s } = (error as ErrorBandeja).extra;
      cambiarEntrada(llave, { envio: { ...e, fase: "confirmar", otro: { nombre: autor_nombre ?? null, haceS: hace_s ?? 0 } } });
    } else {
      devolver(e, { ...avisoDe(error, nota), nota }, codigo === "CLAVE_REPETIDA" ? null : e.clave);
      if (codigo === "VENTANA_CERRADA") cambiarEntrada(llave, { cerradaCon: e.ultimoEntrante });
    }
    contar(llave, { tipo: "fallo", error, nota });
    return;
  }
  // Primero al hilo y recién después se saca lo que decía «Enviando»: no parpadea.
  contar(llave, { tipo: "listo", item: "clase" in r ? r : itemDeEnvio(e, { id: r.id, estado: r.estado, fecha: r.fecha }) });
  cambiarEntrada(llave, { envio: null, ...(contenido.clase === "plantilla" && { plantilla: null }) });
  // Para entonces el hilo ya muestra el archivo que guardó la API.
  if (contenido.clase === "adjunto") setTimeout(() => soltarArchivo(contenido.archivo), 60_000);
  e.onEnviado("clase" in r ? null : r);
}

type DatosEnvio = Pick<Envio, "llave" | "conversacionId" | "yo" | "contenido" | "vistoHasta" | "ultimoEntrante" | "onEnviado"> & { clave: string | null };

/** Falso si ya hay algo saliendo (el segundo Enter) o esperando una decisión. */
export function enviar(d: DatosEnvio): boolean {
  if (leerEntrada(d.llave).envio) return false;
  const e: Envio = { ...d, clave: d.clave ?? nuevaClave(), fecha: new Date().toISOString(), fase: "enviando" };
  // Antes de vaciar: si no, entre un cambio y el otro otro Enter lo encontraría libre.
  cambiarEntrada(d.llave, { envio: e });
  vaciar(d.llave, d.contenido);
  void mandar(e);
  return true;
}

/** «Enviar igual», aunque otra persona haya respondido: el mismo mensaje, con la misma clave. */
export function confirmarEnvio(llave: string): void {
  const { envio } = leerEntrada(llave);
  if (envio?.fase === "confirmar") void mandar(envio, true);
}
export function cancelarEnvio(llave: string): void {
  const { envio } = leerEntrada(llave);
  if (envio?.fase === "confirmar") devolver(envio, null);
}
/** Lo que falló y quedó en el hilo. */
export function reintentarEnvio(llave: string, vistoHasta: string | null): void {
  const { envio } = leerEntrada(llave);
  if (envio?.fase === "fallo") void mandar({ ...envio, vistoHasta });
}
export function descartarEnvio(llave: string): void {
  if (leerEntrada(llave).envio?.fase === "fallo") cambiarEntrada(llave, { envio: null, aviso: null });
}
