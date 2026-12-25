"use client";

import { FileText, Lock, Paperclip, RotateCw, SendHorizontal, X, Zap } from "lucide-react";
import { useCallback, useEffect, useId, useImperativeHandle, useRef, useState, type ClipboardEvent, type KeyboardEvent, type Ref, type RefObject } from "react";
import { flushSync } from "react-dom";
import { Button, cn, DialogoConfirmar, Etiqueta, Tecla } from "@/components/ui";
import { pedir } from "@/lib/bandeja/cliente";
import { cancelarEnvio, confirmarEnvio, descartarEnvio, enviar, reintentarEnvio, type Contenido } from "@/lib/bandeja/envio";
import { mensajeDeError } from "@/lib/bandeja/errores";
import { completar, useAhora, type LecturaPlantillas } from "@/lib/bandeja/plantillas";
import { buscarToken, cambiarBorrador, cambiarEntrada, leerEntrada, mencionesEn, normalizarArchivo, soltarArchivo, textoDeVentana, tiposAdmitidos, TOPES, urlLocal, useEntrada, validarArchivo, ventanaAbierta, type Borrador, type Token } from "@/lib/bandeja/redactor";
import type { DetalleConversacion, MensajeEnviado, Plantilla, Ventana } from "@/lib/bandeja/tipos";
import { formatearNumero } from "@/lib/formato";
import { AvisoSesion } from "./aviso-sesion";
import { SelectorPlantilla } from "./plantillas";
import { idDeOpcion, Sugerencias, useSugerencias, type Sugerencia } from "./sugerencias";

type Modo = Borrador["modo"];
export type RefRedactor = { enfocar(modo?: Modo): void; insertar(texto: string): void };

