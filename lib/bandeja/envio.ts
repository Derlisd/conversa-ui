/**
 * Mandar algo desde el redactor. El texto sale del redactor en el momento y se ve en el hilo como «Enviando»; si la API lo rechaza,
 * vuelve al redactor con la misma `clave_cliente`, así repetirlo nunca lo duplica. Si no se sabe qué pasó (se cortó la conexión),
 * queda en el hilo como dudoso y no sale nada más hasta saberlo: por el hilo, o repitiendo la misma clave. Trabaja sobre la
 * conversación en la que se escribió, aunque la persona ya esté mirando otra. Uno a la vez por conversación.
 */
import { pedir } from "./cliente";
import { ErrorBandeja, mensajeDeError } from "./errores";
import type { ItemConFecha } from "./hilo";
import { cambiarBorrador, cambiarEntrada, leerEntrada, nuevaClave, soltarArchivo, urlLocal } from "./redactor";
import { aHoraDelServidor } from "./reloj";
import type { EstadoMensaje, ItemHilo, MensajeEnviado, MensajeHilo, NotaHilo, PersonaHilo } from "./tipos";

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
  /** Cuándo se empezó a mandar por primera vez (reloj de esta computadora). */
  inicio: number;
  /**
   * `confirmar`: otra persona respondió y hay que decidir. `fallo`: no salió y en el redactor ya había otro texto. `incierto`: no se
   * sabe si salió.
   */
  fase: "enviando" | "confirmar" | "fallo" | "incierto";
  /** El último intento del que no se supo el resultado. Sigue hasta que algo lo aclare. */
  dudosoDesde?: number;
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
  /** Se confirmó que no salió leyendo el hilo. */
  comprobado?: boolean;
  /** Buena noticia: lo dudoso salió. */
  bueno?: boolean;
  /** Lo que no salió, tal cual: es lo único que manda «Reintentar». Está de vuelta en su campo. */
  fallido?: Envio;
};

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
  const signal = AbortSignal.timeout(TOPE_MS[c.clase]);
  const ruta = `conversaciones/${conversacionId}`;
  if (c.clase === "nota") return pedir(`${ruta}/notas`, { metodo: "POST", signal, cuerpo: { texto: c.texto.trim(), menciones: c.menciones.map((p) => p.usuario_id) } });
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
  const fallido: Envio = { ...e, clave: clave ?? nuevaClave(), fase: "fallo", otro: undefined, dudosoDesde: undefined, motivo: aviso?.comprobado ? "Ya lo comprobamos en el hilo." : aviso?.texto };
  const { borrador: b, plantilla } = leerEntrada(llave);
  const libre = c.clase === "nota" ? !b.nota : c.clase === "plantilla" || (!b.texto && !b.archivo);
  if (!libre) return cambiarEntrada(llave, { envio: fallido, aviso: aviso?.sesion ? aviso : null });
  if (c.clase === "nota") cambiarBorrador(llave, { nota: c.texto, menciones: c.elegidas });
  else if (c.clase === "plantilla") cambiarEntrada(llave, { plantilla: plantilla && { ...plantilla, clave } });
  else cambiarBorrador(llave, { texto: c.texto, archivo: c.clase === "adjunto" ? c.archivo : null, clave });
  cambiarEntrada(llave, { envio: null, aviso: aviso && { ...aviso, fallido } });
}

/** Sin respuesta (o con un error que no es una decisión de la API) no se sabe si llegó a hacerlo. */
const incierto = (e: unknown) => !(e instanceof ErrorBandeja) || e.status === 0 || (e.status >= 500 && !e.codigo);
/** Estos rechazos son de antes de buscar la clave: no aclaran qué pasó con el intento anterior. */
const noAclara = (e: unknown) => incierto(e) || [401, 429].includes((e as ErrorBandeja).status);

function avisoDe(error: unknown): Aviso {
  const e = error instanceof ErrorBandeja ? error : null;
  if (e?.status === 401) return { texto: mensajeDeError(e), sesion: true, reintentar: true };
  if (e?.codigo === "BOT_RESPONDIENDO") return { texto: "El bot está terminando de responder. Probá en unos segundos.", reintentar: true };
  if (e?.codigo === "CLAVE_REPETIDA") return { texto: "No salió. Revisalo y volvé a enviarlo." };
  if (e?.codigo === "CAMBIO_CONCURRENTE") return { texto: e.extra.asignado_nombre ? `Ahora la atiende ${e.extra.asignado_nombre}. Tu texto no salió.` : "La conversación cambió mientras escribías. Tu texto no salió." };
  return { texto: mensajeDeError(error), reintentar: e?.status === 429 || (e?.status ?? 0) >= 500 };
}

