"use client";

import { useState } from "react";
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Textarea } from "@/components/ui";
import type { Etapa } from "@/lib/bandeja/tipos";

const MOTIVO_MAXIMO = 200;

export function MotivoDePerdida({ etapa, nombre, onCancelar, onConfirmar }: { etapa: Pick<Etapa, "nombre">; nombre: string; onCancelar(): void; onConfirmar(motivo: string): void }) {
  const [motivo, setMotivo] = useState("");
  return (
    <Dialog open onOpenChange={(a) => !a && onCancelar()}>
      <DialogContent className="sm:max-w-md" onCloseAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>
            Pasar a {etapa.nombre} la conversación de {nombre}
          </DialogTitle>
          <DialogDescription>Si anotás por qué, después sabés qué mejorar. No se le manda nada al cliente.</DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            onConfirmar(motivo.trim());
          }}
        >
          <Textarea aria-label="Motivo (opcional)" placeholder="Motivo (opcional): precio, no respondió, compró en otro lado…" maxLength={MOTIVO_MAXIMO} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onCancelar}>
              Cancelar
            </Button>
            <Button type="submit">Pasar a {etapa.nombre}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
