"use client";

import type { ReactNode } from "react";
import { DialogoConfirmar } from "@/components/ui";
import { QUE_SE_BORRA, alcanceEnPalabras, type Alcance } from "@/lib/borrado";

type Props = {
  abierto: boolean;
  nombre: string;
  alcance?: Alcance | null;
  enviando: boolean;
  error?: ReactNode;
  bloqueado?: boolean;
  onConfirmar(): void;
  onCerrar(): void;
  alCerrarFoco?: (e: Event) => void;
};

/** La única confirmación de un borrado desde la empresa. Quien la usa le cambia la `key` en cada apertura: lo escrito no queda. */
export function ConfirmarBorrado({ nombre, alcance, bloqueado, ...props }: Props) {
  return (
    <DialogoConfirmar
      {...props}
      destructivo
      titulo={`Borrar los datos de ${nombre}`}
      mensaje={
        <>
          {QUE_SE_BORRA}
          {alcance ? <span className="mt-2 block font-medium text-ink">Se vacían {alcanceEnPalabras(alcance)}.</span> : null}
        </>
      }
      escribir={{ valor: "BORRAR" }}
      textoConfirmar="Borrar los datos"
      textoEnviando="Borrando…"
      confirmarBloqueado={bloqueado}
    />
  );
}
