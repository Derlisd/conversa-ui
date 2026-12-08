import { connection } from "next/server";
import { ConfirmarAccion } from "@/componentes/confirmar-accion";
import { RegionDeResultado } from "@/componentes/foco-tras-accion";
import { Globe } from "lucide-react";
import { Card, CardContent, EmptyState, Nota, PageHeader } from "@/components/ui";
import { formatearFecha } from "@/lib/formato";
import { leerMisHosts } from "@/lib/panel";
import { quitarHostAction } from "./acciones";
import { AgregarHost } from "./agregar";

export const metadata = { title: "Hosts permitidos — Conversa" };

/**
 * Los hosts a los que mi empresa puede mandar (webhooks, adjuntos por URL). Una lectura (`GET /hosts-permitidos`). La regla
 * de la API, dicha en pantalla porque es lo que sorprende: con la lista VACÍA se permite cualquier destino público; con al
 * menos un host, sólo esos. Agregar el primero cierra la puerta a todo lo demás.
 */
export default async function Hosts() {
  await connection();
  const hosts = await leerMisHosts();
  return (
    <div className="flex flex-col gap-5">
      <PageHeader titulo="Hosts permitidos" descripcion="A qué destinos puede mandar Conversa en nombre de tu empresa." />
      {/* Región viva: este párrafo pasa de "sólo a los hosts de esta lista" a "cualquier destino público" cuando se quita el último
          host, y eso es un cambio de POLÍTICA que no puede pasar en silencio. Es también el aviso del resultado de quitar: la ficha
          del host quitado desaparece, y con ella cualquier mensaje que llevara adentro. */}
      <RegionDeResultado clave={String(hosts.length)} className="rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-primary/30">
        <Nota tono={hosts.length === 0 ? "warn" : "info"}>
          {hosts.length === 0
            ? "Tu lista está vacía: se puede mandar a cualquier destino público. Si agregás un host, sólo se podrá mandar a los de la lista."
            : `Sólo se puede mandar a los hosts de esta lista (${hosts.length === 1 ? "1 host" : `${hosts.length} hosts`}). Quitar el último vuelve a permitir cualquier destino público.`}
        </Nota>
      </RegionDeResultado>
      {hosts.length === 0 ? (
        <Card className="py-2">
          <EmptyState icono={<Globe className="size-5" aria-hidden />} titulo="Sin hosts en la lista" descripcion="Agregá el primero abajo si querés limitar a qué destinos puede mandar Conversa." />
        </Card>
      ) : (
        <ul className="grid gap-3" aria-label="Hosts">
          {hosts.map((h) => (
            <li key={h.id}>
              <Card className="gap-3 py-4">
                <CardContent className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <h2 className="font-mono text-sm font-semibold [overflow-wrap:anywhere]">{h.host}</h2>
                    <span className="text-xs text-muted-foreground">Desde {formatearFecha(h.creado_en)}</span>
                  </div>
                  <ConfirmarAccion
                    etiqueta="Quitar"
                    consecuencia={
                      hosts.length === 1
                        ? "Es el último host de la lista. Si lo quitás, tu lista queda vacía y Conversa podrá mandar a CUALQUIER destino público, no sólo al que elegiste."
                        : `Conversa dejará de poder mandar a ${h.host}. Los demás hosts de la lista siguen permitidos.`
                    }
                    confirmar="Sí, quitar"
                    enCurso="Quitando…"
                    // `true` sólo donde la consecuencia de arriba dice "CUALQUIER destino": la confirmación viaja con lo que se mostró.
                    accion={quitarHostAction.bind(null, h.id, hosts.length === 1)}
                  />
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
      <AgregarHost hosts={hosts.map((h) => h.host)} />
    </div>
  );
}
