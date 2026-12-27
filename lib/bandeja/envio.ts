/**
 * Mandar algo desde el redactor. El texto sale del redactor en el momento y se ve en el hilo como «Enviando»; si la API lo rechaza,
 * vuelve al redactor con la misma `clave_cliente`, así repetirlo nunca lo duplica. Si no se sabe qué pasó (se cortó la conexión),
 * queda en el hilo como dudoso y no sale nada más hasta que la API diga qué pasó con esa clave (`dudas.ts`). Trabaja sobre la
 * conversación en la que se escribió, aunque la persona ya esté mirando otra. Uno a la vez por conversación.
 */
import { pedir } from "./cliente";
import { anotarDuda, comprobar, comprobarYa, dudasGuardadas, esIncierto, noLoConoce, seEstaComprobando, soltarDuda, type Comprobado, type Duda } from "./dudas";
import { ErrorBandeja, mensajeDeError } from "./errores";
import type { ItemConFecha } from "./hilo";
import { cambiarBorrador, cambiarEntrada, leerEntrada, nuevaClave, soltarArchivo, urlLocal } from "./redactor";
import { dejarReintentoEnDuda } from "./reintentos";
import type { EstadoMensaje, MensajeEnviado, MensajeHilo, NotaHilo, PersonaHilo } from "./tipos";

export type Contenido =
  | { clase: "texto"; texto: string }
  | { clase: "adjunto"; archivo: File; texto: string }
  | { clase: "plantilla"; nombre: string; idioma: string; variables: string[]; texto: string }
  | { clase: "nota"; texto: string; menciones: PersonaHilo[]; elegidas: PersonaHilo[] };

export type Envio = {
  llave: string;
  conversacionId: string;
  /** El cliente, para nombrarlo si se está mirando otra conversación. */
  nombre: string | null;
  /** Quién lo manda. */
  yo: string;
  contenido: Contenido;
  clave: string;
  vistoHasta: string | null;
  /** El último mensaje del cliente que se veía. */
  ultimoEntrante: string | null;
  fecha: string;
  /**
   * `confirmar`: otra persona respondió y hay que decidir. `fallo`: no salió y en el redactor ya había otro texto. `incierto`: no se
   * sabe si salió.
   */
  fase: "enviando" | "confirmar" | "fallo" | "incierto";
  /** Se mandó antes de recargar la página: el texto ya no está. */
  recuperado?: boolean;
  /** En duda y sin forma de aclararlo: se puede dejar de esperar. */
  descartable?: boolean;
  otro?: { nombre: string | null; haceS: number };
  /** Por qué falló. */
  motivo?: string;
  /** Salió: la lista quedó vieja. `null` en una nota. Se llama aunque ya se esté mirando otra conversación. */
  onEnviado(m: MensajeEnviado | null): void;
};

export type Aviso = {
  texto: string;
  reintentar?: boolean;
  sesion?: boolean;
  /** Se confirmó con la API que no salió. */
  comprobado?: boolean;
  /** Buena noticia: lo dudoso salió. */
  bueno?: boolean;
  /** No salió y el texto se perdió al recargar la página. */
  perdido?: boolean;
  /** Lo que no salió, tal cual: es lo único que manda «Reintentar». Está de vuelta en su campo. */
  fallido?: Envio;
};

