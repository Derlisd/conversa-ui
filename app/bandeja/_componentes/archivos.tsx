"use client";

import { FileText, X } from "lucide-react";
import { useEffect, useRef, useState, type RefObject } from "react";
import { Button } from "@/components/ui";
import { urlLocal } from "@/lib/bandeja/redactor";

const tamanioDe = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`);

/** Los archivos soltados en cualquier parte de la conversación se adjuntan; en el resto de la página no hacen nada. */
export function useSoltarArchivos(caja: RefObject<HTMLElement | null>, alSoltar: (archivos: FileList) => void) {
  const actual = useRef(alSoltar);
  const [encima, setEncima] = useState(false);
  useEffect(() => {
    actual.current = alSoltar;
  });
  useEffect(() => {
    const zona = () => caja.current?.closest("[data-conversacion]") ?? caja.current;
    const conArchivos = (e: DragEvent) => e.dataTransfer?.types.includes("Files");
    const adentro = (e: DragEvent) => Boolean(zona()?.contains(e.target as Node));
    const arrastrar = (e: DragEvent) => {
      if (!conArchivos(e)) return;
      e.preventDefault();
      setEncima(adentro(e));
    };
    const salir = (e: DragEvent) => !e.relatedTarget && setEncima(false);
    // Sin esto el navegador abre el archivo en lugar de la bandeja, y se pierde lo escrito.
    const soltar = (e: DragEvent) => {
      if (!conArchivos(e)) return;
      e.preventDefault();
      setEncima(false);
      if (adentro(e) && e.dataTransfer!.files.length) actual.current(e.dataTransfer!.files);
    };
    window.addEventListener("dragover", arrastrar);
    window.addEventListener("dragleave", salir);
    window.addEventListener("drop", soltar);
    return () => {
      window.removeEventListener("dragover", arrastrar);
      window.removeEventListener("dragleave", salir);
      window.removeEventListener("drop", soltar);
    };
  }, [caja]);
  return encima;
}

export function VistaArchivo({ archivo, onQuitar }: { archivo: File; onQuitar(): void }) {
  const url = archivo.type.startsWith("image/") ? urlLocal(archivo) : null;
  return (
    <div className="mx-3 mt-2 flex w-fit max-w-[calc(100%-1.5rem)] items-center gap-2.5 rounded-lg border border-line bg-muted py-1.5 pr-1.5 pl-2">
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- es un archivo local, sin subir.
        <img src={url} alt="" className="size-10 rounded-md object-cover" />
      ) : (
        <FileText aria-hidden className="size-5 shrink-0 text-primary" />
      )}
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-sm font-medium">{archivo.name}</span>
        <span className="text-xs text-muted-foreground">{tamanioDe(archivo.size)}</span>
      </span>
      <Button type="button" variant="ghost" size="icon-sm" aria-label="Quitar archivo" onClick={onQuitar}>
        <X aria-hidden />
      </Button>
    </div>
  );
}
