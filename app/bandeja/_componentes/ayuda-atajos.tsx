"use client";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Tecla, useDevolverFoco } from "@/components/ui";
import { ATAJOS } from "@/lib/bandeja/atajos";

const GRUPOS = [...new Set(ATAJOS.map((a) => a.grupo))];

export function AyudaAtajos({ abierta, onCambio }: { abierta: boolean; onCambio(abierta: boolean): void }) {
  const devolverFoco = useDevolverFoco(abierta);
  return (
    <Dialog open={abierta} onOpenChange={onCambio}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-md" onCloseAutoFocus={devolverFoco}>
        <DialogHeader>
          <DialogTitle>Atajos de teclado</DialogTitle>
          <DialogDescription>Mientras escribís solo valen los que llevan Ctrl: con Esc salís del campo. En una Mac, ⌘ en lugar de Ctrl.</DialogDescription>
        </DialogHeader>
        {GRUPOS.map((grupo) => (
          <section key={grupo} aria-label={grupo}>
            <h3 className="pb-1 text-xs font-semibold text-muted-foreground">{grupo}</h3>
            <dl className="divide-y divide-line/60 text-sm">
              {ATAJOS.filter((a) => a.grupo === grupo).map((a) => (
                <div key={a.atajo} className="flex items-center justify-between gap-3 py-1.5">
                  <dt>{a.titulo}</dt>
                  <dd>
                    <Tecla>{a.tecla}</Tecla>
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </DialogContent>
    </Dialog>
  );
}
