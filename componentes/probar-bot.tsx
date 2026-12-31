"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { XIcon } from "lucide-react";
import { Button, Input, Nota } from "@/components/ui";

export type MensajeDePrueba = { de: "cliente" | "bot"; texto: string };
/** Los pasos de la compra ya simulados: se devuelven tal cual en el mensaje siguiente. */
export type CompraDePrueba = { unidades: number; entrega: boolean; pago: boolean; nombre: boolean };
export type RespuestaDePrueba = {
  compra?: CompraDePrueba;
  texto: string | null;
  deriva: boolean;
  regla?: { cuando: string; equipo: string | null } | null;
  aviso: string | null;
  fotos: { url: string | null; texto: string }[];
  usadas: { nombre: string; etiqueta: string; simulada: boolean }[];
  sin_respaldo: string[];
};
export type ResultadoDePrueba = { respuesta: RespuestaDePrueba } | { error: string; recargar?: boolean };
export type ProbarBot = (formData: FormData, mensajes: MensajeDePrueba[], compra?: CompraDePrueba) => Promise<ResultadoDePrueba>;

type Entrada = { de: "cliente"; texto: string } | { de: "bot"; r: RespuestaDePrueba };

const EJEMPLOS = ["¿Dónde están y a qué hora atienden?", "Tengo un reclamo", "Quiero hablar con una persona"];
/** La API acepta 20: con más, viajan los últimos. */
const MAX_MENSAJES = 20;

/** La charla tal como la leería el modelo: lo que armó el sistema (sin texto) no viaja. */
export const paraEnviar = (charla: Entrada[]): MensajeDePrueba[] =>
  charla
    .flatMap((e): MensajeDePrueba[] => {
      if (e.de === "cliente") return [e];
      const texto = [...e.r.fotos.map((f) => f.texto), e.r.texto ?? ""].filter(Boolean).join("\n");
      return texto ? [{ de: "bot", texto: texto.slice(0, 4000) }] : [];
    })
    .slice(-MAX_MENSAJES);

/**
 * Chat de prueba al costado del formulario: cada mensaje viaja con lo que está escrito en pantalla en ese momento, sin guardarlo.
 * No es un diálogo modal: se puede seguir editando mientras está abierto. Va fuera del `<form>`.
 */
