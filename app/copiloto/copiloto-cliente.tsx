"use client";

import { useEffect, useState } from "react";
import { Button, Campo, Nota, Textarea } from "@/components/ui";
import { abrirEntrar } from "./entrar-popup";
import { TEXTOS, copiarTexto, esBloqueoCopiloto, parsearContextoChatwoot, textoDeErrorCopiloto, type ContextoChatwoot, type ContextoCopiloto, type Sugerencia } from "@/lib/copiloto";

type Respuesta<T> = { ok: true; datos: T } | { ok: false; status: number; codigo: string | null };

async function pedir<T>(url: string, cuerpo?: unknown): Promise<Respuesta<T>> {
  try {
    const r = await fetch(url, cuerpo === undefined ? undefined : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });
    if (r.ok) return { ok: true, datos: (r.status === 204 ? null : await r.json()) as T };
    let codigo: string | null = null;
    try {
      const c = (await r.json()) as { codigo?: unknown };
      codigo = typeof c.codigo === "string" ? c.codigo : null;
    } catch {
      // sin cuerpo
    }
    return { ok: false, status: r.status, codigo };
  } catch {
    return { ok: false, status: 0, codigo: null };
  }
}

const dinero = (n: number, moneda: string) => `${new Intl.NumberFormat("es-PY", { maximumFractionDigits: 0 }).format(n)} ${moneda}`;
const fecha = (iso: string | null) => (iso ? iso.slice(0, 10) : "—");

function Bloque({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5 border-b border-line pb-3">
      <h2 className="font-mono text-[11px] font-medium tracking-[0.12em] text-muted-foreground uppercase">{titulo}</h2>
      {children}
    </section>
  );
}

/** El copiloto: pide el contexto a Chatwoot (postMessage), lo muestra y genera una sugerencia que se copia o se envía. Nunca «Insertar». */
export function CopilotoCliente({ origenChatwoot }: { origenChatwoot: string }) {
  const [ctx, setCtx] = useState<ContextoChatwoot | null>(null);

  // Popup del login: se cierra solo al volver a /copiloto.
  useEffect(() => {
    if (window.opener && window.parent === window) window.close();
  }, []);

  useEffect(() => {
    const alRecibir = (ev: MessageEvent) => {
      const c = parsearContextoChatwoot(ev, origenChatwoot);
      if (c) setCtx((previo) => (previo && previo.cwId === c.cwId && previo.cuenta === c.cuenta && previo.agente === c.agente ? previo : c));
    };
    window.addEventListener("message", alRecibir);
    window.parent.postMessage("chatwoot-dashboard-app:fetch-info", "*");
    return () => window.removeEventListener("message", alRecibir);
  }, [origenChatwoot]);

  // `key`: al cambiar de conversación se empieza de cero (nada de lo de la anterior se arrastra).
  return <PanelCopiloto key={ctx ? `${ctx.cuenta}-${ctx.cwId}-${ctx.agente}` : "sin-contexto"} ctx={ctx} />;
}

