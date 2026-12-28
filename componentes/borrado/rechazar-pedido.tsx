"use client";

import { useState, type ReactNode } from "react";
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Nota } from "@/components/ui";
import { MOTIVOS_RECHAZO } from "@/lib/borrado";

type Props = {
  abierto: boolean;
  nombre: string;
  enviando: boolean;
  error?: ReactNode;
  bloqueado?: boolean;
  onRechazar(motivo: string): void;
  onCerrar(): void;
  alCerrarFoco?: (e: Event) => void;
};

/** Rechazar con un motivo de la lista. Quien lo usa le cambia la `key` en cada apertura: la elección no queda. */
export function RechazarPedido({ abierto, nombre, enviando, error, bloqueado, onRechazar, onCerrar, alCerrarFoco }: Props) {
  const [motivo, setMotivo] = useState("");
  return (
    <Dialog open={abierto} onOpenChange={(a) => !a && !enviando && onCerrar()}>
      <DialogContent onCloseAutoFocus={alCerrarFoco} className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (motivo && !enviando && !bloqueado) onRechazar(motivo);
          }}
        >
          <DialogHeader>
            <DialogTitle>Rechazar el pedido de {nombre}</DialogTitle>
            <DialogDescription>No se borra nada. Si se puede, le avisamos por el chat que no se aceptó. La persona puede ver el motivo general en la página de su pedido.</DialogDescription>
          </DialogHeader>
          <fieldset className="flex flex-col gap-1">
            <legend className="mb-1 text-sm font-medium text-ink">Motivo (queda registrado)</legend>
            {MOTIVOS_RECHAZO.map((m) => (
              <label key={m.clave} className="flex cursor-pointer items-start gap-2 rounded-lg py-1.5 text-sm text-ink">
                <input type="radio" name="motivo" value={m.clave} checked={motivo === m.clave} onChange={() => setMotivo(m.clave)} className="mt-0.5 size-4 accent-primary" />
                {m.texto}
              </label>
            ))}
          </fieldset>
          {error ? <Nota tono="bad">{error}</Nota> : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onCerrar} disabled={enviando}>
              Volver
            </Button>
            <Button type="submit" disabled={!motivo || enviando || bloqueado}>
              {enviando ? "Rechazando…" : "Rechazar el pedido"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
