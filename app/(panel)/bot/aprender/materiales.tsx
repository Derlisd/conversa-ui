"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import { FileText, Globe, Type } from "lucide-react";
import { Button, Campo, Card, CardContent, CardDescription, CardHeader, CardTitle, Etiqueta, Input, Label, Switch, Textarea, cn } from "@/components/ui";
import { Aviso } from "@/componentes/aviso-de-accion";
import { ERROR_DE_MATERIAL, type Material, MAX_ARCHIVO_MB, MAX_TEXTO_PEGADO, preguntas } from "@/lib/aprender";
import { formatearFecha } from "@/lib/formato";
import { usePersona } from "../../persona";
import { leerArchivoAction, leerPaginaAction, leerTextoAction, quitarMaterialAction, releerMaterialAction, revisarCadaSemanaAction, type EstadoAprenderAccion } from "./acciones";

const FORMAS = [
  { clave: "WEB", nombre: "Página web", Icono: Globe },
  { clave: "ARCHIVO", nombre: "PDF o TXT", Icono: FileText },
  { clave: "TEXTO", nombre: "Pegar texto", Icono: Type },
] as const;

/** Enseñarle con lo que la empresa ya tiene escrito: de ahí salen preguntas y respuestas para aprobar. */
export function Materiales({ materiales }: { materiales: Material[] }) {
  const persona = usePersona();
  const [forma, setForma] = useState<Material["tipo"]>("WEB");
  const [aviso, setAviso] = useState<EstadoAprenderAccion>({});
  const [ocupado, iniciar] = useTransition();
  const formulario = useRef<HTMLFormElement>(null);
  const enviar = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const datos = new FormData(e.currentTarget);
    const archivo = (e.currentTarget.elements.namedItem("archivo") as HTMLInputElement | null)?.files?.[0];
    setAviso({});
    if (forma === "ARCHIVO") {
      if (!archivo?.size) return setAviso({ error: "Elegí un archivo PDF o TXT." });
      if (archivo.size > MAX_ARCHIVO_MB * 1024 * 1024) return setAviso({ error: `El archivo supera los ${MAX_ARCHIVO_MB} MB.` });
      datos.set("archivo", archivo);
    }
    iniciar(async () => {
      const r = await (forma === "ARCHIVO" ? leerArchivoAction(persona, datos) : forma === "WEB" ? leerPaginaAction(persona, String(datos.get("url") ?? "")) : leerTextoAction(persona, String(datos.get("texto") ?? "")));
      setAviso(r);
      if (!r.error) formulario.current?.reset();
    });
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Enseñale con lo que ya tenés</h2>
        </CardTitle>
        <CardDescription>La IA lee tu página o tus documentos y arma preguntas con su respuesta, para que las apruebes. Usá solo lo que tus clientes pueden saber.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <div role="group" aria-label="De dónde aprende" className="flex flex-wrap gap-2">
          {FORMAS.map(({ clave, nombre, Icono }) => (
            <Button
              key={clave}
              type="button"
              size="sm"
              variant="outline"
              aria-pressed={forma === clave}
              className={cn(forma === clave && "border-primary bg-primary/10 text-primary")}
              onClick={() => {
                setForma(clave);
                setAviso({});
              }}
            >
              <Icono aria-hidden />
              {nombre}
            </Button>
          ))}
        </div>
        <form ref={formulario} onSubmit={enviar} className="flex flex-col gap-3">
          {forma === "WEB" && (
            <Campo etiqueta="Dirección de tu página" ayuda="Lee esa página y hasta 14 más del mismo sitio, empezando por envíos, pagos, garantía y contacto.">
              <Input key="url" name="url" inputMode="url" autoComplete="url" maxLength={500} placeholder="www.tuempresa.com" />
            </Campo>
          )}
          {forma === "ARCHIVO" && (
            <Campo etiqueta="Archivo" ayuda={`PDF o TXT, hasta ${MAX_ARCHIVO_MB} MB. Un documento escaneado (una foto de la hoja) no se puede leer.`}>
              <Input key="archivo" name="archivo" type="file" accept=".pdf,.txt,application/pdf,text/plain" />
            </Campo>
          )}
          {forma === "TEXTO" && (
            <Campo etiqueta="Texto" ayuda="Por ejemplo tus políticas de cambio, o lo que le mandás siempre a los clientes.">
              <Textarea key="texto" name="texto" rows={6} maxLength={MAX_TEXTO_PEGADO} />
            </Campo>
          )}
          <Aviso estado={aviso} />
          <Button type="submit" className="self-start" disabled={ocupado}>
            {ocupado ? "Enviando…" : "Leer con IA"}
          </Button>
        </form>
        {materiales.length > 0 && (
          <ul aria-label="Materiales" className="flex flex-col divide-y divide-line border-t border-line">
            {materiales.map((m) => (
              <FilaMaterial key={m.id} material={m} />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function FilaMaterial({ material: m }: { material: Material }) {
  const persona = usePersona();
  const [aviso, setAviso] = useState<EstadoAprenderAccion>({});
  const [ocupado, iniciar] = useTransition();
  const Icono = FORMAS.find((f) => f.clave === m.tipo)?.Icono ?? FileText;
  const correr = (accion: () => Promise<EstadoAprenderAccion>) => {
    setAviso({});
    iniciar(async () => setAviso(await accion()));
  };
  const leyendo = m.estado === "LEYENDO";
  return (
    <li className="flex flex-col gap-2 py-3 text-sm">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Icono aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 basis-48 break-all">{m.nombre}</span>
        <Etiqueta tono={leyendo ? "info" : m.estado === "ERROR" ? "warn" : "ok"}>{leyendo ? "Leyendo…" : m.estado === "ERROR" ? "No se completó" : preguntas(m.temas)}</Etiqueta>
        {m.releer && !leyendo && (
          <Button type="button" size="sm" variant="ghost" aria-label={`${m.estado === "ERROR" ? "Reintentar" : "Volver a leer"} ${m.nombre}`} disabled={ocupado} onClick={() => correr(() => releerMaterialAction(persona, m.id))}>
            {m.estado === "ERROR" ? "Reintentar" : "Volver a leer"}
          </Button>
        )}
        <Button type="button" size="sm" variant="ghost" aria-label={`Quitar ${m.nombre}`} disabled={ocupado} onClick={() => correr(() => quitarMaterialAction(persona, m.id))}>
          Quitar
        </Button>
      </div>
      {m.estado === "ERROR" && <p className="text-xs text-warn-ink">{ERROR_DE_MATERIAL[m.error ?? ""] ?? ERROR_DE_MATERIAL.NO_DISPONIBLE}</p>}
      {m.estado === "LISTA" && m.temas === 0 && <p className="text-xs text-muted-foreground">No trajo nada nuevo que tus clientes pregunten.</p>}
      {m.tipo === "WEB" && m.estado === "LISTA" && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <Switch id={`revisar-${m.id}`} checked={m.revisar} disabled={ocupado} onCheckedChange={(on) => correr(() => revisarCadaSemanaAction(persona, m.id, on))} />
          <Label variante="opcion" htmlFor={`revisar-${m.id}`} className="text-xs font-normal">
            Revisar cada semana y avisarme si cambia algo que el bot ya usa
          </Label>
          {m.revisar && m.revisada_en && !m.revision_error && <span>Última revisión: {formatearFecha(m.revisada_en)}</span>}
        </div>
      )}
      {m.revisar && m.revision_error && m.estado === "LISTA" && <p className="text-xs text-warn-ink">{m.revision_error === "SIN_PRESUPUESTO" ? "La última revisión no se completó: no queda presupuesto de IA este mes." : "En la última revisión no pudimos leer la página. Volvemos a probar la semana que viene."}</p>}
      {m.recortado && <p className="text-xs text-muted-foreground">Es muy largo: leímos el principio.</p>}
      <Aviso estado={aviso} />
    </li>
  );
}