function PanelCopiloto({ ctx }: { ctx: ContextoChatwoot | null }) {
  const [contexto, setContexto] = useState<ContextoCopiloto | null>(null);
  const [errorContexto, setErrorContexto] = useState<string | null>(null);
  const [sinSesion, setSinSesion] = useState(false);
  const [indicacion, setIndicacion] = useState("");
  const [generando, setGenerando] = useState(false);
  const [sugerencia, setSugerencia] = useState<Sugerencia | null>(null);
  const [texto, setTexto] = useState("");
  const [errorSugerencia, setErrorSugerencia] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ tono: "ok" | "bad"; texto: string } | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  /** Fuera del plan o clave propia rechazada: pedir otra sugerencia daría el mismo error. */
  const [bloqueado, setBloqueado] = useState(false);

  useEffect(() => {
    if (!ctx) return;
    let vigente = true;
    void pedir<ContextoCopiloto>(`/copiloto/api/contexto?cuenta=${ctx.cuenta}&cw_id=${ctx.cwId}&agente=${ctx.agente}`).then((r) => {
      if (!vigente) return;
      if (r.ok) setContexto(r.datos);
      else {
        if (r.status === 401) setSinSesion(true);
        if (esBloqueoCopiloto(r.status, r.codigo)) setBloqueado(true);
        setErrorContexto(textoDeErrorCopiloto(r.status, r.codigo, "No pudimos cargar los datos del cliente."));
      }
    });
    return () => {
      vigente = false;
    };
  }, [ctx]);

  const sugerir = async () => {
    if (!ctx) return;
    setGenerando(true);
    setErrorSugerencia(null);
    setAviso(null);
    setConfirmando(false);
    const r = await pedir<Sugerencia>("/copiloto/api/sugerencia", { cuenta: ctx.cuenta, cw_id: ctx.cwId, agente: ctx.agente, indicacion });
    setGenerando(false);
    if (r.ok) {
      setSugerencia(r.datos);
      setTexto(r.datos.texto);
      return;
    }
    if (r.status === 401) setSinSesion(true);
    if (esBloqueoCopiloto(r.status, r.codigo)) setBloqueado(true);
    setErrorSugerencia(textoDeErrorCopiloto(r.status, r.codigo, TEXTOS.falloLlm));
  };

  const copiar = async () => {
    if (!sugerencia) return;
    if (await copiarTexto(texto)) {
      setAviso({ tono: "ok", texto: "Copiado. Pegalo en la respuesta." });
      void pedir("/copiloto/api/accion", { uso_id: sugerencia.uso_id });
    } else setAviso({ tono: "bad", texto: "No pudimos copiar. Seleccioná el texto y copialo a mano." });
  };

  const enviar = async () => {
    if (!ctx || !sugerencia) return;
    setEnviando(true);
    const r = await pedir<{ mensaje_id: string }>("/copiloto/api/enviar", { cuenta: ctx.cuenta, cw_id: ctx.cwId, agente: ctx.agente, uso_id: sugerencia.uso_id, texto });
    setEnviando(false);
    setConfirmando(false);
    if (r.ok) {
      setAviso({ tono: "ok", texto: "Mensaje enviado al cliente." });
      setSugerencia(null);
      setTexto("");
    } else setAviso({ tono: "bad", texto: textoDeErrorCopiloto(r.status, r.codigo, "No pudimos enviar el mensaje. Probá de nuevo.", "enviar") });
  };

  if (sinSesion) {
    return (
      <main className="flex min-h-dvh flex-col justify-center gap-4 p-4">
        <Nota tono="warn">Tu sesión de Novasis Conecta venció.</Nota>
        <div>
          <Button type="button" onClick={abrirEntrar}>
            Entrar de nuevo
          </Button>
        </div>
      </main>
    );
  }

  const erp = contexto?.erp ?? null;
  const cliente = erp?.cliente ?? null;
  const saldo = contexto?.saldo_visible ? (cliente?.saldo ?? null) : null;

  return (
    <main className="@container flex flex-col gap-4 p-3 text-sm">
      <h1 className="font-display text-base font-semibold text-ink">Copiloto</h1>
      {!ctx ? <p className="text-muted-foreground">Esperando los datos de la conversación…</p> : null}
      {errorContexto ? <Nota tono="bad">{errorContexto}</Nota> : null}

      {contexto ? (
        <div className="flex flex-col gap-3">
          {contexto.aviso === "ERP_NO_DISPONIBLE" ? <Nota tono="warn">{TEXTOS.erpNoDisponible}</Nota> : null}
          {contexto.aviso === "SIN_TECHO" ? <Nota tono="warn">{TEXTOS.sinTecho}</Nota> : null}

          {erp ? (
            <Bloque titulo={cliente ? "Cliente" : erp.lead ? "Lead" : "Contacto nuevo"}>
              {cliente ? (
                <>
                  <p className="font-medium text-ink">{cliente.nombre}</p>
                  <p className="text-muted-foreground">
                    {cliente.ruc_enmascarado ? `RUC ${cliente.ruc_enmascarado} · ` : ""}Última compra: {fecha(cliente.ultima_compra)}
                    {cliente.vendedor ? ` · Vendedor: ${cliente.vendedor}` : ""}
                  </p>
                </>
              ) : erp.lead ? (
                <p className="text-ink">
                  Estado: {erp.lead.estado}
                  {erp.lead.vendedor ? ` · Vendedor: ${erp.lead.vendedor}` : ""}
                </p>
              ) : (
                <p className="text-muted-foreground">Todavía no está en el CRM.</p>
              )}
              {contexto.ficha_url ? (
                <a className="text-primary underline" href={contexto.ficha_url} target="_blank" rel="noreferrer">
                  Abrir ficha en Novasis
                </a>
              ) : null}
            </Bloque>
          ) : null}

          {saldo ? (
            <Bloque titulo="Saldo y crédito">
              <p className="text-ink">Saldo pendiente: {dinero(saldo.saldo_pendiente, saldo.moneda)}</p>
              {saldo.limite_credito !== null ? <p className="text-muted-foreground">Límite de crédito: {dinero(saldo.limite_credito, saldo.moneda)}</p> : null}
            </Bloque>
          ) : null}

          {erp && erp.pedidos.length > 0 ? (
            <Bloque titulo="Últimos pedidos">
              <ul className="flex flex-col gap-1">
                {erp.pedidos.map((p) => (
                  <li key={p.codigo} className="flex justify-between gap-2">
                    <span className="text-ink">
                      {p.codigo} · {fecha(p.fecha)} · {p.estado}
                    </span>
                    <span className="font-mono text-muted-foreground">{dinero(p.total, p.moneda)}</span>
                  </li>
                ))}
              </ul>
            </Bloque>
          ) : null}

          {erp?.oportunidades && erp.oportunidades.length > 0 ? (
            <Bloque titulo="Oportunidades abiertas">
              <ul className="flex flex-col gap-1">
                {erp.oportunidades.map((o, i) => (
                  <li key={`${o.titulo}-${i}`} className="text-ink">
                    {o.titulo} · {o.etapa}
                    {o.valor !== null ? ` · ${new Intl.NumberFormat("es-PY", { maximumFractionDigits: 0 }).format(o.valor)}` : ""}
                  </li>
                ))}
              </ul>
            </Bloque>
          ) : null}

          {contexto.conecta.resumenes.length > 0 ? (
            <Bloque titulo="Conversaciones anteriores">
              <ul className="flex flex-col gap-2">
                {contexto.conecta.resumenes.map((r, i) => (
                  <li key={`${r.fin}-${i}`}>
                    <p className="text-xs text-muted-foreground">
                      {fecha(r.fin)}
                      {r.intencion ? ` · ${r.intencion}` : ""} · {r.resultado}
                    </p>
                    <p className="text-ink">{r.resumen}</p>
                  </li>
                ))}
              </ul>
            </Bloque>
          ) : null}
        </div>
      ) : null}

      {ctx ? (
        <section className="flex flex-col gap-3">
          <Campo etiqueta="Indicación" ayuda="Opcional: qué querés que tenga la respuesta (hasta 300 caracteres).">
            <Textarea rows={2} maxLength={300} value={indicacion} onChange={(e) => setIndicacion(e.target.value)} />
          </Campo>
          <div>
            <Button type="button" onClick={sugerir} disabled={generando || bloqueado}>
              {generando ? "Pensando…" : "Sugerir respuesta"}
            </Button>
          </div>
          {errorSugerencia ? (
            <Nota tono="bad">
              <p>{errorSugerencia}</p>
              {errorSugerencia === TEXTOS.falloLlm ? (
                <Button type="button" size="sm" variant="outline" className="mt-2" onClick={sugerir}>
                  Probar de nuevo
                </Button>
              ) : null}
            </Nota>
          ) : null}

          {sugerencia ? (
            <div className="flex flex-col gap-2">
              {sugerencia.no_verificados.length > 0 ? (
                <Nota tono="warn">
                  <p>Revisá estos datos antes de usar el texto:</p>
                  <ul>
                    {sugerencia.no_verificados.map((n) => (
                      <li key={n}>
                        <mark className="rounded bg-warn-soft px-1 text-warn-ink">{n}</mark> <span className="text-xs">no verificado</span>
                      </li>
                    ))}
                  </ul>
                </Nota>
              ) : null}
              <Campo etiqueta="Respuesta sugerida">
                <Textarea rows={6} maxLength={4096} value={texto} onChange={(e) => setTexto(e.target.value)} />
              </Campo>
              {confirmando ? (
                <div role="alertdialog" aria-label="Confirmar envío" className="flex flex-col gap-2 rounded-md border border-line p-2">
                  <p className="text-ink">{TEXTOS.confirmarEnvio}</p>
                  <div className="flex gap-2">
                    <Button type="button" size="sm" onClick={enviar} disabled={enviando || !texto.trim()}>
                      {enviando ? "Enviando…" : "Sí, enviar"}
                    </Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => setConfirmando(false)} disabled={enviando}>
                      Cancelar
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex gap-2">
                  <Button type="button" onClick={copiar} disabled={!texto.trim()}>
                    Copiar
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setConfirmando(true)} disabled={!texto.trim()}>
                    Enviar
                  </Button>
                </div>
              )}
            </div>
          ) : null}
          {aviso ? (
            <div role="status">
              <Nota tono={aviso.tono}>{aviso.texto}</Nota>
            </div>
          ) : null}
        </section>
      ) : null}
    </main>
  );
}
