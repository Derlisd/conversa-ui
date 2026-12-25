"use client";

import { LogOut } from "lucide-react";
import { useState, useTransition } from "react";
import { salir } from "@/app/entrar/acciones";
import { BotonEnviar, DialogoConfirmar } from "@/components/ui";
import { salirDeTodas } from "@/lib/bandeja/persona";
import { hayAlgoSinEnviar } from "@/lib/bandeja/redactor";

/** Los borradores viven en la memoria de esta pestaña: salir los borra, y antes se avisa. */
/** `conTexto`: en una pantalla que no es la bandeja, donde no hay que ahorrar lugar. */
export function BotonSalir({ className, conTexto = false }: { className?: string; conTexto?: boolean }) {
  const [preguntar, setPreguntar] = useState(false);
  const [saliendo, iniciar] = useTransition();
  return (
    <>
      <form
        action={() => salirDeTodas(salir)}
        onSubmit={(e) => {
          if (!hayAlgoSinEnviar()) return;
          e.preventDefault();
          setPreguntar(true);
        }}
      >
        <BotonEnviar variant={conTexto ? "outline" : "ghost"} size={conTexto ? "default" : "sm"} aria-label="Salir" className={className}>
          <LogOut aria-hidden />
          <span className={conTexto ? undefined : "hidden @3xl:inline"}>Salir</span>
        </BotonEnviar>
      </form>
      <DialogoConfirmar
        abierto={preguntar}
        titulo="Tenés mensajes sin enviar"
        mensaje="Si salís ahora, lo que escribiste y no mandaste se pierde."
        textoConfirmar="Salir igual"
        destructivo
        enviando={saliendo}
        onConfirmar={() => iniciar(() => salirDeTodas(salir))}
        onCerrar={() => setPreguntar(false)}
      />
    </>
  );
}