export type Suceso = { tipo: "listo"; item: ItemConFecha } | { tipo: "fallo"; error: unknown } | { tipo: "releer" } | { tipo: "reintento"; /** El que había fallado. */ de: string; /** `null`: no salió. */ mensaje: MensajeEnviado | null; /** Respuesta directa a quien tocó el botón. */ recien: boolean };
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
/** ¿Alguien tiene esa conversación a la vista? */
export const seMira = (llave: string): boolean => escuchas.has(llave);
export const contar = (llave: string, s: Suceso): void => escuchas.get(llave)?.forEach((f) => f(s));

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
  const signal = AbortSignal.timeout(TOPE_MS[c.clase]);
  const ruta = `conversaciones/${conversacionId}`;
  if (c.clase === "nota") return pedir(`${ruta}/notas`, { metodo: "POST", signal, cuerpo: { texto: c.texto.trim(), menciones: c.menciones.map((p) => p.usuario_id), clave_cliente: clave } });
  const comun = { clave_cliente: clave, ...(vistoHasta && { visto_hasta: vistoHasta }), ...(confirmar && { confirmar }) };
  if (c.clase === "texto") return pedir(`${ruta}/mensajes`, { metodo: "POST", signal, cuerpo: { texto: c.texto.trim(), ...comun } });
  if (c.clase === "plantilla") return pedir(`${ruta}/plantilla`, { metodo: "POST", signal, cuerpo: { nombre: c.nombre, idioma: c.idioma, variables: c.variables, ...comun } });
  const cuerpo = new FormData();
  cuerpo.set("archivo", c.archivo, c.archivo.name);
  if (c.texto.trim()) cuerpo.set("pie", c.texto.trim());
  for (const [campo, valor] of Object.entries(comun)) cuerpo.set(campo, String(valor));
  return pedir(`${ruta}/adjuntos`, { metodo: "POST", signal, cuerpo });
}

/** Saca del redactor lo que se está por mandar. La plantilla queda a la vista (bloqueada) hasta que salga. */
function vaciar(llave: string, c: Contenido) {
  if (c.clase === "nota") cambiarBorrador(llave, { nota: "", menciones: [] });
  else if (c.clase !== "plantilla") cambiarBorrador(llave, { texto: "", archivo: null });
}

/** Devuelve lo que no salió a su lugar. Si ahí ya se escribió otra cosa no se toca: queda en el hilo, para reintentar o descartar. */
function devolver(e: Envio, aviso: Aviso | null, clave: string | null = e.clave) {
  const { llave, contenido: c } = e;
  soltarDuda(e.clave);
  const fallido: Envio = { ...e, clave: clave ?? nuevaClave(), fase: "fallo", otro: undefined, motivo: aviso?.comprobado ? "Ya lo comprobamos." : aviso?.texto };
  const { borrador: b, plantilla } = leerEntrada(llave);
  const libre = c.clase === "nota" ? !b.nota : c.clase === "plantilla" || (!b.texto && !b.archivo);
  if (!libre) return cambiarEntrada(llave, { envio: fallido, aviso: aviso?.sesion ? aviso : null });
  if (c.clase === "nota") cambiarBorrador(llave, { nota: c.texto, menciones: c.elegidas });
  else if (c.clase === "plantilla") cambiarEntrada(llave, { plantilla: plantilla && { ...plantilla, clave } });
  else cambiarBorrador(llave, { texto: c.texto, archivo: c.clase === "adjunto" ? c.archivo : null, clave });
  cambiarEntrada(llave, { envio: null, aviso: aviso && { ...aviso, fallido } });
}

function avisoDe(error: unknown): Aviso {
  const e = error instanceof ErrorBandeja ? error : null;
  if (e?.status === 401) return { texto: mensajeDeError(e), sesion: true, reintentar: true };
  if (e?.codigo === "BOT_RESPONDIENDO") return { texto: "El bot está terminando de responder. Probá en unos segundos.", reintentar: true };
  if (e?.codigo === "CLAVE_ANULADA") return { texto: "Tu envío anterior no salió. Podés volver a mandarlo.", reintentar: true };
  if (e?.codigo === "CLAVE_REPETIDA") return { texto: "No salió. Revisalo y volvé a enviarlo." };
  if (e?.codigo === "ENVIO_INCIERTO") return { texto: "Pudo haberle llegado al cliente: revisá la conversación antes de repetirlo." };
  if (e?.codigo === "CAMBIO_CONCURRENTE") return { texto: e.extra.asignado_nombre ? `Ahora la atiende ${e.extra.asignado_nombre}. Tu texto no salió.` : "La conversación cambió mientras escribías. Tu texto no salió." };
  return { texto: mensajeDeError(error), reintentar: e?.status === 429 || e?.codigo === "NO_SE_PUDO_COMPROBAR" };
}

/** Una conexión colgada no puede dejar la conversación en «Enviando…» para siempre. Un archivo tarda más en subir. */
const TOPE_MS = { texto: 45_000, plantilla: 45_000, nota: 45_000, adjunto: 180_000 } as const;

