"use client";

import { Clock, Lock, Paperclip, RotateCw, SendHorizontal, Sparkles, TriangleAlert, X, Zap } from "lucide-react";
import { Fragment, useCallback, useEffect, useEffectEvent, useId, useImperativeHandle, useRef, useState, type ClipboardEvent, type KeyboardEvent, type Ref } from "react";
import { flushSync } from "react-dom";
import { Button, cn, DialogoConfirmar, Etiqueta, Tecla } from "@/components/ui";
import { nombreDeContacto } from "@/lib/contacto";
import { pedir } from "@/lib/bandeja/cliente";
import { nombreDeCanalCorto } from "@/lib/canal";
import { cancelarEnvio, confirmarEnvio, descartarEnvio, enviar, reintentarEnvio, textoDeEnvio, type Contenido } from "@/lib/bandeja/envio";
import { mensajeDeError } from "@/lib/bandeja/errores";
import { focoLibre } from "@/lib/bandeja/gestos";
import { avisoDeHuecos, huecosDe, queFalta, type Hueco } from "@/lib/bandeja/huecos";
import { completar, useAhora, type LecturaPlantillas } from "@/lib/bandeja/plantillas";
import { buscarToken, cambiarBorrador, cambiarEntrada, cambiarPlantilla, cerradaPorLaApi, hayQueConsultarVentana, leerEntrada, mencionesEn, normalizarArchivo, sePuedeSugerir, soltarArchivo, plazoDeRespuesta, textoDeVentana, tiposAdmitidos, TOPES, useEntrada, validarArchivo, type Borrador, type Token } from "@/lib/bandeja/redactor";
import { cuantosMensajes, enlaceQueNoEntra } from "@/lib/bandeja/partir";
import type { CapacidadesCanal, DetalleConversacion, MensajeEnviado, Plantilla, Ventana } from "@/lib/bandeja/tipos";
import { IA_APAGADA, useBorrador } from "@/lib/bandeja/useBorrador";
import { formatearNumero } from "@/lib/formato";
import { esperaRespuesta, laAtendesVos } from "./acciones";
import { AvisoSesion } from "./aviso-sesion";
import { useSoltarArchivos, VistaArchivo } from "./archivos";
import { SelectorPlantilla } from "./plantillas";
import { SinEnviar, TextoSinEnviar } from "./sin-enviar";
import { idDeOpcion, Sugerencias, useSugerencias, type Sugerencia } from "./sugerencias";

type Modo = Borrador["modo"];
export type RefRedactor = { enfocar(modo?: Modo): void; insertar(texto: string): void; /** Al campo del cliente, con las respuestas rápidas abiertas. */ rapidas(): void; /** Pide una respuesta a la IA. No escribe ni manda nada. */ sugerir(indicacion?: string): void };

type Props = {
  /** La persona y la conversación: de quién es el borrador. */
  llave: string;
  yo: string;
  /** Puede crear respuestas rápidas. */
  administra?: boolean;
  detalle: DetalleConversacion;
  ventana: Ventana;
  plantillas: LecturaPlantillas;
  /** Hasta dónde vio el hilo quien escribe. */
  vistoHasta: string | null;
  /** Salió algo (`null`: una nota), aunque ya se esté mirando otra conversación. */
  onEnviado(m: MensajeEnviado | null): void;
  ref?: Ref<RefRedactor>;
};

/** En un teléfono Enter baja de línea, como en cualquier chat: se envía con el botón. */
const esTactil = () => typeof window.matchMedia === "function" && window.matchMedia("(hover: none) and (pointer: coarse)").matches;

function hace(s: number) {
  if (s < 60) return `${s} s`;
  return s < 3600 ? `${Math.floor(s / 60)} min` : `${Math.floor(s / 3600)} h`;
}

/** Deja el hueco elegido y a la vista: lo que se escriba lo reemplaza. */
function elegirHueco(a: HTMLTextAreaElement | HTMLInputElement, { inicio, fin }: Hueco) {
  a.focus();
  a.setSelectionRange(inicio, fin);
  if (a.scrollHeight > a.clientHeight) a.scrollTop = (a.scrollHeight * inicio) / a.value.length - a.clientHeight / 2;
}

/** El texto con sus huecos resaltados. */
function ConHuecos({ texto }: { texto: string }) {
  const huecos = huecosDe(texto, true);
  return (
    <>
      {huecos.map((h, i) => (
        <Fragment key={h.inicio}>
          {texto.slice(huecos[i - 1]?.fin ?? 0, h.inicio)}
          <mark className="rounded bg-warn-soft font-medium text-warn-ink">{texto.slice(h.inicio, h.fin)}</mark>
        </Fragment>
      ))}
      {texto.slice(huecos.at(-1)?.fin ?? 0)}
    </>
  );
}

