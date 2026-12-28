"use client";

import { Copy, Link2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui";

/** El código del pedido, para responderle a la persona: se ve entero y se copia solo o como enlace a la página donde mira cómo va. */
export function CodigoDePedido({ codigo }: { codigo: string }) {
  const [aviso, setAviso] = useState("");
  const copiar = async (texto: string, listo: string) => {
    try {
      await navigator.clipboard.writeText(texto);
      setAviso(listo);
    } catch {
      setAviso("No se pudo copiar: seleccioná el código y copialo a mano.");
    }
  };
  return (
    <div className="flex flex-col gap-1">
      <p className="text-xs text-muted-foreground">
        Código <code className="font-mono break-all text-ink select-all">{codigo}</code>
      </p>
      <div className="flex flex-wrap gap-1">
        <Button type="button" variant="ghost" size="sm" className="-ml-2 h-auto px-2 py-1 text-xs" aria-label={`Copiar el código ${codigo}`} onClick={() => void copiar(codigo, "Código copiado.")}>
          <Copy aria-hidden />
          Copiar código
        </Button>
        <Button type="button" variant="ghost" size="sm" className="h-auto px-2 py-1 text-xs" aria-label={`Copiar el enlace del pedido ${codigo}`} onClick={() => void copiar(`${window.location.origin}/borrar-datos/${codigo}`, "Enlace copiado.")}>
          <Link2 aria-hidden />
          Copiar enlace
        </Button>
      </div>
      <p role="status" className="text-xs text-muted-foreground empty:hidden">
        {aviso}
      </p>
    </div>
  );
}
