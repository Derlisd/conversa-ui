"use client";

import { Globe } from "lucide-react";
import { Button, Card, CardContent, CLASES_TONO, DialogoConfirmar, EmptyState, Nota, cn } from "@/components/ui";
import { ConfirmarSinJs, useHidratado } from "../confirmar-sin-js";
import { usePersona } from "../persona";
import { useConfirmarFila } from "../useConfirmarFila";
import { quitarHostAction } from "./acciones";

export type FilaHost = { id: string; host: string; creado: string };

const consecuenciaDe = (host: string, total: number) =>
  total === 1
    ? "Es el último host de la lista. Si lo quitás, tu lista queda vacía y Novasis Conecta podrá mandar a CUALQUIER destino público, no sólo al que elegiste."
    : `Novasis Conecta dejará de poder mandar a ${host}. Los demás hosts de la lista siguen permitidos.`;

/**
 * La política (qué destinos se permiten) y la lista de hosts, con "Quitar" detrás de un diálogo que dice la consecuencia.
 * La política es una región viva que NO se va con la fila: pasa de "sólo a los hosts de esta lista" a "cualquier destino
 * público" cuando se quita el último host, y eso es un cambio de POLÍTICA que no puede pasar en silencio. Es también el aviso
 * del resultado de quitar (la fila desaparece, y con ella cualquier mensaje que llevara adentro) y recibe el foco.
 */
export function ListaHosts({ hosts }: { hosts: FilaHost[] }) {
  const persona = usePersona();
  const { region, ...c } = useConfirmarFila<FilaHost>(
    // `true` sólo donde la consecuencia dice "CUALQUIER destino": la confirmación viaja con lo que se mostró, en el render actual.
    (persona, id) => quitarHostAction(persona, id, hosts.length === 1),
    "Quitaste el host de la lista.",
  );
  const hidratado = useHidratado();
  return (
    <>
      <div ref={region} role="status" tabIndex={-1} className="rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-primary/30">
        {c.resultado ? <p className={cn("mb-2 rounded-xl px-3 py-2 text-[13px]", CLASES_TONO.ok)}>{c.resultado}</p> : null}
        <Nota tono={hosts.length === 0 ? "warn" : "info"}>
          {hosts.length === 0
            ? "Tu lista está vacía: se puede mandar a cualquier destino público. Si agregás un host, sólo se podrá mandar a los de la lista."
            : `Sólo se puede mandar a los hosts de esta lista (${hosts.length === 1 ? "1 host" : `${hosts.length} hosts`}). Quitar el último vuelve a permitir cualquier destino público.`}
        </Nota>
      </div>
      {hosts.length === 0 ? (
        <Card className="py-2">
          <EmptyState icono={<Globe className="size-5" aria-hidden />} titulo="Sin hosts en la lista" />
        </Card>
      ) : (
        <ul className="grid gap-3" aria-label="Hosts">
          {hosts.map((h) => (
            <li key={h.id}>
              <Card className="gap-3 py-4">
                <CardContent className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <h2 className="font-mono text-sm font-semibold [overflow-wrap:anywhere]">{h.host}</h2>
                    <span className="text-xs text-muted-foreground">Desde {h.creado}</span>
                  </div>
                  {hidratado ? (
                    <Button type="button" variant="outline" size="sm" className="w-fit" aria-label={`Quitar el host ${h.host}`} onClick={() => c.abrir(h)}>
                      Quitar
                    </Button>
                  ) : (
                    <ConfirmarSinJs
                      etiqueta="Quitar"
                      consecuencia={consecuenciaDe(h.host, hosts.length)}
                      confirmar="Sí, quitar"
                      enCurso="Quitando…"
                      accion={quitarHostAction.bind(null, persona, h.id, hosts.length === 1)}
                    />
                  )}
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
      {c.fila ? (
        <DialogoConfirmar
          key={c.fila.id}
          abierto={c.abierto}
          destructivo
          titulo="Quitar el host"
          mensaje={
            <>
              <span className="font-mono break-all">{c.fila.host}</span>
              <br />
              {consecuenciaDe(c.fila.host, hosts.length)}
            </>
          }
          textoConfirmar="Sí, quitar"
          textoEnviando="Quitando…"
          enviando={c.enviando}
          error={c.error}
          confirmarBloqueado={c.bloqueado}
          onConfirmar={c.confirmar}
          onCerrar={c.cerrar}
          alCerrarFoco={c.alCerrarFoco}
        />
      ) : null}
    </>
  );
}