/** Por qué no se le puede escribir al cliente. */
function motivoSinRespuesta({ estado, permisos, asignado }: DetalleConversacion, yo: string): string | null {
  if (permisos.puede_responder) return null;
  if (!permisos.puede_escribir) return "Solo podés leer esta conversación.";
  if (estado === "CERRADA") return "La conversación está cerrada: para escribirle al cliente hay que reabrirla.";
  if (estado !== "BOT" && asignado && asignado.usuario_id !== yo) return `La atiende ${asignado.nombre}: podés dejarle una nota.`;
  return "No tenés permiso para tomar esta conversación: podés dejar una nota.";
}

/** Por qué no se le puede escribir nada: en un canal sin plantillas. */
function motivoDeCierre({ tipo, capacidades }: DetalleConversacion["canal"]): string {
  const dias = capacidades.ventana_humana_dias ?? 0;
  const pasaron = `Pasaron más de ${dias > 0 ? `${dias} días` : "24 horas"} desde el último mensaje del cliente`;
  if (tipo !== "INSTAGRAM" && tipo !== "MESSENGER") return `${pasaron}: hay que esperar a que el cliente vuelva a escribir.`;
  return `${pasaron}: ${nombreDeCanalCorto(tipo)} no deja escribirle hasta que vuelva a escribir.`;
}

/** Lo que cambia al salir, para saberlo antes de enviar: un texto partido en varios mensajes, o el que va aparte del archivo. */
function comoSale(texto: string, conArchivo: boolean, { texto_max_bytes, pie_en_adjunto }: CapacidadesCanal): string | null {
  if (enlaceQueNoEntra(texto, texto_max_bytes)) return "El enlace es demasiado largo para este canal y así no va a salir: usá uno más corto.";
  const partes = cuantosMensajes(texto, texto_max_bytes);
  if (conArchivo && pie_en_adjunto === false) return `El archivo sale primero y el texto va en ${partes > 1 ? `${partes} mensajes aparte` : "otro mensaje"}.`;
  return partes > 1 ? `Es largo: va a salir en ${partes} mensajes.` : null;
}

