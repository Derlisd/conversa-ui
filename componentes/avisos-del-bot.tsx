"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CircleAlert, OctagonAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { type AvisoBot, avisosDe } from "@/lib/avisos-bot";
import { destinoDe } from "@/lib/diagnostico-bot";

const CADA_MS = 60_000;
/** Con algo roto se mira más seguido: el primer pedido hace que se revise de nuevo y el siguiente trae el resultado. */
const CON_AVISOS_MS = 20_000;
const A_LA_VISTA = 2;

/** `null`: no se pudo saber, queda lo que estaba. Con la sesión de otra persona no se muestra nada. */
async function pedirAvisos(persona: string): Promise<AvisoBot[] | null> {
  try {
    const r = await fetch("/bandeja/api/avisos-bot", { headers: { "X-Bandeja-Persona": persona }, cache: "no-store" });
    if (r.status === 401) return [];
    return r.status === 200 ? avisosDe(await r.json()) : null;
  } catch {
    return null;
  }
}

/** Lo que dejó de funcionar del bot, en cualquier pantalla. Se vuelve a mirar solo y al cambiar de pantalla: cuando se arregla, se va solo. */
function useAvisosDelBot(persona: string, ruta?: string): AvisoBot[] {
  const [avisos, setAvisos] = useState<AvisoBot[]>([]);
  useEffect(() => {
    let vigente = true;
    let reloj: ReturnType<typeof setTimeout>;
    let cada = CADA_MS;
    const mirar = async () => {
      clearTimeout(reloj);
      if (document.visibilityState === "visible") {
        const a = await pedirAvisos(persona);
        if (!vigente) return;
        if (a) {
          setAvisos(a);
          cada = a.length > 0 ? CON_AVISOS_MS : CADA_MS;
        }
      }
      clearTimeout(reloj);
      reloj = setTimeout(mirar, cada);
    };
    void mirar();
    document.addEventListener("visibilitychange", mirar);
    return () => {
      vigente = false;
      clearTimeout(reloj);
      document.removeEventListener("visibilitychange", mirar);
    };
  }, [persona, ruta]);
  return avisos;
}

/** `sinCanales`: en la bandeja, el canal caído ya tiene su propio aviso. */
export function AvisosDelBot({ persona, sinCanales = false, ruta, className = "" }: { persona: string; sinCanales?: boolean; ruta?: string; className?: string }) {
  const todos = useAvisosDelBot(persona, ruta);
  const avisos = sinCanales ? todos.filter((a) => !a.clave.startsWith("CANAL:")) : todos;
  if (avisos.length === 0) return null;
  const mas = avisos.length - A_LA_VISTA;
  return (
    <ul className={`shrink-0 divide-y divide-line overflow-hidden text-sm ${className}`}>
      {avisos.slice(0, A_LA_VISTA).map((a, i) => {
        const frena = a.gravedad === "FRENA";
        const Icono = frena ? OctagonAlert : CircleAlert;
        const destino = destinoDe(a.ir);
        const directo = destino && !destino.href.startsWith("#") ? destino : null;
        return (
          <li key={a.id} role="alert" className={`flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 ${frena ? "bg-bad-soft text-bad-ink" : "bg-warn-soft text-warn-ink"}`}>
            <Icono aria-hidden className="size-4 shrink-0" />
            <p className="min-w-0 flex-1 basis-52 break-words">
              <strong className="font-semibold">{a.titulo}.</strong> {a.detalle}
            </p>
            <Link href={directo?.href ?? "/bot"} className="rounded font-medium underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-primary">
              {directo?.texto ?? "Ver el bot"}
            </Link>
            {mas > 0 && i === A_LA_VISTA - 1 && (
              <Link href="/bot" className="rounded font-medium underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-primary">
                y {mas} más
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** En el panel. En «Bot» no: ya lo dice el diagnóstico, con lo que hay que hacer. */
export function AvisosDelBotEnElPanel({ persona }: { persona: string }) {
  const ruta = usePathname();
  return ruta === "/bot" ? null : <AvisosDelBot persona={persona} ruta={ruta} className="mb-4 rounded-xl" />;
}
