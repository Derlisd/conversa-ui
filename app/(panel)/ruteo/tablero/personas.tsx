import Link from "next/link";
import { ETIQUETA_PASO, formatoSegundos, type FilaPersonaTablero, type Pagina } from "@/lib/ruteo-tipos";
import { urlTablero, type ConsultaTablero, type OrdenPersonas } from "./consulta";

const COLUMNAS_ORDENABLES: Partial<Record<OrdenPersonas, string>> = { email: "Persona", recibidas: "Recibidas", mediana: "Primera respuesta (mediana)" };

function Encabezado({ orden, consulta, texto }: { orden: OrdenPersonas; consulta: ConsultaTablero; texto: string }) {
  const activo = consulta.porden === orden;
  const dir = activo && consulta.pdir === "asc" ? "desc" : "asc";
  return (
    <th scope="col" aria-sort={activo ? (consulta.pdir === "asc" ? "ascending" : "descending") : undefined} className="px-3 py-2 font-medium">
      <Link href={urlTablero(consulta, { porden: orden, pdir: dir })} className="hover:text-ink">{texto}{activo ? (consulta.pdir === "asc" ? " ↑" : " ↓") : ""}</Link>
    </th>
  );
}

/** Cómo le fue a cada persona en el rango. El AGENTE recibe sólo su fila. Las respuestas ajenas (D1) van en dos columnas: dadas y recibidas. */
export function PersonasDelTablero({ lectura, consulta, soloUna }: { lectura: Pagina<FilaPersonaTablero>; consulta: ConsultaTablero; soloUna: boolean }) {
  const paginas = Math.max(1, Math.ceil(lectura.total / lectura.tamanio));
  const abrir = (u: string, filtro: ConsultaTablero["filtro"]) => urlTablero(consulta, { usuario_id: u, filtro });
  return (
    <section aria-label="Por persona" className="flex flex-col gap-3">
      <h2 className="font-display text-base font-semibold">Por persona</h2>
      {soloUna ? null : (
        <form method="get" action="/ruteo/tablero" className="flex flex-wrap items-end gap-2" role="search">
          {[...new URLSearchParams(urlTablero(consulta, { pq: "" }).split("?")[1] ?? "")].map(([k, v]) => (k === "pq" || k === "ppagina" ? null : <input key={k} type="hidden" name={k} value={v} />))}
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-ink">Buscar persona</span>
            <input name="pq" defaultValue={consulta.pq} placeholder="Email" className="h-10 w-60 rounded-lg border border-line bg-surface px-3 text-sm" />
          </label>
          <button type="submit" className="h-10 rounded-lg border border-line px-3 text-sm font-medium">Buscar</button>
        </form>
      )}
      <div className="overflow-x-auto rounded-2xl border border-line">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Resultados por persona</caption>
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              <Encabezado orden="email" consulta={consulta} texto={COLUMNAS_ORDENABLES.email!} />
              <th scope="col" className="px-3 py-2 text-right font-medium">Abiertas</th>
              <Encabezado orden="recibidas" consulta={consulta} texto={COLUMNAS_ORDENABLES.recibidas!} />
              <th scope="col" className="px-3 py-2 font-medium">Por qué le llegaron</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Respondidas</th>
              <Encabezado orden="mediana" consulta={consulta} texto={COLUMNAS_ORDENABLES.mediana!} />
              <th scope="col" className="px-3 py-2 text-right font-medium" title="Se cuenta a quien dejó vencer el plazo, aunque después la conversación pase a otra persona.">
                Dentro del plazo
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Al respaldo</th>
              <th scope="col" className="px-3 py-2 text-right font-medium" title="Veces que respondió a un cliente de otra persona.">Respuestas ajenas dadas</th>
              <th scope="col" className="px-3 py-2 text-right font-medium" title="Veces que otra persona respondió a un cliente suyo.">Respuestas ajenas recibidas</th>
              <th scope="col" className="px-3 py-2 text-right font-medium" title="Conversaciones que alguien le pasó a mano en Chatwoot.">Pasadas a mano</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {lectura.items.length === 0 ? (
              <tr>
                <td colSpan={11} className="px-3 py-6 text-center text-muted-foreground">{consulta.pq ? "Nadie coincide con la búsqueda." : "Todavía no hay datos en este período."}</td>
              </tr>
            ) : null}
            {lectura.items.map((p) => (
              <tr key={p.usuario_id} className="border-t border-line align-top">
                <td className="px-3 py-2 break-all font-medium text-ink">{p.email}</td>
                <td className="px-3 py-2 text-right"><Link href={abrir(p.usuario_id, "abiertas")} className="text-primary underline-offset-4 hover:underline">{p.abiertas}</Link></td>
                <td className="px-3 py-2 text-right"><Link href={abrir(p.usuario_id, "")} className="text-primary underline-offset-4 hover:underline">{p.recibidas}</Link></td>
                <td className="px-3 py-2 text-xs text-muted-foreground">
                  {Object.entries(p.por_paso).filter(([, n]) => n > 0).map(([k, n]) => `${ETIQUETA_PASO[k] ?? k}: ${n}`).join(" · ") || "—"}
                </td>
                <td className="px-3 py-2 text-right">{p.respondidas}</td>
                <td className="px-3 py-2 text-right">{formatoSegundos(p.mediana_primera_respuesta_s)}</td>
                <td className="px-3 py-2 text-right" title="Se cuenta a quien dejó vencer el plazo, aunque después la conversación pase a otra persona.">{p.pct_dentro_sla === null ? "—" : `${Math.round(p.pct_dentro_sla)} %`}</td>
                <td className="px-3 py-2 text-right"><Link href={abrir(p.usuario_id, "respaldo")} className="text-primary underline-offset-4 hover:underline">{p.derivadas_a_respaldo}</Link></td>
                <td className="px-3 py-2 text-right"><Link href={abrir(p.usuario_id, "respuesta_ajena")} className="text-primary underline-offset-4 hover:underline">{p.respuestas_ajenas_dadas}</Link></td>
                <td className="px-3 py-2 text-right">{p.respuestas_ajenas_recibidas}</td>
                <td className="px-3 py-2 text-right"><Link href={abrir(p.usuario_id, "manual")} className="text-primary underline-offset-4 hover:underline">{p.reasignaciones_manuales}</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">«Dentro del plazo» cuenta a quien dejó vencer el plazo, aunque la conversación se haya pasado a otra persona después.</p>
      {paginas > 1 ? (
        <nav aria-label="Páginas de personas" className="flex items-center gap-3 text-sm">
          {consulta.ppagina > 1 ? <Link href={urlTablero(consulta, { ppagina: consulta.ppagina - 1 })} className="underline">Anterior</Link> : null}
          <span className="text-muted-foreground tabular-nums">{`Página ${consulta.ppagina} de ${paginas}`}</span>
          {consulta.ppagina < paginas ? <Link href={urlTablero(consulta, { ppagina: consulta.ppagina + 1 })} className="underline">Siguiente</Link> : null}
        </nav>
      ) : null}
    </section>
  );
}