/** Donde se escribe: al cliente o, con otro color y en otro campo, una nota para el equipo. Se monta con `key={llave}`. */
export function Redactor({ llave, yo, administra = false, detalle, ventana, plantillas, vistoHasta, onEnviado, ref }: Props) {
  const entrada = useEntrada(llave);
  const { borrador, plantilla, envio, aviso, validacion, porRevisar, deIa } = entrada;
  const { capacidades } = detalle.canal;
  const { puede_responder: puedeResponder, puede_escribir: puedeAnotar } = detalle.permisos;
  const modo: Modo = borrador.modo === "nota" || !puedeResponder ? "nota" : "respuesta";
  const campo = modo === "nota" ? "nota" : "texto";

  // La API manda: si dijo que está cerrada, lo está hasta que el cliente vuelva a escribir.
  const ahora = useAhora(ventana.abierta ? ventana.vence_en : (ventana.humana_hasta ?? ventana.vence_en));
  const cerradaPorApi = cerradaPorLaApi(entrada, detalle.ultimo_entrante_id);
  const plazo = cerradaPorApi ? "cerrada" : plazoDeRespuesta(ventana, ahora);
  const cerrada = plazo === "cerrada";
  // La cuenta llegó a cero: se le pregunta a la API antes de bloquear nada (y de nuevo cada minuto, mientras diga que sigue abierta).
  const consultar = !cerrada && hayQueConsultarVentana(ventana, ahora);
  const releerVentana = useEffectEvent(() => plantillas.recargar());
  useEffect(() => {
    if (consultar) releerVentana();
  }, [consultar, ahora]);
  const indicador = textoDeVentana(cerradaPorApi ? { ...ventana, aplica: true, abierta: false, humana_hasta: null } : ventana, ahora);
  /** Texto libre: siempre en una nota; al cliente, con la ventana abierta. */
  const libre = modo === "nota" || !cerrada;
  const valor = borrador[campo];
  const conIa = sePuedeSugerir(detalle, ventana) && plazo === "libre";
  const ia = useBorrador({
    llave,
    conversacionId: detalle.id,
    vacio: !borrador.texto && !borrador.archivo,
    activo: conIa && modo === "respuesta",
    mia: laAtendesVos(detalle, yo) && esperaRespuesta(detalle),
    ultimoEntrante: detalle.ultimo_entrante_id,
    ultimoEntranteEn: detalle.ultimo_mensaje?.direccion === "ENTRANTE" ? detalle.ultimo_mensaje.fecha : null,
    ultimaRespuesta: detalle.ultima_respuesta_humana_en === undefined ? detalle.ultimo_mensaje_en : detalle.ultima_respuesta_humana_en,
    conPlantillas: capacidades.plantillas,
  });
  const { sugerencia } = ia;

  const caja = useRef<HTMLDivElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  /** El campo en el que ya se estuvo: ahí el cursor queda donde se lo dejó. */
  const usada = useRef<HTMLTextAreaElement>(null);
  const elegirArchivo = useRef<HTMLInputElement>(null);
  const idLista = useId();
  const idPrevia = useId();
  const idAviso = useId();
  const idRevisar = useId();
  const [cursor, setCursor] = useState(0);
  const [activa, setActiva] = useState(0);
  /** El «/» o «@» que se descartó con Escape. */
  const [cerrado, setCerrado] = useState<number | null>(null);
  /** El «/» o «@» que puso un atajo o un botón, y lo que había antes: si se cancela sin escribir más, se saca. */
  const puesto = useRef<{ antes: string; con: string; cursor: number } | null>(null);
  const aplicando = useRef(false);

  const buscado = buscarToken(valor, Math.min(cursor, valor.length), modo);
  if (cerrado !== null && buscado?.inicio !== cerrado) setCerrado(null);
  const token = buscado && buscado.inicio !== cerrado ? buscado : null;
  const { fase, items } = useSugerencias(token);
  const elegida = Math.min(activa, Math.max(0, items.length - 1));

  const avisar = (texto: string) => cambiarEntrada(llave, { validacion: texto });
  const comun = { llave, conversacionId: detalle.id, nombre: nombreDeContacto({ nombre: detalle.contacto.nombre, telefono: detalle.contacto.telefono_e164 }, detalle.canal.tipo), yo, vistoHasta, ultimoEntrante: detalle.ultimo_entrante_id, onEnviado };

  /** Cambia el texto y deja el cursor donde corresponde, si todavía es lo que se está viendo. */
  const escribir = useCallback(
    (cambio: Partial<Borrador>, posicion: number) => {
      flushSync(() => cambiarBorrador(llave, cambio));
      const a = area.current;
      if (!a) return;
      a.focus();
      a.setSelectionRange(posicion, posicion);
      setCursor(posicion);
    },
    [llave],
  );

  const enfocar = useCallback(
    (nuevo?: Modo) => {
      // Se guarda también cuando la nota es lo único posible: si vuelve el permiso, no pasa sola a escribirle al cliente.
      if (nuevo) flushSync(() => cambiarBorrador(llave, { modo: nuevo }));
      const a = area.current;
      // Con la ventana cerrada no hay dónde escribir: el foco va al primer campo de las plantillas.
      if (!a) return caja.current?.querySelector<HTMLInputElement>("input:not([type=file])")?.focus();
      const primeraVez = a !== usada.current;
      a.focus();
      if (!primeraVez) return;
      // Un campo recién dibujado tiene el cursor al principio: se sigue por el final de lo escrito.
      a.setSelectionRange(a.value.length, a.value.length);
      setCursor(a.value.length);
    },
    [llave],
  );

  const insertar = useCallback(
    (texto: string) => {
      const a = area.current;
      if (!a) return;
      const actual = a.value;
      const [desde, hasta] = [a.selectionStart, a.selectionEnd];
      escribir({ [campo]: actual.slice(0, desde) + texto + actual.slice(hasta) }, desde + texto.length);
    },
    [campo, escribir],
  );
  function rapidas() {
    enfocar("respuesta");
    const a = area.current;
    if (!a) return;
    const [antes, despues] = [a.value.slice(0, a.selectionStart), a.value.slice(a.selectionStart)];
    setCerrado(null);
    // Si ya está el «/» delante del cursor, alcanza con volver a mostrarlas.
    if (buscarToken(antes, antes.length, "respuesta")) return setCursor(antes.length);
    const con = `${antes}${antes && !/\s$/.test(antes) ? " " : ""}/`;
    puesto.current = { antes: a.value, con: con + despues, cursor: antes.length };
    escribir({ texto: con + despues }, con.length);
  }

  function irAlHueco(hueco: Hueco) {
    if (!area.current) return;
    elegirHueco(area.current, hueco);
    setCursor(hueco.fin);
  }

  function sugerir(indicacion?: string) {
    if (!puedeResponder || !puedeAnotar) return;
    if (cerrada) return avisar(capacidades.plantillas ? "Pasaron más de 24 horas desde el último mensaje del cliente: la IA no puede sugerir una respuesta, solo se puede mandar una plantilla." : `La IA no puede sugerir una respuesta. ${motivoDeCierre(detalle.canal)}`);
    if (plazo === "persona") return avisar("Pasadas las 24 horas, Meta solo deja mandar lo que escribe una persona: la IA no sugiere respuestas.");
    if (!conIa || ia.apagada) return avisar(IA_APAGADA);
    // En un teléfono, enfocar levanta el teclado y taparía la sugerencia.
    if (esTactil()) cambiarBorrador(llave, { modo: "respuesta" });
    else enfocar("respuesta");
    if (borrador.texto || borrador.archivo) return avisar("Ya hay un mensaje escrito: envialo o borralo para pedir una sugerencia.");
    ia.pedir(indicacion);
  }
  function aceptarSugerencia() {
    const texto = ia.aceptar();
    if (!texto) return;
    const [hueco] = huecosDe(texto, true);
    // También en un teléfono: hay algo para completar.
    if (hueco) {
      flushSync(() => cambiarBorrador(llave, { texto }));
      return irAlHueco(hueco);
    }
    if (!esTactil()) return escribir({ texto }, texto.length);
    cambiarBorrador(llave, { texto });
    setCursor(texto.length);
  }
  function descartarSugerencia() {
    ia.descartar();
    if (!esTactil()) area.current?.focus();
  }
  useImperativeHandle(ref, () => ({ enfocar, insertar, rapidas, sugerir }));

  /** Abre las sugerencias sin teclado físico: escribe el «/» o el «@» donde está el cursor. */
  function abrirSugerencias(signo: "/" | "@") {
    const a = area.current;
    if (!a) return;
    const [previo, antes] = [a.value, a.value.slice(0, a.selectionStart)];
    const conSeleccion = a.selectionStart !== a.selectionEnd;
    insertar(antes && !/\s$/.test(antes) ? ` ${signo}` : signo);
    puesto.current = conSeleccion ? null : { antes: previo, con: a.value, cursor: antes.length };
  }

  function agregarArchivos(archivos: FileList | File[]) {
    if (!libre) return avisar("Con la ventana cerrada no se pueden mandar archivos.");
    if (modo === "nota") return avisar("Las notas no llevan archivos: pasá a «Responder» para mandarle uno al cliente.");
    const archivo = normalizarArchivo(archivos[0]);
    const problema = validarArchivo(archivo, capacidades);
    if (problema) return avisar(problema);
    const { archivo: previo } = leerEntrada(llave).borrador;
    if (previo) soltarArchivo(previo);
    cambiarBorrador(llave, { archivo });
    if (archivos.length > 1) avisar("Va de a un archivo por mensaje: quedó el primero.");
    area.current?.focus();
  }
  const encima = useSoltarArchivos(caja, agregarArchivos);

  function alPegar(e: ClipboardEvent) {
    const { files } = e.clipboardData;
    // Una planilla copia sus celdas como texto y también como foto: ahí se quiere el texto.
    if (!files.length || e.clipboardData.getData("text/plain")) return;
    e.preventDefault();
    agregarArchivos(files);
  }

  function enviarPlantilla(p: Plantilla, variables: string[], clave = plantilla?.clave ?? null) {
    const huecos = variables.flatMap((v) => huecosDe(v));
    if (huecos.length) {
      avisar(avisoDeHuecos(huecos));
      const dato = [...(caja.current?.querySelectorAll<HTMLInputElement>("form input") ?? [])].find((i) => huecosDe(i.value).length);
      if (dato) elegirHueco(dato, huecosDe(dato.value)[0]);
      return;
    }
    const contenido: Contenido = { clase: "plantilla", nombre: p.nombre, idioma: p.idioma, variables, texto: completar(p.cuerpo, variables) };
    // Una sin datos no tiene borrador propio hasta acá: si falla, tiene que volver a esta.
    cambiarEntrada(llave, { plantilla: { nombre: p.nombre, idioma: p.idioma, variables, clave } });
    enviar({ ...comun, contenido, clave });
  }

  function enviarAhora() {
    if (!libre) return;
    // Se lee en el momento: dos Enter seguidos llegan antes de volver a dibujar.
    const { borrador: b, envio: enVuelo, deIa: vinoDeIa } = leerEntrada(llave);
    if (enVuelo || aplicando.current) return;
    let contenido: Contenido;
    if (modo === "nota") {
      if (!b.nota.trim()) return;
      const menciones = mencionesEn(b.nota, b.menciones);
      if (b.nota.trim().length > TOPES.nota) return avisar(`La nota admite hasta ${formatearNumero(TOPES.nota)} caracteres.`);
      if (menciones.length > TOPES.menciones) return avisar(`Una nota puede mencionar hasta ${TOPES.menciones} personas.`);
      contenido = { clase: "nota", texto: b.nota, menciones, elegidas: b.menciones };
    } else {
      if (!b.texto.trim() && !b.archivo) return;
      const huecos = huecosDe(b.texto, vinoDeIa);
      if (huecos.length) {
        avisar(avisoDeHuecos(huecos));
        return irAlHueco(huecos[0]);
      }
      const tope = b.archivo ? TOPES.pie : TOPES.texto;
      if (b.texto.trim().length > tope) return avisar(`${b.archivo ? "El texto que acompaña a un archivo" : "El mensaje"} admite hasta ${formatearNumero(tope)} caracteres.`);
      contenido = b.archivo ? { clase: "adjunto", archivo: b.archivo, texto: b.texto } : { clase: "texto", texto: b.texto };
    }
    enviar({ ...comun, contenido, clave: modo === "nota" ? null : b.clave });
    // Ya se le contestó: la sugerencia no reaparece en el campo que quedó vacío.
    if (modo === "respuesta") ia.descartar();
    setCursor(0);
    area.current?.focus();
  }

  function pasarANota() {
    const { nota, texto } = leerEntrada(llave).borrador;
    const junto = nota.trim() ? `${nota.trimEnd()}\n${texto}` : texto;
    escribir({ modo: "nota", nota: junto, texto: "" }, junto.length);
  }

  async function elegir(s: Sugerencia, t: Token) {
    setActiva(0);
    if (s.tipo === "mencion") {
      const { nota, menciones } = leerEntrada(llave).borrador;
      const puesto = `@${s.dato.nombre} `;
      const persona = { usuario_id: s.dato.usuario_id, nombre: s.dato.nombre };
      escribir({ modo: "nota", nota: nota.slice(0, t.inicio) + puesto + nota.slice(t.inicio + t.q.length + 1).replace(/^ /, ""), menciones: [...menciones, persona] }, t.inicio + puesto.length);
      return;
    }
    if (aplicando.current) return;
    aplicando.current = true;
    setCerrado(t.inicio);
    try {
      const { texto } = await pedir<{ texto: string }>(`conversaciones/${detalle.id}/respuestas/${s.dato.id}/aplicar`, { metodo: "POST" });
      const actual = leerEntrada(llave).borrador.texto;
      const fin = t.inicio + t.q.length + 1;
      // Si mientras tanto se borró el «/…», ya no se quiere.
      if (actual.slice(t.inicio, fin) !== `/${t.q}`) return;
      const nuevo = { texto: actual.slice(0, t.inicio) + texto + actual.slice(fin) };
      // Si mientras tanto se pasó a otro campo, el foco se queda ahí: lo que se teclea no puede terminar en el mensaje al cliente.
      if (!focoLibre(caja.current) || leerEntrada(llave).borrador.modo === "nota") return cambiarBorrador(llave, nuevo);
      escribir(nuevo, t.inicio + texto.length);
    } catch (error) {
      avisar(mensajeDeError(error));
    } finally {
      aplicando.current = false;
    }
  }

  /** Devuelve si la tecla era para la lista de sugerencias. */
  function teclaDeLista(e: KeyboardEvent): boolean {
    if (!token) return false;
    if (e.key === "Escape") {
      setCerrado(token.inicio);
      const p = puesto.current;
      puesto.current = null;
      if (p?.con === valor) escribir({ [campo]: p.antes }, p.cursor);
      return true;
    }
    if (items.length && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      setActiva((elegida + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length);
      return true;
    }
    if ((e.key === "Enter" || e.key === "Tab") && !e.shiftKey) {
      // Mientras busca, Enter espera: si no, al cliente le llegaría «/env».
      if (fase === "cargando") return e.key === "Enter";
      if (!items.length) {
        // «/algo» que no es ninguna respuesta: el primer Enter cierra la lista y recién el segundo lo manda tal cual.
        if (token.tipo === "mencion" || e.key === "Tab") return false;
        setCerrado(token.inicio);
        return true;
      }
      void elegir(items[elegida], token);
      return true;
    }
    return false;
  }

  function alTeclear(e: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter que elige una letra o un ideograma en un teclado de composición no es «enviar».
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (teclaDeLista(e)) return e.preventDefault();
    // Escribiendo una nota no se salta a escribirle al cliente.
    if (modo === "nota" && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "j") return e.preventDefault();
    if (sugerencia && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey && (e.key === "Tab" || e.key === "Escape")) {
      e.preventDefault();
      return e.key === "Tab" ? aceptarSugerencia() : descartarSugerencia();
    }
    if (e.key === "Escape") return e.currentTarget.blur();
    if (e.key !== "Enter" || e.shiftKey || e.altKey) return;
    if (esTactil() && !e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    if (!e.repeat) enviarAhora();
  }

  const motivo = motivoSinRespuesta(detalle, yo);
  if (!puedeResponder && !puedeAnotar) {
    return (
      <div className="shrink-0 border-t border-line bg-surface">
        <SinEnviar llave={llave} />
        <p className="px-4 py-3 text-center text-sm text-muted-foreground">{motivo}</p>
      </div>
    );
  }

  const esNota = modo === "nota";
  const tope = esNota ? TOPES.nota : borrador.archivo ? TOPES.pie : TOPES.texto;
  const largo = valor.trim().length;
  const fallo = envio?.fase === "fallo";
  const enviando = envio?.fase === "enviando";
  const sinNada = esNota ? !largo : !largo && !borrador.archivo;
  const avisoDeLargo = esNota || !largo ? null : comoSale(valor.trim(), Boolean(borrador.archivo), capacidades);
  const datosPorRevisar = esNota ? [] : (sugerencia?.no_verificados ?? (porRevisar && porRevisar.texto === borrador.texto ? porRevisar.datos : []));
  // En la sugerencia ya se ven resaltados.
  const huecos = esNota || sugerencia ? [] : huecosDe(borrador.texto, deIa);
  const enRevision = envio?.fase === "incierto";
  // Lo que falló puede no estar a la vista (otro campo, o la ventana cambió): se dice qué es.
  const fallido = envio ? (fallo ? envio : undefined) : aviso?.fallido;
  const clase = fallido?.contenido.clase;
  const aLaVista = !fallido || (!fallo && (clase === "nota" ? esNota : !esNota && (clase === "plantilla") === !libre));
  const permitido = clase === "nota" ? puedeAnotar : puedeResponder;
  const reintentar = () => reintentarEnvio(llave, { vistoHasta, ultimoEntrante: detalle.ultimo_entrante_id });
  const ofrecer = envio ? enRevision || (fallo && permitido) : Boolean(aviso?.reintentar) && permitido;
  let texto: string | null = null;
  if (enRevision) texto = textoDeEnvio(envio);
  else if (fallo) texto = `Antes de seguir: ${clase === "nota" ? "la nota anterior no se guardó" : "el mensaje anterior no salió"}${envio.motivo ? `. ${envio.motivo}` : "."}`;
  else if (aviso && !aviso.sesion) texto = aLaVista ? aviso.texto : `${textoDeEnvio(fallido!)} ${aviso.texto}`;

  return (
    <div ref={caja} data-redactor className="shrink-0 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] @md:px-4 @md:pb-4">
      {aviso?.sesion && (
        <div className="mb-2 overflow-hidden rounded-xl">
          <AvisoSesion onReintentar={reintentar} />
        </div>
      )}
      {validacion && (
        <p role="alert" className="mb-2 rounded-xl bg-bad-soft px-3 py-2 text-sm text-bad-ink">
          {validacion}
        </p>
      )}
      {texto && aviso?.bueno && (
        <p role="status" className="mb-2 rounded-xl bg-ok-soft px-3 py-2 text-sm text-ok-ink">
          {texto}
        </p>
      )}
      {texto && !aviso?.bueno && (
        <div role="alert" className={cn("mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl px-3 py-2 text-sm", enRevision ? "bg-warn-soft text-warn-ink" : "bg-bad-soft text-bad-ink")}>
          <p className="min-w-0 flex-1 basis-52">{texto}</p>
          {(!aLaVista || envio?.descartable) && (
            <Button type="button" variant="ghost" size="sm" onClick={() => (envio ? descartarEnvio(llave) : cambiarEntrada(llave, { aviso: null }))}>
              Descartar
            </Button>
          )}
          {ofrecer && !aviso?.sesion && (
            <Button type="button" variant="outline" size="sm" onClick={reintentar}>
              <RotateCw aria-hidden />
              {enRevision ? "Comprobar ahora" : "Reintentar"}
            </Button>
          )}
        </div>
      )}
      {conIa && !esNota && ia.error && (
        <p role="alert" className="mb-2 rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn-ink">
          {ia.error}
        </p>
      )}
      <div
        className={cn(
          "relative flex flex-col rounded-2xl border transition-colors focus-within:ring-2",
          esNota ? "border-dashed border-warn/60 bg-warn-soft focus-within:ring-warn/25" : "border-line bg-surface focus-within:border-primary focus-within:ring-primary/15",
          encima && "border-primary ring-2 ring-primary/40",
        )}
      >
        {token && <Sugerencias id={idLista} tipo={token.tipo} sinBuscar={!token.q} administra={administra} fase={fase} items={items} activa={elegida} onElegir={(s) => void elegir(s, token)} />}
        <div role="group" aria-label="A quién le escribís" className="flex items-center gap-1 px-2 pt-2">
          <Button type="button" variant="ghost" size="sm" aria-pressed={!esNota} disabled={!puedeResponder} onClick={() => enfocar("respuesta")} className={cn("font-semibold", !esNota && "bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary")}>
            Responder
          </Button>
          <Button type="button" variant="ghost" size="sm" aria-pressed={esNota} disabled={!puedeAnotar} onClick={() => enfocar("nota")} className={cn("font-semibold", esNota && "bg-warn/20 text-warn-ink hover:bg-warn/25 hover:text-warn-ink")}>
            <Lock aria-hidden />
            Nota interna
          </Button>
          {indicador && (
            <Etiqueta tono={indicador.tono} className="ml-auto whitespace-nowrap">
              <span className="sr-only @lg:not-sr-only">{indicador.texto}</span>
              <span aria-hidden className="inline-flex items-center gap-1 @lg:hidden">
                <Clock className="size-3" />
                {indicador.corto}
              </span>
            </Etiqueta>
          )}
        </div>
        {motivo && <p className="px-3 pt-1.5 text-xs text-muted-foreground">{motivo}</p>}
        {/* Siempre está, aunque vacía: el plazo puede cambiar con la pantalla abierta y tiene que anunciarse. */}
        <div role="status">
          {plazo === "persona" && !esNota && <p className="px-3 pt-1.5 text-xs text-muted-foreground">Pasaron las 24 horas: se manda solo lo que escribas vos, sin sugerencias de la IA.</p>}
        </div>
        {(!puedeResponder || !libre) && (borrador.texto.trim() || borrador.archivo) && (
          <div className="mx-3 mt-2">
            <TextoSinEnviar titulo="Tu mensaje sin enviar" texto={borrador.texto} archivo={borrador.archivo}>
              {puedeAnotar && borrador.texto.trim() && (
                <Button type="button" variant="outline" size="sm" onClick={pasarANota}>
                  Pasarlo a la nota
                </Button>
              )}
            </TextoSinEnviar>
          </div>
        )}
        {!esNota && libre && borrador.archivo && (
          <VistaArchivo
            archivo={borrador.archivo}
            onQuitar={() => {
              soltarArchivo(borrador.archivo!);
              cambiarBorrador(llave, { archivo: null });
              area.current?.focus();
            }}
          />
        )}
        {!libre && !capacidades.plantillas && <p className="px-3 pt-2 pb-3 text-sm text-muted-foreground">{motivoDeCierre(detalle.canal)}</p>}
        {!libre && capacidades.plantillas && (
          <SelectorPlantilla
            lectura={plantillas}
            borrador={plantilla}
            ocupado={Boolean(envio)}
            enviando={enviando}
            onCambiar={(b) => cambiarPlantilla(llave, b)}
            onEnviar={(p, variables) => enviarPlantilla(p, variables)}
          />
        )}
        {libre && (
          <>
            <div className="grid">
              <textarea
                // Un campo por destinatario: ni «deshacer» ni una tecla de más pasan de la nota al cliente.
                key={modo}
                ref={area}
                rows={2}
                value={valor}
                aria-label={esNota ? "Nota interna" : "Mensaje para el cliente"}
                aria-autocomplete="list"
                aria-describedby={[sugerencia && `${idAviso} ${idPrevia}`, (datosPorRevisar.length > 0 || huecos.length > 0 || avisoDeLargo) && idRevisar].filter(Boolean).join(" ") || undefined}
                aria-controls={token ? idLista : undefined}
                aria-activedescendant={token && items.length ? idDeOpcion(idLista, items[elegida]) : undefined}
                placeholder={sugerencia ? undefined : esNota ? "Escribí una nota para tu equipo" : borrador.archivo ? "Agregá un texto, si querés" : "Escribí un mensaje"}
                onChange={(e) => {
                  setCursor(e.target.selectionStart);
                  setActiva(0);
                  cambiarBorrador(llave, { [campo]: e.target.value, modo });
                }}
                onFocus={(e) => {
                  usada.current = e.currentTarget;
                }}
                onSelect={(e) => setCursor(e.currentTarget.selectionStart)}
                onKeyDown={alTeclear}
                onPaste={alPegar}
                className="col-start-1 row-start-1 field-sizing-content max-h-[clamp(4.75rem,16dvh,14rem)] min-h-16 pointer-coarse:min-h-11 w-full resize-none bg-transparent px-3 py-2 text-sm leading-relaxed outline-none placeholder:text-muted-foreground pointer-coarse:text-base"
              />
              {sugerencia && (
                // Encima del campo, no adentro: hasta aceptarla no hay nada escrito.
                <div id={idPrevia} onClick={() => area.current?.focus()} className="col-start-1 row-start-1 max-h-[clamp(4.75rem,16dvh,14rem)] cursor-text overflow-y-auto overscroll-contain px-3 py-2 text-sm leading-relaxed wrap-anywhere whitespace-pre-wrap text-muted-foreground pointer-coarse:text-base">
                  <ConHuecos texto={sugerencia.texto} />
                </div>
              )}
            </div>
            {/* Siempre está, aunque vacía: así un lector de pantalla anuncia lo que aparece, y una sola vez. */}
            <div role="status" id={idRevisar}>
              {avisoDeLargo && <p className="px-3 pb-2 text-xs text-muted-foreground">{avisoDeLargo}</p>}
              {huecos.length > 0 && (
                <p className="flex items-start gap-1.5 px-3 pb-2 text-xs font-medium text-warn-ink">
                  <TriangleAlert aria-hidden className="mt-px size-3.5 shrink-0" />
                  <span className="min-w-0 wrap-anywhere">Completá antes de enviar: {queFalta(huecos)}</span>
                </p>
              )}
              {datosPorRevisar.length > 0 && (
                <p className="flex items-start gap-1.5 px-3 pb-2 text-xs font-medium text-warn-ink">
                  <TriangleAlert aria-hidden className="mt-px size-3.5 shrink-0" />
                  <span className="min-w-0 wrap-anywhere">Revisá antes de enviar: {datosPorRevisar.join(", ")}</span>
                </p>
              )}
            </div>
            <p role="status" id={idAviso} className="sr-only">
              {sugerencia ? "Hay una respuesta sugerida por la IA. Tab la usa, Escape la descarta." : ia.pidiendo ? "Preparando una sugerencia" : ""}
            </p>
            <div className="flex flex-wrap items-center gap-1 px-2 pb-2 @lg:flex-nowrap">
              {!esNota && capacidades.adjuntos && (
                <>
                  <input
                    ref={elegirArchivo}
                    type="file"
                    hidden
                    accept={tiposAdmitidos(capacidades)}
                    onChange={(e) => {
                      if (e.target.files?.length) agregarArchivos([...e.target.files]);
                      // Elegir otra vez el mismo archivo también cuenta.
                      e.target.value = "";
                    }}
                  />
                  <Button type="button" variant="ghost" size="icon-sm" aria-label="Adjuntar archivo" onClick={() => elegirArchivo.current?.click()}>
                    <Paperclip aria-hidden />
                  </Button>
                </>
              )}
              <Button type="button" variant="ghost" size="icon-sm" aria-label={esNota ? "Mencionar a una persona" : "Respuestas rápidas"} onMouseDown={(e) => e.preventDefault()} onClick={() => abrirSugerencias(esNota ? "@" : "/")}>
                {esNota ? <span aria-hidden>@</span> : <Zap aria-hidden />}
              </Button>
              {!esNota && conIa && !ia.apagada && (
                <Button type="button" variant="ghost" size="icon-sm" aria-label={sugerencia ? "Sugerir otra respuesta" : "Sugerir respuesta"} aria-busy={ia.pidiendo} onMouseDown={(e) => e.preventDefault()} onClick={() => sugerir()} className="text-primary hover:text-primary">
                  <Sparkles aria-hidden className={cn(ia.pidiendo && "motion-safe:animate-pulse")} />
                </Button>
              )}
              {sugerencia && (
                // Donde no entra al lado de los botones, va en su propia línea, arriba.
                <div className="order-first flex basis-full items-center gap-1 pl-1 @lg:order-none @lg:basis-0 @lg:grow">
                  <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">Sugerencia de IA</span>
                  <Button type="button" variant="ghost" size="sm" onMouseDown={(e) => e.preventDefault()} onClick={descartarSugerencia} aria-label="Descartar la sugerencia" className="text-muted-foreground">
                    <X aria-hidden />
                    <span className="@lg:hidden @2xl:inline">Descartar</span>
                  </Button>
                  <Button type="button" variant="outline" size="sm" onMouseDown={(e) => e.preventDefault()} onClick={aceptarSugerencia} aria-label="Usar la sugerencia">
                    Usar
                    <Tecla className="pointer-coarse:hidden">Tab</Tecla>
                  </Button>
                </div>
              )}
              <p className={cn("min-w-0 flex-1 truncate px-1 text-xs text-muted-foreground", sugerencia && "@lg:hidden")}>
                {largo > tope * 0.9 ? (
                  <span className={cn(largo > tope && "font-semibold text-bad-ink")}>
                    {formatearNumero(largo)} de {formatearNumero(tope)}
                  </span>
                ) : esNota ? (
                  "Solo la ve tu equipo"
                ) : ia.pidiendo ? (
                  !sugerencia && (
                    <>
                      {/* Sin puntos suspensivos donde es angosto: ahí Chrome deja una marca al borrar el texto. */}
                      Preparando<span className="hidden @md:inline"> una sugerencia…</span>
                    </>
                  )
                ) : (
                  <span className="pointer-coarse:hidden">
                    <span className="hidden @lg:inline">
                      <Tecla>/</Tecla> respuestas rápidas · <Tecla>Shift Enter</Tecla> otra línea
                    </span>
                  </span>
                )}
              </p>
              <Button
                type="button"
                size="sm"
                variant={esNota ? "outline" : "default"}
                disabled={sinNada || Boolean(envio)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={enviarAhora}
                className={cn(esNota && "border-warn/60 bg-surface font-semibold text-warn-ink hover:bg-warn-soft hover:text-warn-ink")}
              >
                {esNota ? <Lock aria-hidden /> : <SendHorizontal aria-hidden />}
                {esNota ? "Guardar nota" : enviando ? "Enviando…" : "Enviar"}
              </Button>
            </div>
          </>
        )}
      </div>
      <DialogoConfirmar
        abierto={envio?.fase === "confirmar"}
        titulo={`${envio?.otro?.nombre ?? "Otra persona"} respondió hace ${hace(envio?.otro?.haceS ?? 0)}`}
        mensaje="Fijate qué le dijo al cliente antes de mandar el tuyo."
        textoConfirmar="Enviar igual"
        onConfirmar={() => confirmarEnvio(llave)}
        onCerrar={() => cancelarEnvio(llave)}
        alCerrarFoco={(e) => {
          e.preventDefault();
          area.current?.focus();
        }}
      />
    </div>
  );
}