/** Una conexión colgada no puede dejar la conversación en «Enviando…» para siempre. Un archivo tarda más en subir. */
const TOPE_MS = { texto: 45_000, plantilla: 45_000, nota: 45_000, adjunto: 180_000 } as const;

async function mandar(e: Envio, confirmar = false): Promise<void> {
  const { llave } = e;
  const nota = e.contenido.clase === "nota";
  cambiarEntrada(llave, { envio: { ...e, fase: "enviando", otro: undefined, motivo: undefined }, aviso: null, validacion: null });
  let r: MensajeEnviado | NotaHilo;
  try {
    r = await pedirEnvio(e, confirmar);
  } catch (error) {
    const { status, codigo, extra } = error instanceof ErrorBandeja ? error : { status: 0, codigo: null, extra: {} };
    if (incierto(error) || (e.dudosoDesde !== undefined && noAclara(error))) {
      cambiarEntrada(llave, { envio: { ...e, fase: "incierto", dudosoDesde: incierto(error) ? Date.now() : e.dudosoDesde }, aviso: status === 401 ? avisoDe(error) : null });
      comprobarLuego(llave);
    } else if (codigo === "OTRO_RESPONDIO") {
      cambiarEntrada(llave, { envio: { ...e, fase: "confirmar", dudosoDesde: undefined, otro: { nombre: extra.autor_nombre ?? null, haceS: extra.hace_s ?? 0 } } });
    } else {
      devolver(e, avisoDe(error), codigo === "CLAVE_REPETIDA" ? null : e.clave);
      if (codigo === "VENTANA_CERRADA") cambiarEntrada(llave, { cerradaCon: e.ultimoEntrante });
    }
    contar(llave, { tipo: "fallo", error, nota });
    return;
  }
  terminar(e, "clase" in r ? r : itemDeEnvio(e, { id: r.id, estado: r.estado, fecha: r.fecha }));
}

/** Los mensajes que ya se sabe de qué envío son: ninguno aclara el resultado de otro con el mismo texto. */
const conocidos = new Set<string>();

function terminar(e: Envio, item: MensajeHilo | NotaHilo, aviso: Aviso | null = null) {
  const { llave, contenido } = e;
  conocidos.add(item.id);
  const fallo = item.clase === "mensaje" && item.estado === "FALLIDO";
  // Primero al hilo y recién después se saca lo que decía «Enviando»: no parpadea.
  contar(llave, { tipo: "listo", item });
  cambiarEntrada(llave, {
    envio: null,
    aviso: fallo ? null : aviso,
    ...(contenido.clase === "plantilla" && { plantilla: null }),
    ...(fallo && !escuchas.has(llave) && { falloEnHilo: { nombre: e.nombre } }),
  });
  // Para entonces el hilo ya muestra el archivo que guardó la API.
  if (contenido.clase === "adjunto") setTimeout(() => soltarArchivo(contenido.archivo), 60_000);
  e.onEnviado(item.clase === "nota" ? null : { id: item.id, estado: item.estado, fecha: item.fecha, autor_usuario_id: e.yo });
}

/** Cuánto esperar entre una lectura del hilo y la siguiente; después, cada medio minuto. */
const ESPERAS_MS = [0, 3_000, 7_000, 11_000];
/** El pedido cortado puede seguir corriendo en la API: que no esté en el hilo recién cuenta pasado este tiempo. */
const CERTEZA_MS = 20_000;
/** Entre la hora con que se guarda y la de acá, ya corregida. */
const MARGEN_MS = 5_000;

const relojes = new Map<string, ReturnType<typeof setTimeout>>();
let atentoALaRed = false;

function comprobarLuego(llave: string, vez = 0) {
  if (!atentoALaRed && typeof window !== "undefined") {
    atentoALaRed = true;
    window.addEventListener("online", () => [...relojes.keys()].forEach((k) => comprobarLuego(k)));
  }
  clearTimeout(relojes.get(llave));
  relojes.set(
    llave,
    setTimeout(() => {
      relojes.delete(llave);
      void comprobar(llave, vez);
    }, ESPERAS_MS[vez] ?? 30_000),
  );
}

function esEste(e: Envio, i: ItemHilo): i is MensajeHilo | NotaHilo {
  const { contenido: c } = e;
  if (i.clase !== "mensaje" && i.clase !== "nota") return false;
  if (conocidos.has(i.id) || i.conversacion_id !== e.conversacionId || i.autor.tipo !== "persona" || i.autor.usuario_id !== e.yo) return false;
  if ((i.texto ?? "").trim() !== c.texto.trim() || Date.parse(i.fecha) < aHoraDelServidor(e.inicio) - MARGEN_MS) return false;
  if (i.clase === "nota") return c.clase === "nota";
  return c.clase !== "nota" && i.direccion === "SALIENTE" && i.plantilla === (c.clase === "plantilla") && (i.tipo === "ADJUNTO") === (c.clase === "adjunto");
}

