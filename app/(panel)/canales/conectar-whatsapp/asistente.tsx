"use client";

import Link from "next/link";
import { useRef, useState, useSyncExternalStore, useTransition } from "react";
import { ArrowLeft, ArrowRight, Check, Copy } from "lucide-react";
import { Button, Campo, Input, Nota } from "@/components/ui";
import { PASOS, type Conectado, type FallaAlta, type NumeroEncontrado, type Paso } from "@/lib/alta-whatsapp-propia";
import { usePersona } from "../../persona";
import { buscarNumerosAction, conectarNumeroAction } from "./acciones";
import { CONTENIDO, CuerpoDePaso } from "./contenido";

type Avance = { paso: Paso; enWhatsapp: boolean };
const INICIO: Avance = { paso: "antes", enWhatsapp: false };
const AVISO = "conecta:alta-whatsapp";

/** Por dónde iba esta persona en este navegador. Solo el paso: el identificador y la clave nunca se guardan. */
function useAvance(persona: string): [Avance, (a: Avance) => void] {
  const clave = `${AVISO}:${persona}`;
  const crudo = useSyncExternalStore(
    (avisar) => {
      window.addEventListener(AVISO, avisar);
      return () => window.removeEventListener(AVISO, avisar);
    },
    () => {
      try {
        return window.localStorage.getItem(clave);
      } catch {
        return null;
      }
    },
    () => null,
  );
  // Sin lugar donde guardar (modo privado) igual avanza, dentro de esta visita.
  const [enMemoria, setEnMemoria] = useState<Avance | null>(null);
  let avance = enMemoria ?? INICIO;
  try {
    const g = crudo ? (JSON.parse(crudo) as Partial<Avance>) : null;
    if (!enMemoria && g && PASOS.includes(g.paso as Paso)) avance = { paso: g.paso as Paso, enWhatsapp: g.enWhatsapp === true };
  } catch {
    // Guardado roto: se empieza de nuevo.
  }
  return [
    avance,
    (a) => {
      setEnMemoria(a);
      try {
        window.localStorage.setItem(clave, JSON.stringify(a));
        window.dispatchEvent(new Event(AVISO));
      } catch {
        // Queda en memoria.
      }
    },
  ];
}

