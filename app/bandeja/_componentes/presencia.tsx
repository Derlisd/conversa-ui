"use client";

import { Eye, PencilLine } from "lucide-react";
import { useContext, useEffect, useSyncExternalStore } from "react";
import { ContextoPresencia, fraseDePresencia, usePresenciaDeConversaciones } from "@/lib/bandeja/presencia";

const SIN_NOMBRES = { suscribir: () => () => undefined, version: () => 0 };

/** Quién más está en esa conversación, ya redactado. */
function useFrase(id: string) {
  const senales = usePresenciaDeConversaciones([id]).get(id);
  const nombres = useContext(ContextoPresencia)?.nombres;
  const { suscribir, version } = nombres ?? SIN_NOMBRES;
  useSyncExternalStore(suscribir, version, version);
  const personas = [...new Set([...(senales?.viendo ?? []), ...(senales?.escribiendo ?? [])])].join(" ");
  useEffect(() => {
    if (personas) void nombres?.asegurar({ personas: personas.split(" ") });
  }, [nombres, personas]);
  if (!senales || !nombres) return null;
  const texto = fraseDePresencia(senales, (persona) => nombres.nombre("personas", persona));
  return texto && { texto, Icono: senales.escribiendo.length ? PencilLine : Eye };
}

export function PresenciaEnFila({ id }: { id: string }) {
  const frase = useFrase(id);
  if (!frase) return null;
  return (
    <span role="img" aria-label={frase.texto} className="shrink-0 self-center text-info-ink">
      <frase.Icono aria-hidden className="size-3.5" />
    </span>
  );
}

/** Entre el hilo y el redactor: se ve justo antes de contestar encima de otra persona. */
export function PresenciaEnHilo({ id }: { id: string }) {
  const frase = useFrase(id);
  return (
    <div role="status" className="shrink-0 px-4 @md:px-6">
      {frase && (
        <p className="flex items-center gap-1.5 pb-1.5 text-xs font-medium text-info-ink">
          <frase.Icono aria-hidden className="size-3.5 shrink-0" />
          <span className="truncate">{frase.texto}</span>
        </p>
      )}
    </div>
  );
}
