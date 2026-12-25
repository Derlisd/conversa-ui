"use client";

import { ArrowRight, CircleAlert } from "lucide-react";
import { Button } from "@/components/ui";
import { aQuien, textoDeEnvio } from "@/lib/bandeja/envio";
import { entradasDe, useVersionEntradas, type Entrada } from "@/lib/bandeja/redactor";

function pendienteDe({ envio, aviso, falloEnHilo, reintentos }: Entrada): { nombre: string | null; texto: string } | null {
  if (envio && envio.fase !== "enviando") return { nombre: envio.nombre, texto: textoDeEnvio(envio, true) };
  if (aviso?.fallido) return { nombre: aviso.fallido.nombre, texto: textoDeEnvio(aviso.fallido, true) };
  if (falloEnHilo) return { nombre: falloEnHilo.nombre, texto: `Tu mensaje ${aQuien(falloEnHilo.nombre)} no salió.` };
  if (aviso?.perdido) return { nombre: null, texto: aviso.texto };
  if (Object.values(reintentos ?? {}).some((r) => r.fase === "incierto")) return { nombre: null, texto: "No sabemos si salió el mensaje que volviste a enviar. Lo estamos comprobando." };
  return null;
}

/** Lo que no salió (o espera una decisión) en una conversación que no es la abierta. Queda hasta que se resuelva ahí. */
export function AvisosEnvios({ yo, abierta, onIr }: { yo: string; abierta: string | null; onIr(id: string): void }) {
  useVersionEntradas();
  const pendientes = entradasDe(yo).flatMap(([id, e]) => {
    const p = id === abierta ? null : pendienteDe(e);
    return p ? [{ id, ...p }] : [];
  });
  if (!pendientes.length) return null;
  return (
    <ul className="max-h-[25dvh] shrink-0 divide-y divide-bad/20 overflow-y-auto bg-bad-soft text-sm text-bad-ink">
      {pendientes.map(({ id, nombre, texto }) => (
        <li key={id} role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2">
          <CircleAlert aria-hidden className="size-4 shrink-0" />
          <p className="min-w-0 flex-1 basis-52 font-medium break-words">{texto}</p>
          <Button type="button" variant="outline" size="sm" aria-label={`Ir a la conversación con ${nombre ?? "el cliente"}`} onClick={() => onIr(id)}>
            Ir a la conversación
            <ArrowRight aria-hidden />
          </Button>
        </li>
      ))}
    </ul>
  );
}