export function Asistente() {
  const persona = usePersona();
  const [{ paso, enWhatsapp }, guardar] = useAvance(persona);
  const [token, setToken] = useState("");
  const [secreto, setSecreto] = useState("");
  const [conectado, setConectado] = useState<Conectado | null>(null);
  const titulo = useRef<HTMLHeadingElement>(null);

  const pasos = PASOS.filter((p) => p !== "liberar" || enWhatsapp);
  const n = Math.max(0, pasos.indexOf(paso));
  const ir = (p: Paso, usa = enWhatsapp) => {
    guardar({ paso: p, enWhatsapp: usa });
    requestAnimationFrame(() => {
      titulo.current?.focus();
      titulo.current?.scrollIntoView({ block: "center" });
    });
  };

  if (conectado) return <Listo c={conectado} />;

  const contenido = paso === "antes" || paso === "conectar" ? null : CONTENIDO[paso];
  const falta = paso === "acceso" ? !token.trim() : paso === "clave" ? !secreto.trim() : false;

  return (
    <section aria-label="Asistente para conectar WhatsApp" className="flex flex-col gap-5 rounded-2xl border border-line bg-surface p-5 sm:p-7">
      <div className="flex flex-col gap-2">
        <p className="text-[13px] text-muted-foreground">Paso {n + 1} de {pasos.length}</p>
        <div role="progressbar" aria-label="Avance" aria-valuemin={1} aria-valuemax={pasos.length} aria-valuenow={n + 1} className="h-1.5 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-primary transition-[width] motion-reduce:transition-none" style={{ width: `${((n + 1) / pasos.length) * 100}%` }} />
        </div>
        <h2 ref={titulo} tabIndex={-1} className="mt-2 font-display text-xl font-semibold text-balance outline-none">
          {contenido?.titulo ?? (paso === "antes" ? "¿Qué número vas a conectar?" : "Elegí tu número")}
        </h2>
        {contenido ? <p className="text-sm text-muted-foreground">{contenido.porque}</p> : null}
      </div>

      {paso === "antes" ? (
        <Antes alElegir={(usa) => ir(usa ? "liberar" : "negocio", usa)} />
      ) : paso === "conectar" ? (
        <Conectar persona={persona} token={token} secreto={secreto} irA={ir} alConectar={(c) => { guardar(INICIO); setToken(""); setSecreto(""); setConectado(c); }} />
      ) : (
        <CuerpoDePaso c={CONTENIDO[paso]} />
      )}

      {paso === "acceso" ? (
        <Campo etiqueta="Identificador de acceso" ayuda="No se muestra ni se guarda en este navegador.">
          <Input type="password" autoComplete="new-password" spellCheck={false} className="font-mono" value={token} onChange={(e) => setToken(e.target.value)} />
        </Campo>
      ) : null}
      {paso === "clave" ? (
        <Campo etiqueta="Clave secreta de la app" ayuda="No se muestra ni se guarda en este navegador.">
          <Input type="password" autoComplete="new-password" spellCheck={false} className="font-mono" value={secreto} onChange={(e) => setSecreto(e.target.value)} />
        </Campo>
      ) : null}

      {paso === "antes" ? null : (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
          <Button type="button" variant="outline" onClick={() => ir(pasos[n - 1])}>
            <ArrowLeft aria-hidden />
            Atrás
          </Button>
          {paso === "conectar" ? null : (
            <Button type="button" disabled={falta} onClick={() => ir(pasos[n + 1])}>
              {paso === "acceso" || paso === "clave" ? "Continuar" : "Ya está, continuar"}
              <ArrowRight aria-hidden />
            </Button>
          )}
        </div>
      )}
      {paso !== "antes" && paso !== "conectar" ? (
        <p className="text-xs text-muted-foreground">Meta cambia seguido los nombres de sus botones. Si no ves uno igual, buscá el más parecido.</p>
      ) : null}
    </section>
  );
}

function Antes({ alElegir }: { alElegir: (enWhatsapp: boolean) => void }) {
  const OPCION = "flex flex-col gap-1 rounded-xl border border-line p-4 text-left outline-none hover:border-primary focus-visible:ring-2 focus-visible:ring-primary/30";
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <button type="button" className={OPCION} onClick={() => alElegir(false)}>
          <b>Uno nuevo o que no usa WhatsApp</b>
          <span className="text-[13.5px] text-muted-foreground">Lo más simple. Sirve un chip nuevo o una línea fija que reciba llamadas.</span>
        </button>
        <button type="button" className={OPCION} onClick={() => alElegir(true)}>
          <b>Ya lo uso en WhatsApp</b>
          <span className="text-[13.5px] text-muted-foreground">Se puede, pero hay que sacarlo de la app del celular y se pierden esos chats.</span>
        </button>
      </div>
      <div className="text-sm">
        <p className="font-semibold">Tené a mano</p>
        <ul className="mt-1 list-disc pl-5 text-muted-foreground">
          <li>tu cuenta de Facebook;</li>
          <li>el teléfono de ese número, para recibir un código;</li>
          <li>la dirección de la política de privacidad de tu negocio.</li>
        </ul>
      </div>
    </div>
  );
}

