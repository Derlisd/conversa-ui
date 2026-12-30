"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { Sparkles } from "lucide-react";
import { Button, Etiqueta, Label, Nota, Switch, cn } from "@/components/ui";
import { Aviso } from "@/componentes/aviso-de-accion";
import { CLAVE_GENERAL, PRIORIDAD, sinConfigurar, type Guia, type TextosGuia } from "@/lib/guia-venta";
import { usePersona } from "../../persona";
import { activarCategoriaAction, aceptarSugerenciaAction, descartarSugerenciaAction, sugerirGuiaAction, type EstadoGuiaAccion } from "./acciones";
import { EditorGuia } from "./editor";

function Textos({ textos }: { textos: TextosGuia }) {
  return (
    <>
      <div>
        <p className="text-xs font-medium text-muted-foreground">Pregunta</p>
        {textos.preguntas.length ? (
          <ol className="mt-1 flex list-decimal flex-col gap-0.5 ps-5">
            {textos.preguntas.map((p, i) => (
              <li key={i} className="break-words">
                {p}
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-1 text-muted-foreground">Sin preguntas propias.</p>
        )}
      </div>
      {textos.consejo && (
        <div>
          <p className="text-xs font-medium text-muted-foreground">Consejo para el bot</p>
          <p className="mt-1 break-words whitespace-pre-wrap">{textos.consejo}</p>
        </div>
      )}
    </>
  );
}

function Prioriza({ guia }: { guia: Guia }) {
  const p = PRIORIDAD[guia.priorizar] ?? PRIORIDAD.RELEVANCIA;
  return (
    <div>
      <p className="text-xs font-medium text-muted-foreground">Ofrece primero</p>
      <p className="mt-1 font-medium">{p.nombre}</p>
      <p className="text-xs text-muted-foreground">{p.explicacion}</p>
    </div>
  );
}

/** Qué hace el bot con esta guía tal como está. `null`: la está usando. */
function queHaceSinElla(g: Guia, generalEnUso: boolean, guiaEncendida: boolean): string | null {
  if (!guiaEncendida) return g.activa ? "Lista, pero la guía de venta está apagada: el bot todavía no la usa." : null;
  if (g.activa) return null;
  const estado = sinConfigurar(g) ? "Sin configurar" : "Apagada";
  if (g.clave === CLAVE_GENERAL) return `${estado}: el bot sigue como siempre, sin preguntas tuyas.`;
  return generalEnUso ? `${estado}: el bot usa la guía general.` : `${estado}: el bot sigue como siempre, sin guía.`;
}

export function TarjetaGuia({ guia, generalEnUso, guiaEncendida, puedeSugerir }: { guia: Guia; generalEnUso: boolean; guiaEncendida: boolean; puedeSugerir: boolean }) {
  const persona = usePersona();
  const [editando, setEditando] = useState<"actual" | "borrador" | null>(null);
  const [aviso, setAviso] = useState<EstadoGuiaAccion>({});
  const [ocupado, iniciar] = useTransition();
  const boton = useRef<HTMLButtonElement>(null);
  const volverFoco = useRef(false);
  useEffect(() => {
    if (editando || !volverFoco.current) return;
    volverFoco.current = false;
    boton.current?.focus();
  }, [editando]);

  const id = `guia-${guia.clave}`;
  const nombre = guia.clave === CLAVE_GENERAL ? "la guía general" : guia.nombre;
  const vacia = sinConfigurar(guia);
  const nota = queHaceSinElla(guia, generalEnUso, guiaEncendida);
  const correr = (accion: () => Promise<EstadoGuiaAccion>) => {
    setAviso({});
    iniciar(async () => setAviso(await accion()));
  };
  const abrir = (desde: "actual" | "borrador") => {
    setAviso({});
    setEditando(desde);
  };
  const cerrar = (r?: EstadoGuiaAccion) => {
    volverFoco.current = true;
    setEditando(null);
    if (r) setAviso(r);
  };

  const sugerida = guia.sugerida;
  const columna = (titulo: string, children: ReactNode, borrador = false) => (
    <div className={cn("flex min-w-0 flex-col gap-3 rounded-lg border p-3", borrador ? "border-dashed border-primary/50 bg-primary/5" : "border-line")}>
      <p className="font-semibold">{titulo}</p>
      {children}
    </div>
  );

  return (
    <article aria-label={guia.clave === CLAVE_GENERAL ? "Guía general" : guia.nombre} className="@container flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-card p-4 text-sm">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h3 className="font-display text-base font-semibold break-words">{guia.clave === CLAVE_GENERAL ? "General" : guia.nombre}</h3>
        {guia.cantidad !== null && <span className="text-xs text-muted-foreground">{guia.cantidad === 1 ? "1 producto" : `${guia.cantidad} productos`}</span>}
        <Etiqueta tono={guia.activa ? "ok" : vacia ? "neutro" : "warn"}>{guia.activa ? "Encendida" : vacia ? "Sin configurar" : "Apagada"}</Etiqueta>
        {sugerida && <Etiqueta tono="marca">Borrador para revisar</Etiqueta>}
        {guia.origen && <Etiqueta tono="neutro">{guia.origen === "IA" ? "Sugerida por la IA" : "Editada por tu equipo"}</Etiqueta>}
        <span className="ml-auto flex items-center gap-2">
          <Label variante="opcion" htmlFor={`${id}-activa`}>
            Usar<span className="sr-only"> {nombre}</span>
          </Label>
          <Switch id={`${id}-activa`} checked={guia.activa} disabled={ocupado || editando !== null} onCheckedChange={(on) => correr(() => activarCategoriaAction(persona, guia.clave, on))} />
        </span>
      </div>
      {nota && <p className="text-muted-foreground">{nota}</p>}

      {editando ? (
        <EditorGuia guia={guia} borrador={editando === "borrador"} alTerminar={cerrar} alCancelar={() => cerrar()} />
      ) : sugerida ? (
        <>
          <Nota>La IA preparó una sugerencia. El bot no la usa hasta que la aceptes.</Nota>
          <div className="grid gap-3 @[40rem]:grid-cols-2">
            {columna(
              "Lo que tenés hoy",
              vacia ? (
                <p className="text-muted-foreground">Nada configurado.</p>
              ) : (
                <>
                  <Textos textos={guia} />
                  <Prioriza guia={guia} />
                </>
              ),
            )}
            {columna("Sugerencia de la IA (borrador)", <Textos textos={sugerida} />, true)}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" disabled={ocupado} onClick={() => correr(() => aceptarSugerenciaAction(persona, guia.clave))}>
              Usar esta sugerencia
            </Button>
            <Button ref={boton} type="button" size="sm" variant="outline" disabled={ocupado} onClick={() => abrir("borrador")}>
              Editar antes de usar
            </Button>
            <Button type="button" size="sm" variant="ghost" disabled={ocupado} onClick={() => correr(() => descartarSugerenciaAction(persona, guia.clave))}>
              Descartar
            </Button>
          </div>
        </>
      ) : (
        <>
          {!vacia && (
            <div className="grid gap-3 @[40rem]:grid-cols-[2fr_1fr]">
              <div className="flex min-w-0 flex-col gap-3">
                <Textos textos={guia} />
              </div>
              <Prioriza guia={guia} />
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button ref={boton} type="button" size="sm" variant="outline" aria-label={`${vacia ? "Configurar" : "Editar"} ${nombre}`} disabled={ocupado} onClick={() => abrir("actual")}>
              {vacia ? "Configurar" : "Editar"}
            </Button>
            <Button type="button" size="sm" variant="ghost" aria-label={`Sugerir con IA para ${nombre}`} disabled={!puedeSugerir || ocupado} onClick={() => correr(() => sugerirGuiaAction(persona, guia.clave))}>
              <Sparkles aria-hidden />
              Sugerir con IA
            </Button>
          </div>
        </>
      )}
      <Aviso estado={aviso} />
    </article>
  );
}
