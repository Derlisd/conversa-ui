"use client";

import { Check, Copy, FileText } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button, cn } from "@/components/ui";
import { aQuien, descartarEnvio, sePuedeDescartar, textoDeEnvio } from "@/lib/bandeja/envio";
import { cambiarBorrador, cambiarEntrada, cambiarPlantilla, soltarArchivo, useEntrada } from "@/lib/bandeja/redactor";

function Copiar({ texto }: { texto: string }) {
  const [estado, setEstado] = useState<"copiado" | "fallo" | null>(null);
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto);
      setEstado("copiado");
    } catch {
      setEstado("fallo");
    }
  };
  return (
    <>
      <span role="status" className="text-xs text-muted-foreground">
        {estado === "copiado" && "Copiado"}
        {estado === "fallo" && "No se pudo copiar: seleccioná el texto"}
      </span>
      <Button type="button" variant="outline" size="sm" onClick={copiar}>
        {estado === "copiado" ? <Check aria-hidden /> : <Copy aria-hidden />}
        Copiar
      </Button>
    </>
  );
}

/** Algo escrito que ahora no se puede mandar: no se pierde ni se esconde. */
export function TextoSinEnviar({ titulo, texto, archivo, children }: { titulo: string; texto: string; archivo?: File | null; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-left text-sm">
      <span className="text-xs font-medium text-muted-foreground">{titulo}</span>
      {texto.trim() && <p className="max-h-32 overflow-y-auto break-words whitespace-pre-wrap select-text">{texto}</p>}
      {archivo && (
        <p className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
          <FileText aria-hidden className="size-4 shrink-0" />
          <span className="truncate">{archivo.name}</span>
        </p>
      )}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {texto.trim() && <Copiar texto={texto} />}
        {children}
      </div>
    </div>
  );
}

const Descartar = ({ onClick }: { onClick(): void }) => (
  <Button type="button" variant="ghost" size="sm" onClick={onClick}>
    Descartar
  </Button>
);

/** Todo lo que quedó escrito o a medio mandar en una conversación donde ya no hay redactor. */
export function SinEnviar({ llave, sinAcceso }: { llave: string; sinAcceso?: boolean }) {
  const { borrador: b, plantilla, envio, aviso: ultimo, falloEnHilo, reintentos } = useEntrada(llave);
  const aviso = ultimo?.sesion ? null : ultimo;
  const fallida = !envio && aviso?.fallido?.contenido.clase === "plantilla" ? aviso.fallido : null;
  const datos = !fallida && envio?.contenido.clase !== "plantilla" && plantilla?.variables.some((v) => v.trim()) ? plantilla : null;
  const reintentoEnDuda = sinAcceso && Object.values(reintentos ?? {}).some((r) => r.fase === "incierto");
  if (!reintentoEnDuda && !envio && !b.texto.trim() && !b.archivo && !b.nota.trim() && !datos && !aviso && !(sinAcceso && falloEnHilo)) return null;
  return (
    <section aria-label="Lo que no se envió" className="mx-auto flex max-h-[50dvh] w-full max-w-xl shrink-0 flex-col gap-2 overflow-y-auto p-3">
      {aviso && (
        <p role={aviso.bueno ? "status" : "alert"} className={cn("text-sm", aviso.bueno ? "text-ok-ink" : "text-bad-ink")}>
          {aviso.texto}
        </p>
      )}
      {sinAcceso && falloEnHilo && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-sm text-bad-ink">
          <p className="min-w-0 flex-1">Tu mensaje {aQuien(falloEnHilo.nombre)} no salió.</p>
          <Button type="button" variant="ghost" size="sm" onClick={() => cambiarEntrada(llave, { falloEnHilo: null })}>
            Entendido
          </Button>
        </div>
      )}
      {reintentoEnDuda && (
        <p role="status" className="text-sm text-warn-ink">
          No sabemos si salió el mensaje que volviste a enviar. Lo estamos comprobando.
        </p>
      )}
      {fallida && (
        <TextoSinEnviar titulo={textoDeEnvio(fallida)} texto={fallida.contenido.texto}>
          <Descartar onClick={() => cambiarEntrada(llave, { plantilla: null, aviso: null })} />
        </TextoSinEnviar>
      )}
      {envio && (
        <TextoSinEnviar titulo={textoDeEnvio(envio)} texto={envio.contenido.texto} archivo={envio.contenido.clase === "adjunto" ? envio.contenido.archivo : null}>
          {sePuedeDescartar(envio) && <Descartar onClick={() => descartarEnvio(llave)} />}
        </TextoSinEnviar>
      )}
      {(b.texto.trim() || b.archivo) && (
        <TextoSinEnviar titulo="Tu mensaje sin enviar" texto={b.texto} archivo={b.archivo}>
          <Descartar
            onClick={() => {
              if (b.archivo) soltarArchivo(b.archivo);
              cambiarBorrador(llave, { texto: "", archivo: null });
            }}
          />
        </TextoSinEnviar>
      )}
      {b.nota.trim() && (
        <TextoSinEnviar titulo="Tu nota sin guardar" texto={b.nota}>
          <Descartar onClick={() => cambiarBorrador(llave, { nota: "", menciones: [] })} />
        </TextoSinEnviar>
      )}
      {datos && (
        <TextoSinEnviar titulo={`Los datos de la plantilla «${datos.nombre}»`} texto={datos.variables.filter((v) => v.trim()).join("\n")}>
          <Descartar onClick={() => cambiarPlantilla(llave, null)} />
        </TextoSinEnviar>
      )}
    </section>
  );
}
