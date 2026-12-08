"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "./button";

interface Props {
  titulo: string;
  aviso: string;
  /** El secreto en claro: se pinta y nada más (no se guarda, no va a la URL ni a `localStorage`). */
  valor: string;
  /** "Ya la guardé": quien lo monta descarta el estado que traía el secreto. */
  alCerrar: () => void;
  /** Nombre accesible del campo con el valor (lo leen las pruebas y las capturas; no el valor). */
  etiquetaValor?: string;
  /** Texto del botón que lo oculta. */
  etiquetaCerrar?: string;
}

/**
 * El único momento en que un secreto existe para mostrarse (una llave de API recién creada, el secreto de firma de un
 * endpoint recién registrado). Se ve UNA vez: "Ya la guardé" (o recargar) lo saca y no hay forma de volver a verlo.
 *
 * Lector de pantalla: se anuncia el EVENTO (`role="status"`), no el valor, para que el secreto no se lea en voz alta; el foco
 * pasa al campo que lo contiene, que se nombra sin repetirlo. "Copiar" escribe en el portapapeles y sólo recuerda un
 * booleano ("copiado"), nunca el valor.
 */
export function CajaSecreto({ titulo, aviso, valor, alCerrar, etiquetaValor = "Secreto, visible una sola vez", etiquetaCerrar = "Ya la guardé" }: Props) {
  const campo = useRef<HTMLElement>(null);
  const [copiado, setCopiado] = useState(false);
  const [falloCopiar, setFalloCopiar] = useState(false);
  useEffect(() => campo.current?.focus(), []);

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(valor);
      setFalloCopiar(false);
      setCopiado(true);
    } catch {
      setCopiado(false);
      setFalloCopiar(true);
    }
  };

  return (
    <section aria-label={titulo} className="flex flex-col gap-3 rounded-2xl border border-primary bg-surface p-4">
      <h2 className="font-display text-base font-semibold text-ink">{titulo}</h2>
      <p role="status" className="text-sm text-muted-foreground">
        {aviso} Está en el campo de abajo y se muestra una sola vez.
      </p>
      <code
        ref={campo}
        tabIndex={-1}
        aria-label={etiquetaValor}
        data-secreto
        className="block rounded-lg border border-line bg-muted px-3 py-2.5 font-mono text-[13px] break-all text-ink outline-none select-all focus-visible:ring-2 focus-visible:ring-primary/30"
      >
        {valor}
      </code>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" onClick={copiar}>
          {copiado ? <Check aria-hidden /> : <Copy aria-hidden />}
          {copiado ? "Copiado" : "Copiar"}
        </Button>
        <Button type="button" onClick={alCerrar}>
          {etiquetaCerrar}
        </Button>
        <span aria-live="polite" className="text-xs text-muted-foreground">
          {falloCopiar ? "No pudimos copiar: seleccionalo y copialo a mano." : ""}
        </span>
      </div>
    </section>
  );
}
