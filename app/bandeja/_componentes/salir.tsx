"use client";

import { LogOut } from "lucide-react";
import { useState, useTransition } from "react";
import { salir } from "@/app/entrar/acciones";
import { Button, DialogoConfirmar } from "@/components/ui";
import { hayAlgoSinEnviar, vaciarEntradas } from "@/lib/bandeja/redactor";

/** Los borradores viven en la memoria de esta pestaña: salir los borra, y antes se avisa. */
export function BotonSalir({ className }: { className?: string }) {
  const [preguntar, setPreguntar] = useState(false);
  const [saliendo, iniciar] = useTransition();
  return (
    <>
      <form
        action={salir}
        onSubmit={(e) => {
          if (!hayAlgoSinEnviar()) return;
          e.preventDefault();
          setPreguntar(true);
        }}
      >
        <Button type="submit" variant="ghost" size="sm" aria-label="Salir" className={className}>
          <LogOut aria-hidden />
          <span className="hidden @3xl:inline">Salir</span>
        </Button>
      </form>
      <DialogoConfirmar
        abierto={preguntar}
        titulo="Tenés mensajes sin enviar"
        mensaje="Si salís ahora, lo que escribiste y no mandaste se pierde."
        textoConfirmar="Salir igual"
        destructivo
        enviando={saliendo}
        onConfirmar={() =>
          iniciar(async () => {
            try {
              await salir();
            } finally {
              // Al salir la acción redirige, y eso acá llega como un rechazo.
              vaciarEntradas();
            }
          })
        }
        onCerrar={() => setPreguntar(false)}
      />
    </>
  );
}
