import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { Etiqueta } from "@/components/ui";
import { nombreDeContacto, usuarioDeRed } from "@/lib/contacto";
import { formatearFecha } from "@/lib/formato";
import { ETIQUETA_FILTRO, ETIQUETA_PASO, FILTROS_CONVERSACION, formatoMinutos, type ConversacionTablero, type Pagina } from "@/lib/ruteo-tipos";
import { urlTablero, type ConsultaTablero } from "./consulta";

const nombreDe = (c: ConversacionTablero) => nombreDeContacto({ nombre: c.contacto_nombre }, c.canal_tipo);
const usuarioDe = (c: ConversacionTablero) => usuarioDeRed({ usuario_red: c.contacto_usuario_red });

/** Las conversaciones detrás de un número: lista paginada en el servidor, con búsqueda; cada una abre Chatwoot en otra pestaña. */
export function ConversacionesDelTablero({ lectura, consulta }: { lectura: Pagina<ConversacionTablero>; consulta: ConsultaTablero }) {
  const paginas = Math.max(1, Math.ceil(lectura.total / consulta.tamanio));
  const titulo = consulta.filtro ? ETIQUETA_FILTRO[consulta.filtro] : "Todas las del período";
  return (
    <section aria-label="Conversaciones" className="flex flex-col gap-3">
      <h2 className="font-display text-base font-semibold">{`Conversaciones: ${titulo}`}</h2>
      <nav aria-label="Filtrar conversaciones" className="flex flex-wrap gap-1.5 text-sm">
        {(["", ...FILTROS_CONVERSACION] as const).map((f) => (
          <Link key={f || "todas"} href={urlTablero(consulta, { filtro: f })} aria-current={consulta.filtro === f ? "true" : undefined} className="rounded-full border border-line px-3 py-1 hover:border-primary/60 aria-[current=true]:border-primary aria-[current=true]:bg-primary/10 aria-[current=true]:text-primary">
            {f ? ETIQUETA_FILTRO[f] : "Todas"}
          </Link>
        ))}
      </nav>
      <form method="get" action="/ruteo/tablero" className="flex flex-wrap items-end gap-2" role="search">
        {[...new URLSearchParams(urlTablero(consulta, { q: "" }).split("?")[1] ?? "")].map(([k, v]) => (k === "q" || k === "pagina" ? null : <input key={k} type="hidden" name={k} value={v} />))}
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-ink">Buscar conversación</span>
          <input name="q" defaultValue={consulta.q} placeholder="Nombre del cliente o email de la persona" className="h-10 w-72 rounded-lg border border-line bg-surface px-3 text-sm" />
        </label>
        <button type="submit" className="h-10 rounded-lg border border-line px-3 text-sm font-medium">Buscar</button>
      </form>
      <div className="overflow-x-auto rounded-2xl border border-line">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Conversaciones</caption>
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">Cliente</th>
              <th scope="col" className="px-3 py-2 font-medium">Asignada a</th>
              <th scope="col" className="px-3 py-2 font-medium">Por qué</th>
              <th scope="col" className="px-3 py-2 font-medium">Desde</th>
              <th scope="col" className="px-3 py-2 font-medium">Espera</th>
              <th scope="col" className="px-3 py-2 font-medium"><span className="sr-only">Abrir</span></th>
            </tr>
          </thead>
          <tbody>
            {lectura.items.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-muted-foreground">{consulta.q || consulta.filtro ? "No hay conversaciones con ese filtro." : "Todavía no hay conversaciones en este período."}</td>
              </tr>
            ) : null}
            {lectura.items.map((c) => (
              <tr key={c.id} className="border-t border-line align-top">
                <td className="px-3 py-2 font-medium text-ink">{nombreDe(c)}{usuarioDe(c) ? <span className="block text-xs font-normal text-muted-foreground">{usuarioDe(c)}</span> : null}</td>
                <td className="px-3 py-2">
                  {c.asignado_email ? <span className="break-all">{c.asignado_email}</span> : c.equipo_nombre ? <span>{`Equipo ${c.equipo_nombre}`}</span> : <Etiqueta tono="warn">Sin asignar</Etiqueta>}
                  {c.manual ? <span className="ms-1"><Etiqueta tono="info">A mano</Etiqueta></span> : null}
                </td>
                <td className="px-3 py-2 text-xs text-muted-foreground">{c.paso ? (ETIQUETA_PASO[c.paso] ?? c.paso) : "—"}{c.area ? ` · ${c.area}` : ""}</td>
                <td className="px-3 py-2 text-xs tabular-nums">{formatearFecha(c.asignado_en)}</td>
                <td className="px-3 py-2 text-xs tabular-nums">
                  {c.primera_respuesta_en ? "Respondida" : formatoMinutos(c.espera_minutos)}
                  {c.sla_vencido ? <span className="ms-1"><Etiqueta tono="bad">Plazo vencido</Etiqueta></span> : null}
                </td>
                <td className="px-3 py-2 text-right">
                  {c.chatwoot_url ? (
                    <a href={c.chatwoot_url} target="_blank" rel="noopener noreferrer" aria-label={`Abrir en Chatwoot la conversación de ${nombreDe(c)}`} className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline">
                      Chatwoot <ExternalLink className="size-3.5" aria-hidden />
                    </a>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground tabular-nums">{`${lectura.total} ${lectura.total === 1 ? "conversación" : "conversaciones"}`}</p>
      {paginas > 1 ? (
        <nav aria-label="Páginas de conversaciones" className="flex items-center gap-3 text-sm">
          {consulta.pagina > 1 ? <Link href={urlTablero(consulta, { pagina: consulta.pagina - 1 })} className="underline">Anterior</Link> : null}
          <span className="text-muted-foreground tabular-nums">{`Página ${consulta.pagina} de ${paginas}`}</span>
          {consulta.pagina < paginas ? <Link href={urlTablero(consulta, { pagina: consulta.pagina + 1 })} className="underline">Siguiente</Link> : null}
        </nav>
      ) : null}
    </section>
  );
}