function Conectar({ persona, token, secreto, irA, alConectar }: { persona: string; token: string; secreto: string; irA: (p: Paso) => void; alConectar: (c: Conectado) => void }) {
  const [enCurso, empezar] = useTransition();
  const [numeros, setNumeros] = useState<NumeroEncontrado[] | null>(null);
  const [elegido, setElegido] = useState("");
  const [cuenta, setCuenta] = useState("");
  const [pin, setPin] = useState("");
  const [falla, setFalla] = useState<FallaAlta | null>(null);
  const claves = { access_token: token, app_secret: secreto };
  const numero = numeros?.find((x) => x.phone_number_id === elegido);
  const pidePin = numero !== undefined && (!numero.registrado || falla?.pide === "pin");

  // Al volver otro día se recuerda el paso, no las claves: hay que pegarlas de nuevo.
  if (!token.trim() || !secreto.trim()) {
    return (
      <div className="flex flex-col items-start gap-3">
        <Nota tono="info">Por seguridad no guardamos el identificador ni la clave secreta. Pegalos de nuevo para seguir; si no los tenés, generá otros.</Nota>
        <Button type="button" onClick={() => irA(token.trim() ? "clave" : "acceso")}>Pegar los datos</Button>
      </div>
    );
  }

  const buscar = () =>
    empezar(async () => {
      setFalla(null);
      const r = await buscarNumerosAction(persona, { ...claves, waba_id: cuenta });
      if ("error" in r) return setFalla(r);
      setNumeros(r.numeros);
      setElegido(r.numeros.length === 1 ? r.numeros[0].phone_number_id : "");
    });
  const conectar = () =>
    empezar(async () => {
      if (!numero) return;
      setFalla(null);
      const r = await conectarNumeroAction(persona, { ...claves, waba_id: numero.waba_id, phone_number_id: numero.phone_number_id, ...(pidePin ? { pin } : {}) });
      if ("error" in r) setFalla(r);
      else alConectar(r.conectado);
    });

  return (
    <div className="flex flex-col gap-4">
      {falla ? (
        <Nota tono="bad">
          <p>{falla.error}</p>
          {falla.recargar ? <button type="button" className="mt-1 font-semibold underline underline-offset-2" onClick={() => window.location.reload()}>Actualizar la página</button> : null}
          {falla.paso ? <button type="button" className="mt-1 font-semibold underline underline-offset-2" onClick={() => irA(falla.paso!)}>Llevame a ese paso</button> : null}
        </Nota>
      ) : null}

      {numeros === null ? (
        <>
          <p className="text-[14.5px]">Ya tenemos lo necesario. Buscamos en tu cuenta de Meta y vos elegís el número.</p>
          {falla?.pide === "cuenta" ? (
            <Campo etiqueta="Identificador de la cuenta de WhatsApp" ayuda="En Meta Business: Configuración → Cuentas → Cuentas de WhatsApp. Tocá tu cuenta y copiá el número que dice «Identificador».">
              <Input inputMode="numeric" autoComplete="off" className="font-mono" value={cuenta} onChange={(e) => setCuenta(e.target.value)} />
            </Campo>
          ) : null}
          <Button type="button" className="w-fit" disabled={enCurso} onClick={buscar}>{enCurso ? "Buscando en Meta…" : "Buscar mis números"}</Button>
        </>
      ) : (
        <>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm text-muted-foreground">Encontramos {numeros.length === 1 ? "este número" : `${numeros.length} números`}:</legend>
            {numeros.map((x) => (
              <label key={x.phone_number_id} className="flex cursor-pointer items-center gap-3 rounded-xl border border-line p-3 has-checked:border-primary has-focus-visible:ring-2 has-focus-visible:ring-primary/30">
                <input type="radio" name="numero" className="accent-primary" checked={elegido === x.phone_number_id} onChange={() => { setElegido(x.phone_number_id); setFalla(null); }} />
                <span>
                  <b className="tabular-nums">{x.telefono}</b>
                  {x.nombre ? <span className="text-muted-foreground"> · {x.nombre}</span> : null}
                  {x.verificado ? null : <span className="block text-[13px] text-warn">Falta verificarlo en Meta con el código.</span>}
                </span>
              </label>
            ))}
          </fieldset>
          {pidePin ? (
            <Campo etiqueta="PIN de 6 números" ayuda="Protege tu número. Si ya tenía verificación en dos pasos en WhatsApp, poné ese PIN. Si no, inventá uno y anotalo: Meta puede volver a pedirlo.">
              <Input inputMode="numeric" autoComplete="off" maxLength={6} className="max-w-40 font-mono tracking-[0.3em]" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />
            </Campo>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button type="button" disabled={enCurso || !numero || (pidePin && pin.length !== 6)} onClick={conectar}>{enCurso ? "Conectando con Meta…" : "Conectar este número"}</Button>
            <Button type="button" variant="outline" disabled={enCurso} onClick={buscar}>Buscar de nuevo</Button>
          </div>
        </>
      )}
    </div>
  );
}

function Copiable({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <div className="flex flex-col gap-1">
      <span className="text-[13px] font-medium">{etiqueta}</span>
      <div className="flex items-start gap-2">
        <code className="min-w-0 flex-1 rounded-lg border border-line bg-muted px-3 py-2 font-mono text-[12.5px] break-all select-all">{valor}</code>
        <Button type="button" variant="outline" aria-label={`Copiar ${etiqueta.toLowerCase()}`} onClick={() => navigator.clipboard.writeText(valor).then(() => setCopiado(true), () => setCopiado(false))}>
          {copiado ? <Check aria-hidden /> : <Copy aria-hidden />}
          {copiado ? "Copiado" : "Copiar"}
        </Button>
      </div>
    </div>
  );
}

function Listo({ c }: { c: Conectado }) {
  const manual = !c.avisos_listos;
  return (
    <section aria-label="Número conectado" className="flex flex-col gap-5 rounded-2xl border border-line bg-surface p-5 sm:p-7">
      <div role="status">
        <Nota tono={manual ? "warn" : "ok"}>
          <b>{manual ? `Casi: ${c.telefono} ya puede enviar. Falta un paso para recibir.` : `Conectado: ${c.telefono}`}</b>
          {c.nombre_verificado ? ` (${c.nombre_verificado})` : ""}
        </Nota>
      </div>
      {c.avisos.map((a) => <Nota tono="warn" key={a}>{a}</Nota>)}
      {manual && c.configurar?.url ? (
        <div className="flex flex-col gap-4 text-[14.5px]">
          <h2 className="font-display text-lg font-semibold">Decile a Meta dónde avisarnos</h2>
          <p className="text-muted-foreground">No pudimos hacerlo solos: Meta no lo permitió o esa aplicación ya le avisa a otro sistema. Si ya la usa otro sistema, al cambiarla ese deja de recibir.</p>
          <ol className="flex list-decimal flex-col gap-2 pl-5">
            <li>En tu aplicación de Meta abrí WhatsApp → <b>Configuración</b>.</li>
            <li>En «Webhook», pegá estos dos datos y tocá <b>Verificar y guardar</b>.</li>
            <li>En la lista de campos, activá <b>messages</b>.</li>
          </ol>
          <Copiable etiqueta="URL de devolución de llamada" valor={c.configurar.url} />
          <Copiable etiqueta="Token de verificación" valor={c.configurar.token} />
        </div>
      ) : null}
      {manual && !c.configurar?.url ? <Nota tono="bad">Falta un dato de nuestro lado para recibir los mensajes. Escribinos y lo completamos: no tenés que repetir nada.</Nota> : null}
      <div className="text-[14.5px]">
        <h2 className="font-display text-lg font-semibold">Para terminar</h2>
        <ol className="mt-2 flex list-decimal flex-col gap-2 pl-5">
          <li>Desde otro teléfono, mandá «hola» a {c.telefono}. Tiene que aparecer en tu bandeja.</li>
          <li>
            Cargá un medio de pago en{" "}
            <a className="font-semibold text-primary underline underline-offset-2" href="https://business.facebook.com/latest/settings/whatsapp_account" target="_blank" rel="noopener noreferrer">tu cuenta de Meta</a>.
            Lo pide para escribirles vos primero a tus clientes, por ejemplo con recordatorios.
          </li>
        </ol>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button asChild><Link href="/bandeja">Ir a la bandeja</Link></Button>
        <Button asChild variant="outline"><Link href="/bot">Preparar el bot</Link></Button>
      </div>
    </section>
  );
}