async function mandar(e: Envio, confirmar = false): Promise<void> {
  const { llave } = e;
  anotarDuda(dudaDe(e));
  cambiarEntrada(llave, { envio: { ...e, fase: "enviando", otro: undefined, motivo: undefined }, aviso: null, validacion: null });
  // Si se salió de la bandeja con el pedido en el aire, lo que conteste ya no es de esta pantalla.
  const sigue = () => leerEntrada(llave).envio?.clave === e.clave;
  let r: MensajeEnviado | NotaHilo;
  try {
    r = await pedirEnvio(e, confirmar);
  } catch (error) {
    if (!sigue()) return;
    const { codigo, extra } = error instanceof ErrorBandeja ? error : { codigo: null, extra: {} };
    if (esIncierto(error)) {
      dejarEnDuda(e);
    } else if (codigo === "OTRO_RESPONDIO") {
      soltarDuda(e.clave);
      cambiarEntrada(llave, { envio: { ...e, fase: "confirmar", otro: { nombre: extra.autor_nombre ?? null, haceS: extra.hace_s ?? 0 } } });
    } else {
      devolver(e, avisoDe(error), codigo === "CLAVE_REPETIDA" || codigo === "CLAVE_ANULADA" ? null : e.clave);
      if (codigo === "VENTANA_CERRADA") cambiarEntrada(llave, { cerradaCon: e.ultimoEntrante });
    }
    contar(llave, { tipo: "fallo", error });
    return;
  }
  if (!sigue()) return;
  terminar(e, "clase" in r ? r : itemDeEnvio(e, { id: r.id, estado: r.estado, fecha: r.fecha }));
}

function terminar(e: Envio, item: MensajeHilo | NotaHilo, aviso: Aviso | null = null) {
  const { llave, contenido } = e;
  soltarDuda(e.clave);
  const fallo = item.clase === "mensaje" && item.estado === "FALLIDO";
  // Primero al hilo y recién después se saca lo que decía «Enviando»: no parpadea.
  contar(llave, e.recuperado ? { tipo: "releer" } : { tipo: "listo", item });
  cambiarEntrada(llave, {
    envio: null,
    aviso: fallo ? null : aviso,
    ...(contenido.clase === "plantilla" && { plantilla: null }),
    ...(fallo && !seMira(llave) && { falloEnHilo: { nombre: e.nombre } }),
  });
  // Para entonces el hilo ya muestra el archivo que guardó la API.
  if (contenido.clase === "adjunto") setTimeout(() => soltarArchivo(contenido.archivo), 60_000);
  e.onEnviado(item.clase === "nota" ? null : { id: item.id, estado: item.estado, fecha: item.fecha, autor_usuario_id: e.yo });
}

const dudaDe = (e: Envio): Duda => ({ conversacionId: e.conversacionId, clave: e.clave, clase: e.contenido.clase === "nota" ? "nota" : "mensaje" });

function dejarEnDuda(e: Envio) {
  const { llave } = e;
  const nota = e.contenido.clase === "nota";
  cambiarEntrada(llave, { envio: { ...e, fase: "incierto" }, aviso: null });

  function alSaber(m: Comprobado | null) {
    if (m) {
      const item = itemDeEnvio(e, { id: m.id, estado: m.estado ?? "ENCOLADO", fecha: m.fecha });
      return terminar(e, item, { bueno: true, texto: nota ? "Ya lo comprobamos: la nota se guardó." : "Ya lo comprobamos: el mensaje salió." });
    }
    if (!e.recuperado) return devolver(e, { reintentar: true, comprobado: true, texto: nota ? "Ya lo comprobamos: la nota no se guardó." : "Ya lo comprobamos: el mensaje no salió." }, null);
    const texto = nota ? "La nota que escribiste antes de recargar la página no se guardó. Escribila de nuevo." : "El mensaje que mandaste antes de recargar la página no salió. Escribilo de nuevo.";
    cambiarEntrada(llave, { envio: null, aviso: { texto, perdido: true } });
  }

  comprobar(dudaDe(e), {
    onListo: alSaber,
    onSigue: (error) => cambiarEntrada(llave, { envio: { ...e, fase: "incierto", descartable: noLoConoce(error) }, aviso: error instanceof ErrorBandeja && error.status === 401 ? avisoDe(error) : null }),
  });
}