export function ProbarBot({ leerFormulario, probar, alCerrar, equipos = [] }: { /** Vacío si el reparto por equipo está apagado: la prueba no promete un equipo que no rige. */ equipos?: { clave: string; nombre: string }[]; leerFormulario: () => FormData | null; probar: ProbarBot; alCerrar: () => void }) {
  const [charla, setCharla] = useState<Entrada[]>([]);
  const [texto, setTexto] = useState("");
  const [esperando, setEsperando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Una respuesta que llega después de «Empezar de nuevo» es de otra charla.
  const vuelta = useRef(0);
  const entrada = useRef<HTMLInputElement>(null);
  const final = useRef<HTMLDivElement>(null);
  useEffect(() => {
    entrada.current?.focus();
  }, []);
  // Con llaves: en Chrome `scrollIntoView` devuelve una promesa y React la llamaría como limpieza del efecto.
  useEffect(() => {
    final.current?.scrollIntoView?.({ block: "end" });
  }, [charla, esperando]);

  const enviar = async (mensaje: string) => {
    const formulario = leerFormulario();
    const limpio = mensaje.trim();
    if (!limpio || esperando || !formulario) return;
    const mia = vuelta.current;
    const nueva: Entrada[] = [...charla, { de: "cliente", texto: limpio }];
    setCharla(nueva);
    setTexto("");
    setError(null);
    setEsperando(true);
    // El botón se deshabilita al enviar y perdería el foco.
    entrada.current?.focus();
    const r = await probar(formulario, paraEnviar(nueva), charla.findLast((e) => e.de === "bot")?.r.compra).catch((): ResultadoDePrueba => ({ error: "No pudimos probar el bot ahora. Probá de nuevo en un momento." }));
    if (mia !== vuelta.current) return;
    setEsperando(false);
    if ("error" in r) {
      // El mensaje vuelve al campo: se puede reintentar sin escribirlo otra vez.
      setCharla(charla);
      setTexto(limpio);
      setError(r.error);
    } else setCharla([...nueva, { de: "bot", r: r.respuesta }]);
  };
  const deNuevo = () => {
    vuelta.current++;
    setCharla([]);
    setError(null);
    setEsperando(false);
    entrada.current?.focus();
  };
  const alEnviar = (e: FormEvent) => {
    e.preventDefault();
    void enviar(texto);
  };

  return (
    <aside aria-label="Probar el bot" onKeyDown={(e) => { if (e.key === "Escape") alCerrar(); }} className="fixed inset-y-0 right-0 z-40 flex w-full flex-col border-l border-line bg-background text-ink shadow-xl sm:w-96">
      <div className="flex items-start justify-between gap-3 border-b border-line py-3 pr-2 pl-4">
        <div className="min-w-0">
          <h2 className="text-base font-semibold">Probar el bot</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">Usa lo que está en pantalla, aunque no lo hayas guardado. No le llega a ningún cliente ni crea pedidos.</p>
        </div>
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Cerrar" onClick={alCerrar}>
          <XIcon aria-hidden />
        </Button>
      </div>
      <div role="log" aria-label="Charla de prueba" className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain p-4">
        {charla.length === 0 ? (
          <div className="flex flex-col items-start gap-2">
            <p className="text-sm text-muted-foreground">Escribí como si fueras un cliente nuevo, o empezá con una de estas:</p>
            {EJEMPLOS.map((e) => (
              <Button key={e} type="button" variant="outline" className="h-auto py-2 text-left whitespace-normal" disabled={esperando} onClick={() => void enviar(e)}>
                {e}
              </Button>
            ))}
          </div>
        ) : null}
        {charla.map((e, i) =>
          e.de === "cliente" ? (
            <p key={i} className="max-w-[85%] self-end rounded-xl bg-primary px-3 py-2 text-sm whitespace-pre-wrap text-primary-foreground [overflow-wrap:anywhere]">{e.texto}</p>
          ) : (
            <RespuestaDelBot key={i} r={e.r} equipos={equipos} />
          ),
        )}
        {esperando ? <p className="text-sm text-muted-foreground">Escribiendo…</p> : null}
        <div ref={final} />
      </div>
      <form onSubmit={alEnviar} className="flex flex-col gap-2 border-t border-line p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {error ? <Nota tono="bad">{error}</Nota> : null}
        <div className="flex gap-2">
          <Input ref={entrada} value={texto} maxLength={1000} onChange={(e) => setTexto(e.target.value)} aria-label="Mensaje de prueba" placeholder="Escribí un mensaje" autoComplete="off" />
          <Button type="submit" disabled={esperando || !texto.trim()}>Enviar</Button>
        </div>
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">Cada mensaje es una consulta de IA.</p>
          <Button type="button" variant="ghost" size="sm" onClick={deNuevo} disabled={charla.length === 0}>Empezar de nuevo</Button>
        </div>
      </form>
    </aside>
  );
}

/** La negrita de WhatsApp: `*así*`. */
const conNegrita = (texto: string) => texto.split(/(?<![\p{L}\p{N}*])\*(\S(?:[^*\n]*\S)?)\*(?![\p{L}\p{N}*])/u).map((parte, i) => (i % 2 ? <strong key={i} className="font-semibold">{parte}</strong> : parte));

function RespuestaDelBot({ r, equipos }: { r: RespuestaDePrueba; equipos: { clave: string; nombre: string }[] }) {
  const consultadas = r.usadas.filter((u) => !u.simulada && !u.nombre.startsWith("derivar_")).map((u) => u.etiqueta);
  const equipo = equipos.find((e) => e.clave === r.regla?.equipo)?.nombre;
  const simuladas = r.usadas.filter((u) => u.simulada).map((u) => u.etiqueta);
  return (
    <div className="flex max-w-[90%] flex-col gap-2 self-start">
      {r.fotos.map((f, i) => (
        <figure key={i} className="overflow-hidden rounded-xl border border-line bg-card">
          {/* La imagen es de la tienda de la empresa: un dominio que Next no conoce de antemano. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {f.url ? <img src={f.url} alt="" className="max-h-44 w-full object-contain" onError={(e) => { e.currentTarget.hidden = true; }} /> : null}
          <figcaption className="px-3 py-2 text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">{conNegrita(f.texto)}</figcaption>
        </figure>
      ))}
      {r.texto ? <p className="rounded-xl border border-line bg-card px-3 py-2 text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">{conNegrita(r.texto)}</p> : null}
      {r.aviso ? <p className="rounded-xl border border-dashed border-line px-3 py-2 text-sm text-muted-foreground">{r.aviso}</p> : null}
      <div className="flex flex-col gap-1 text-xs text-muted-foreground">
        {r.regla ? <p className="font-medium text-ink">Se cumplió tu regla: cuando el cliente {r.regla.cuando}.</p> : null}
        {r.deriva ? <p>Acá la conversación pasa a una persona{equipo ? ` del equipo ${equipo}` : ""}.</p> : null}
        {consultadas.length > 0 ? <p>Consultó: {consultadas.join(", ")}</p> : null}
        {simuladas.length > 0 ? <p>Simulado, no se hizo: {simuladas.join(", ")}</p> : null}
        {r.sin_respaldo.length > 0 ? <p className="font-medium text-warn-ink">Revisá: {r.sin_respaldo.join(", ")} no sale de tu tienda ni de tus textos.</p> : null}
      </div>
    </div>
  );
}
