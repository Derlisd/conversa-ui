"use client"

import { useState, type ReactNode } from "react";
import { Button } from "./button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./dialog";
import { Label } from "./label";
import { Input } from "./input";
import { Textarea } from "./textarea";
import { Nota } from "./Nota";

interface Props {
  abierto: boolean;
  titulo: ReactNode;
  mensaje: ReactNode;
  /** Texto del botón que confirma (ej. "Convertir", "Cancelar presupuesto"). */
  textoConfirmar: string;
  /** Tono del botón: destructivo para cancelar/anular. */
  destructivo?: boolean;
  enviando?: boolean;
  /** Pide un motivo antes de confirmar (ej. rechazar una aprobación). */
  motivo?: { etiqueta?: string; requerido?: boolean; placeholder?: string; maxLength?: number };
  onConfirmar: (motivo: string) => void;
  onCerrar: () => void;
  /** Una tercera salida, entre Volver y confirmar (ej. "Guardar borrador" al salir sin guardar). */
  alternativa?: { texto: string; onClick: () => void };
  /** Lo que respondió el servidor: se queda en el diálogo, fuera de la descripción (que es un `<p>`). */
  error?: ReactNode;
  /** El error no se arregla reintentando: el botón que confirma queda deshabilitado. */
  confirmarBloqueado?: boolean;
  /** Confirmar exige escribir `valor` (ej. el nombre de lo que se borra). Compara exacto, distingue mayúsculas; solo recorta espacios a los costados. */
  escribir?: { valor: string; etiqueta?: string };
  /** Texto del botón que confirma mientras `enviando` (por defecto «Procesando…»). */
  textoEnviando?: string;
  /** Al terminar de cerrarse: `preventDefault()` evita que el foco vuelva al botón que abrió el diálogo (Radix `onCloseAutoFocus`). */
  alCerrarFoco?: (e: Event) => void;
}

/**
 * Confirmación de una acción que no se deshace o que cambia el estado de un documento,
 * con motivo opcional u obligatorio. Reemplaza al confirm()/prompt() de la UI vieja.
 * Se monta con `key` por acción para que el motivo arranque vacío.
 */
export function DialogoConfirmar({ abierto, titulo, mensaje, textoConfirmar, destructivo = false, enviando = false, motivo, onConfirmar, onCerrar, alternativa, error, confirmarBloqueado = false, escribir, textoEnviando = "Procesando…", alCerrarFoco }: Props) {
  const [texto, setTexto] = useState("");
  const [escrito, setEscrito] = useState("");
  const falta = (!!motivo?.requerido && !texto.trim()) || (!!escribir && escrito.trim() !== escribir.valor);
  return (
    <Dialog open={abierto} onOpenChange={(a) => !a && !enviando && onCerrar()}>
      <DialogContent onCloseAutoFocus={alCerrarFoco} className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!falta && !enviando && !confirmarBloqueado) onConfirmar(texto.trim());
          }}
        >
          <DialogHeader>
            <DialogTitle>{titulo}</DialogTitle>
            <DialogDescription>{mensaje}</DialogDescription>
          </DialogHeader>
          {motivo && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="confirmar-motivo">
                {motivo.etiqueta ?? "Motivo"}
                {motivo.requerido && (
                  <span aria-hidden className="text-bad-ink">
                    *
                  </span>
                )}
              </Label>
              <Textarea
                id="confirmar-motivo"
                autoFocus
                rows={3}
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                placeholder={motivo.placeholder}
                maxLength={motivo.maxLength}
              />
            </div>
          )}
          {escribir && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="confirmar-escribir" variante="opcion">{escribir.etiqueta ?? `Para confirmar, escribí «${escribir.valor}»`}</Label>
              <Input id="confirmar-escribir" autoFocus={!motivo} autoComplete="off" value={escrito} onChange={(e) => setEscrito(e.target.value)} />
            </div>
          )}
          {error && <Nota tono="bad">{error}</Nota>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onCerrar} disabled={enviando}>
              {"Volver"}
            </Button>
            {alternativa && (
              <Button type="button" variant="secondary" onClick={alternativa.onClick} disabled={enviando}>
                {alternativa.texto}
              </Button>
            )}
            <Button type="submit" variant={destructivo ? "destructive" : "default"} disabled={falta || enviando || confirmarBloqueado}>
              {enviando ? textoEnviando : textoConfirmar}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