/** Al abrir la bandeja: lo que quedó en duda antes de recargar la página. El texto no se guardó; saber qué pasó, sí se puede. */
export function recuperarEnvios(yo: string, onEnviado: Envio["onEnviado"]): void {
  for (const { conversacionId, clave, clase, mensajeId } of dudasGuardadas()) {
    const llave = `${yo}:${conversacionId}`;
    const { envio, reintentos } = leerEntrada(llave);
    // No hubo recarga: sigue en memoria.
    if (seEstaComprobando(clave) || envio || (mensajeId && reintentos?.[mensajeId])) continue;
    const comun = { llave, conversacionId, yo, nombre: null, onEnviado };
    if (clase === "reintento") {
      if (mensajeId) dejarReintentoEnDuda({ ...comun, mensajeId }, clave);
      continue;
    }
    const contenido: Contenido = clase === "nota" ? { clase, texto: "", menciones: [], elegidas: [] } : { clase: "texto", texto: "" };
    dejarEnDuda({ ...comun, contenido, clave, vistoHasta: null, ultimoEntrante: null, fecha: new Date().toISOString(), fase: "incierto", recuperado: true });
  }
}

type DatosEnvio = Pick<Envio, "llave" | "conversacionId" | "nombre" | "yo" | "contenido" | "vistoHasta" | "ultimoEntrante" | "onEnviado"> & { clave: string | null };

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

/**
 * Manda exactamente lo que falló, esté en el hilo o de vuelta en su campo. Nunca lo que se está escribiendo. Lo que está en duda no
 * se repite: se pregunta ya qué pasó.
 */
export function reintentarEnvio(llave: string, ahora: Pick<Envio, "vistoHasta" | "ultimoEntrante">): void {
  const { envio, aviso } = leerEntrada(llave);
  if (envio) {
    if (envio.fase === "fallo") void mandar({ ...envio, ...ahora });
    else if (envio.fase === "incierto") comprobarYa(envio.clave);
    return;
  }
  const fallido = aviso?.fallido;
  if (!fallido) return cambiarEntrada(llave, { aviso: null });
  const e = { ...fallido, ...ahora };
  cambiarEntrada(llave, { envio: e });
  // Está en su campo sin cambios (si no, ya no sería el fallido): sale de ahí.
  vaciar(llave, e.contenido);
  void mandar(e);
}

/** Lo que está en duda no se descarta, salvo que la API no lo conozca. */
export const sePuedeDescartar = (e: Envio): boolean => e.fase !== "enviando" && (e.fase !== "incierto" || Boolean(e.descartable));

export function descartarEnvio(llave: string): void {
  const { envio } = leerEntrada(llave);
  if (!envio || !sePuedeDescartar(envio)) return;
  soltarDuda(envio.clave);
  if (envio.contenido.clase === "adjunto") soltarArchivo(envio.contenido.archivo);
  cambiarEntrada(llave, { envio: null, aviso: null });
}

/** «a Persona», o «al cliente» si no se sabe quién es. */
export const aQuien = (nombre: string | null): string => (nombre ? `a ${nombre}` : "al cliente");

/** Cómo está, en una frase, para esa conversación (o nombrando al cliente, desde otra). */
export function textoDeEnvio(e: Envio, conNombre = false): string {
  const { clase } = e.contenido;
  const que = clase === "nota" ? "tu nota" : clase === "plantilla" ? "la plantilla" : "tu mensaje";
  const cliente = e.nombre ?? "el cliente";
  const cual = conNombre ? `${que} ${clase === "nota" ? `sobre ${cliente}` : aQuien(e.nombre)}` : que;
  const mayus = cual[0].toUpperCase() + cual.slice(1);
  if (e.fase === "incierto") return `No sabemos si ${clase === "nota" ? "se guardó" : "salió"} ${cual}. Lo estamos comprobando.`;
  if (e.fase === "confirmar") return `${e.otro?.nombre ?? "Otra persona"} le respondió ${aQuien(e.nombre)}: falta que confirmes tu mensaje.`;
  if (e.fase === "fallo") return `${mayus} no ${clase === "nota" ? "se guardó" : "salió"}.`;
  return `${mayus} se está ${clase === "nota" ? "guardando" : "enviando"}.`;
}