/** Lee el hilo para saber si lo dudoso quedó registrado. */
async function comprobar(llave: string, vez: number): Promise<void> {
  const dudoso = () => {
    const { envio } = leerEntrada(llave);
    return envio?.fase === "incierto" ? envio : null;
  };
  const e = dudoso();
  if (!e) return;
  const desde = Date.now();
  let items: ItemHilo[];
  try {
    ({ items } = await pedir<{ items: ItemHilo[] }>(`conversaciones/${e.conversacionId}/hilo`));
  } catch (error) {
    if (dudoso()?.clave !== e.clave) return;
    if (error instanceof ErrorBandeja && error.status === 401) cambiarEntrada(llave, { aviso: avisoDe(error) });
    return comprobarLuego(llave, vez + 1);
  }
  const vigente = dudoso();
  if (vigente?.clave !== e.clave) return;
  const nota = e.contenido.clase === "nota";
  const item = items.find((i) => esEste(e, i));
  if (item) return terminar(vigente, item as MensajeHilo | NotaHilo, { bueno: true, texto: nota ? "Ya lo comprobamos: la nota se guardó." : "Ya lo comprobamos: el mensaje salió." });
  if (desde - vigente.dudosoDesde! >= CERTEZA_MS) return devolver(vigente, { reintentar: true, comprobado: true, texto: nota ? "Ya lo comprobamos: la nota no se guardó." : "Ya lo comprobamos: el mensaje no salió." });
  if (leerEntrada(llave).aviso?.sesion) cambiarEntrada(llave, { aviso: null });
  comprobarLuego(llave, vez + 1);
}

type DatosEnvio = Pick<Envio, "llave" | "conversacionId" | "nombre" | "yo" | "contenido" | "vistoHasta" | "ultimoEntrante" | "onEnviado"> & { clave: string | null };

/** Falso si ya hay algo saliendo (el segundo Enter) o esperando una decisión. */
export function enviar(d: DatosEnvio): boolean {
  if (leerEntrada(d.llave).envio) return false;
  const e: Envio = { ...d, clave: d.clave ?? nuevaClave(), fecha: new Date().toISOString(), inicio: Date.now(), fase: "enviando" };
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

/** Una nota no lleva clave: repetirla sin saber si se guardó podría dejarla dos veces. */
export const sePuedeReintentar = (e: Envio): boolean => e.fase === "fallo" || (e.fase === "incierto" && e.contenido.clase !== "nota");

/** Manda exactamente lo que falló, esté en el hilo o de vuelta en su campo. Nunca lo que se está escribiendo. */
export function reintentarEnvio(llave: string, ahora: Pick<Envio, "vistoHasta" | "ultimoEntrante">): void {
  const { envio, aviso } = leerEntrada(llave);
  if (envio) {
    if (sePuedeReintentar(envio)) void mandar({ ...envio, ...ahora });
    else if (envio.fase === "incierto") comprobarLuego(llave);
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

/** `aunqueSeDude`: ya no hay forma de saber si salió (se perdió el acceso). */
export function descartarEnvio(llave: string, aunqueSeDude = false): void {
  const { envio } = leerEntrada(llave);
  if (!envio || envio.fase === "enviando" || (envio.fase === "incierto" && !aunqueSeDude)) return;
  if (envio.contenido.clase === "adjunto") soltarArchivo(envio.contenido.archivo);
  cambiarEntrada(llave, { envio: null, aviso: null });
}

/** Cómo está, en una frase, para esa conversación (o nombrando al cliente, desde otra). */
export function textoDeEnvio(e: Envio, conNombre = false): string {
  const { clase } = e.contenido;
  const que = clase === "nota" ? "tu nota" : clase === "plantilla" ? "la plantilla" : "tu mensaje";
  const cliente = e.nombre ?? "el cliente";
  const cual = conNombre ? `${que} ${clase === "nota" ? "sobre" : "a"} ${cliente}` : que;
  const mayus = cual[0].toUpperCase() + cual.slice(1);
  if (e.fase === "incierto") return `No sabemos si ${clase === "nota" ? "se guardó" : "salió"} ${cual}. Lo estamos comprobando.`;
  if (e.fase === "confirmar") return `${e.otro?.nombre ?? "Otra persona"} le respondió a ${cliente}: falta que confirmes tu mensaje.`;
  if (e.fase === "fallo") return `${mayus} no ${clase === "nota" ? "se guardó" : "salió"}.`;
  return `${mayus} se está ${clase === "nota" ? "guardando" : "enviando"}.`;
}
