"use client";

import type { ReactNode } from "react";
import { XIcon } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { Button } from "./button";
import { cn } from "./cn";
import { dentroDeAvisos, DialogOverlay, DialogPortal, DialogTitle } from "./dialog";
import { useDevolverFoco } from "./useDevolverFoco";

interface Props {
  abierta: boolean;
  onCambio: (abierta: boolean) => void;
  titulo: ReactNode;
  /** De qué borde entra. */
  lado?: "izquierda" | "derecha";
  children: ReactNode;
}

/** Cajón lateral (filtros, panel del cliente en el celular). Se cierra con Escape, tocando afuera o con «Cerrar». */
export function Hoja({ abierta, onCambio, titulo, lado = "derecha", children }: Props) {
  const devolverFoco = useDevolverFoco(abierta);
  return (
    <DialogPrimitive.Root open={abierta} onOpenChange={onCambio}>
      <DialogPortal>
        <DialogOverlay />
        <DialogPrimitive.Content
          data-slot="hoja"
          aria-describedby={undefined}
          onCloseAutoFocus={devolverFoco}
          onInteractOutside={(e) => {
            if (dentroDeAvisos(e.target)) e.preventDefault();
          }}
          className={cn(
            "fixed inset-y-0 z-50 flex w-[min(22rem,calc(100%-3rem))] flex-col border-line bg-background text-ink shadow-xl outline-none",
            "duration-200 data-[state=closed]:animate-out data-[state=open]:animate-in",
            lado === "izquierda"
              ? "left-0 border-r data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left"
              : "right-0 border-l data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right"
          )}
        >
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line py-2 pr-2 pl-4">
            <DialogTitle className="min-w-0 truncate text-base">{titulo}</DialogTitle>
            <DialogPrimitive.Close asChild>
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Cerrar">
                <XIcon aria-hidden />
              </Button>
            </DialogPrimitive.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {children}
          </div>
        </DialogPrimitive.Content>
      </DialogPortal>
    </DialogPrimitive.Root>
  );
}