type Props = {
  /** La persona y la conversación: de quién es el borrador. */
  llave: string;
  yo: string;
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

const tamanioDe = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`);

/** Por qué no se le puede escribir al cliente. */
function motivoSinRespuesta({ estado, permisos, asignado }: DetalleConversacion, yo: string): string | null {
  if (permisos.puede_responder) return null;
  if (!permisos.puede_escribir) return "Solo podés leer esta conversación.";
  if (estado === "CERRADA") return "La conversación está cerrada: para escribirle al cliente hay que reabrirla.";
  if (estado !== "BOT" && asignado && asignado.usuario_id !== yo) return `La atiende ${asignado.nombre}: podés dejarle una nota.`;
  return "No tenés permiso para tomar esta conversación: podés dejar una nota.";
}

/** Los archivos soltados en cualquier parte de la conversación se adjuntan; en el resto de la página no hacen nada. */
function useSoltarArchivos(caja: RefObject<HTMLElement | null>, alSoltar: (archivos: FileList) => void) {
  const actual = useRef(alSoltar);
  const [encima, setEncima] = useState(false);
  useEffect(() => {
    actual.current = alSoltar;
  });
  useEffect(() => {
    const zona = () => caja.current?.closest("[data-conversacion]") ?? caja.current;
    const conArchivos = (e: DragEvent) => e.dataTransfer?.types.includes("Files");
    const adentro = (e: DragEvent) => Boolean(zona()?.contains(e.target as Node));
    const arrastrar = (e: DragEvent) => {
      if (!conArchivos(e)) return;
      e.preventDefault();
      setEncima(adentro(e));
    };
    const salir = (e: DragEvent) => !e.relatedTarget && setEncima(false);
    // Sin esto el navegador abre el archivo en lugar de la bandeja, y se pierde lo escrito.
    const soltar = (e: DragEvent) => {
      if (!conArchivos(e)) return;
      e.preventDefault();
      setEncima(false);
      if (adentro(e) && e.dataTransfer!.files.length) actual.current(e.dataTransfer!.files);
    };
    window.addEventListener("dragover", arrastrar);
    window.addEventListener("dragleave", salir);
    window.addEventListener("drop", soltar);
    return () => {
      window.removeEventListener("dragover", arrastrar);
      window.removeEventListener("dragleave", salir);
      window.removeEventListener("drop", soltar);
    };
  }, [caja]);
  return encima;
}

function VistaArchivo({ archivo, onQuitar }: { archivo: File; onQuitar(): void }) {
  const url = archivo.type.startsWith("image/") ? urlLocal(archivo) : null;
  return (
    <div className="mx-3 mt-2 flex w-fit max-w-[calc(100%-1.5rem)] items-center gap-2.5 rounded-lg border border-line bg-muted py-1.5 pr-1.5 pl-2">
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- es un archivo local, sin subir.
        <img src={url} alt="" className="size-10 rounded-md object-cover" />
      ) : (
        <FileText aria-hidden className="size-5 shrink-0 text-primary" />
      )}
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-sm font-medium">{archivo.name}</span>
        <span className="text-xs text-muted-foreground">{tamanioDe(archivo.size)}</span>
      </span>
      <Button type="button" variant="ghost" size="icon-sm" aria-label="Quitar archivo" onClick={onQuitar}>
        <X aria-hidden />
      </Button>
    </div>
  );
}

/** Lo escrito para el cliente que ahora no se le puede mandar: no se pierde ni se esconde. */
function TextoGuardado({ texto, onPasar }: { texto: string; onPasar?: () => void }) {
  return (
    <div className="mx-3 mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-line bg-surface px-3 py-2 text-sm">
      <div className="min-w-0 flex-1 basis-48">
        <span className="text-xs font-medium text-muted-foreground">Tu mensaje sin enviar</span>
        <p className="line-clamp-3 break-words whitespace-pre-wrap">{texto}</p>
      </div>
      {onPasar && (
        <Button type="button" variant="outline" size="sm" onClick={onPasar}>
          Pasarlo a la nota
        </Button>
      )}
    </div>
  );
}

/** Donde se escribe: al cliente o, con otro color y en otro campo, una nota para el equipo. Se monta con `key={llave}`. */
export function Redactor({ llave, yo, detalle, ventana, plantillas, vistoHasta, onEnviado, ref }: Props) {
  const { borrador, plantilla, envio, aviso, cerradaCon } = useEntrada(llave);
  const { capacidades } = detalle.canal;
  const { puede_responder: puedeResponder, puede_escribir: puedeAnotar } = detalle.permisos;
  const modo: Modo = borrador.modo === "nota" || !puedeResponder ? "nota" : "respuesta";
  const campo = modo === "nota" ? "nota" : "texto";

  // La API manda: si dijo que está cerrada, lo está hasta que el cliente vuelva a escribir.
  const ahora = useAhora(ventana.vence_en);
  const cerradaPorApi = cerradaCon !== undefined && cerradaCon === detalle.ultimo_entrante_id;
  const cerrada = cerradaPorApi || !ventanaAbierta(ventana, ahora);
  const indicador = textoDeVentana(cerradaPorApi ? { ...ventana, aplica: true, abierta: false } : ventana, ahora);
  /** Texto libre: siempre en una nota; al cliente, con la ventana abierta. */
  const libre = modo === "nota" || !cerrada;
  const valor = borrador[campo];

  const caja = useRef<HTMLDivElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const elegirArchivo = useRef<HTMLInputElement>(null);
  const idLista = useId();
  const [cursor, setCursor] = useState(0);
  const [activa, setActiva] = useState(0);
  /** El «/» o «@» que se descartó con Escape. */
  const [cerrado, setCerrado] = useState<number | null>(null);
  const aplicando = useRef(false);

  const buscado = buscarToken(valor, Math.min(cursor, valor.length), modo);
  if (cerrado !== null && buscado?.inicio !== cerrado) setCerrado(null);
  const token = buscado && buscado.inicio !== cerrado ? buscado : null;
  const { fase, items } = useSugerencias(token);
  const elegida = Math.min(activa, Math.max(0, items.length - 1));

  const avisar = (texto: string) => cambiarEntrada(llave, { aviso: { texto } });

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
      // Con la ventana cerrada no hay dónde escribir: el foco va al primer campo de las plantillas.
      (area.current ?? caja.current?.querySelector("input:not([type=file])"))?.focus();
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
  useImperativeHandle(ref, () => ({ enfocar, insertar }), [enfocar, insertar]);

  /** Abre las sugerencias sin teclado físico: escribe el «/» o el «@» donde está el cursor. */
  function abrirSugerencias(signo: "/" | "@") {
    const a = area.current;
    if (!a) return;
    const antes = a.value.slice(0, a.selectionStart);
    insertar(antes && !/\s$/.test(antes) ? ` ${signo}` : signo);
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
    const contenido: Contenido = { clase: "plantilla", nombre: p.nombre, idioma: p.idioma, variables, texto: completar(p.cuerpo, variables) };
    // Una sin datos no tiene borrador propio hasta acá: si falla, tiene que volver a esta.
    cambiarEntrada(llave, { plantilla: { nombre: p.nombre, idioma: p.idioma, variables, clave } });
    enviar({ llave, conversacionId: detalle.id, yo, contenido, clave, vistoHasta, ultimoEntrante: detalle.ultimo_entrante_id, onEnviado });
  }

  function enviarAhora() {
    if (!libre) return;
    // Se lee en el momento: dos Enter seguidos llegan antes de volver a dibujar.
    const { borrador: b, envio: enVuelo } = leerEntrada(llave);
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
      const tope = b.archivo ? TOPES.pie : TOPES.texto;
      if (b.texto.trim().length > tope) return avisar(`${b.archivo ? "El texto que acompaña a un archivo" : "El mensaje"} admite hasta ${formatearNumero(tope)} caracteres.`);
      contenido = b.archivo ? { clase: "adjunto", archivo: b.archivo, texto: b.texto } : { clase: "texto", texto: b.texto };
    }
    enviar({ llave, conversacionId: detalle.id, yo, contenido, clave: modo === "nota" ? null : b.clave, vistoHasta, ultimoEntrante: detalle.ultimo_entrante_id, onEnviado });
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
      escribir({ texto: actual.slice(0, t.inicio) + texto + actual.slice(fin) }, t.inicio + texto.length);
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
      return true;
    }
    if (items.length && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      setActiva((elegida + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length);
      return true;
    }
    if ((e.key === "Enter" || e.key === "Tab") && !e.shiftKey) {
      // Mientras busca, Enter espera: si no, al cliente le llegaría «/env».
      if (fase === "cargando") return e.key === "Enter";
      if (!items.length) return false;
      void elegir(items[elegida], token);
      return true;
    }
    return false;
  }

  function alTeclear(e: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter que elige una letra o un ideograma en un teclado de composición no es «enviar».
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (teclaDeLista(e)) return e.preventDefault();
    if (e.key === "Escape") return e.currentTarget.blur();
    if (e.key !== "Enter" || e.shiftKey || e.altKey) return;
    if (esTactil() && !e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    if (!e.repeat) enviarAhora();
  }

  const motivo = motivoSinRespuesta(detalle, yo);
  if (!puedeResponder && !puedeAnotar) return <p className="shrink-0 border-t border-line bg-surface px-4 py-3 text-center text-sm text-muted-foreground">{motivo}</p>;

  const esNota = modo === "nota";
  const tope = esNota ? TOPES.nota : borrador.archivo ? TOPES.pie : TOPES.texto;
  const largo = valor.trim().length;
  const fallo = envio?.fase === "fallo";
  const enviando = envio?.fase === "enviando";
  const sinNada = esNota ? !largo : !largo && !borrador.archivo;
  const elegidaDe = plantilla && plantillas.plantillas?.find((p) => p.nombre === plantilla.nombre && p.idioma === plantilla.idioma);
  function reintentar() {
    if (fallo) return reintentarEnvio(llave, vistoHasta);
    // Lo que falló está en el otro campo: se lo muestra, y nunca sale lo que hay en este.
    if (aviso?.nota !== undefined && aviso.nota !== esNota) return enfocar(aviso.nota ? "nota" : "respuesta");
    if (libre) enviarAhora();
    else if (elegidaDe && !leerEntrada(llave).envio) enviarPlantilla(elegidaDe, plantilla!.variables);
  }

  return (
    <div ref={caja} data-redactor className="shrink-0 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] @md:px-4 @md:pb-4">
      {aviso?.sesion && (
        <div className="mb-2 overflow-hidden rounded-xl">
          <AvisoSesion onReintentar={reintentar} />
        </div>
      )}
      {!aviso?.sesion && (aviso || fallo) && (
        <div role="alert" className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-bad-soft px-3 py-2 text-sm text-bad-ink">
          <p className="min-w-0 flex-1 basis-52">{fallo ? `Antes de seguir: el mensaje anterior no salió${envio.motivo ? `. ${envio.motivo}` : "."}` : aviso!.texto}</p>
          {fallo && (
            <Button type="button" variant="ghost" size="sm" onClick={() => descartarEnvio(llave)}>
              Descartar
            </Button>
          )}
          {(fallo || aviso?.reintentar) && (
            <Button type="button" variant="outline" size="sm" onClick={reintentar}>
              <RotateCw aria-hidden />
              Reintentar
            </Button>
          )}
        </div>
      )}
      <div
        className={cn(
          "relative flex flex-col rounded-2xl border transition-colors focus-within:ring-2",
          esNota ? "border-dashed border-warn/60 bg-warn-soft focus-within:ring-warn/25" : "border-line bg-surface focus-within:border-primary focus-within:ring-primary/15",
          encima && "border-primary ring-2 ring-primary/40",
        )}
      >
        {token && <Sugerencias id={idLista} tipo={token.tipo} fase={fase} items={items} activa={elegida} onElegir={(s) => void elegir(s, token)} />}
        <div role="group" aria-label="A quién le escribís" className="flex flex-wrap items-center gap-1 px-2 pt-2">
          <Button type="button" variant="ghost" size="sm" aria-pressed={!esNota} disabled={!puedeResponder} onClick={() => enfocar("respuesta")} className={cn("font-semibold", !esNota && "bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary")}>
            Responder
          </Button>
          <Button type="button" variant="ghost" size="sm" aria-pressed={esNota} disabled={!puedeAnotar} onClick={() => enfocar("nota")} className={cn("font-semibold", esNota && "bg-warn/20 text-warn-ink hover:bg-warn/25 hover:text-warn-ink")}>
            <Lock aria-hidden />
            Nota interna
          </Button>
          {indicador && (
            <Etiqueta tono={indicador.tono} className={cn("ml-auto", indicador.tono === "neutro" && "[@media(max-height:30rem)]:hidden")}>
              {indicador.texto}
            </Etiqueta>
          )}
        </div>
        {motivo && <p className="px-3 pt-1.5 text-xs text-muted-foreground">{motivo}</p>}
        {(!puedeResponder || !libre) && borrador.texto.trim() && <TextoGuardado texto={borrador.texto} onPasar={puedeAnotar ? pasarANota : undefined} />}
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
        {!libre && !capacidades.plantillas && <p className="px-3 pt-2 pb-3 text-sm text-muted-foreground">Pasaron más de 24 horas desde el último mensaje del cliente: hay que esperar a que el cliente vuelva a escribir.</p>}
        {!libre && capacidades.plantillas && (
          <SelectorPlantilla
            lectura={plantillas}
            borrador={plantilla}
            ocupado={Boolean(envio)}
            onCambiar={(b) => cambiarEntrada(llave, { plantilla: b, aviso: aviso?.sesion ? aviso : null })}
            onEnviar={(p, variables) => enviarPlantilla(p, variables)}
          />
        )}
        {libre && (
          <>
            <textarea
              // Un campo por destinatario: ni «deshacer» ni una tecla de más pasan de la nota al cliente.
              key={modo}
              ref={area}
              rows={2}
              value={valor}
              aria-label={esNota ? "Nota interna" : "Mensaje para el cliente"}
              aria-autocomplete="list"
              aria-controls={token ? idLista : undefined}
              aria-activedescendant={token && items.length ? idDeOpcion(idLista, items[elegida]) : undefined}
              placeholder={esNota ? "Escribí una nota para tu equipo" : borrador.archivo ? "Agregá un texto, si querés" : "Escribí un mensaje"}
              onChange={(e) => {
                setCursor(e.target.selectionStart);
                setActiva(0);
                cambiarBorrador(llave, { [campo]: e.target.value, modo });
              }}
              onSelect={(e) => setCursor(e.currentTarget.selectionStart)}
              onKeyDown={alTeclear}
              onPaste={alPegar}
              className="field-sizing-content max-h-[min(14rem,35dvh)] min-h-16 pointer-coarse:min-h-11 w-full resize-none bg-transparent px-3 py-2 text-sm leading-relaxed outline-none placeholder:text-muted-foreground pointer-coarse:text-base"
            />
            <div className="flex items-center gap-1 px-2 pb-2">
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
              <p className="min-w-0 flex-1 truncate px-1 text-xs text-muted-foreground">
                {largo > tope * 0.9 ? (
                  <span className={cn(largo > tope && "font-semibold text-bad-ink")}>
                    {formatearNumero(largo)} de {formatearNumero(tope)}
                  </span>
                ) : esNota ? (
                  "Solo la ve tu equipo"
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
