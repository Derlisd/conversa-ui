import Link from "next/link";
import type { Ahora } from "@/lib/ruteo-tipos";
import { formatoMinutos } from "@/lib/ruteo-tipos";
import { urlTablero, type ConsultaTablero } from "./consulta";

function Numero({ href, etiqueta, valor, detalle, tono }: { href: string; etiqueta: string; valor: number; detalle?: string; tono?: "bad" | "warn" }) {
  return (
    <Link
      href={href}
      className={`flex flex-col gap-0.5 rounded-2xl border bg-surface px-4 py-3 outline-none hover:border-primary/60 focus-visible:ring-2 focus-visible:ring-primary/40 ${tono === "bad" ? "border-bad" : tono === "warn" ? "border-warn" : "border-line"}`}
      aria-label={`${etiqueta}: ${valor}. Ver las conversaciones`}
    >
      <span className="font-mono text-[11px] tracking-[0.12em] text-muted-foreground uppercase">{etiqueta}</span>
      <span className={`font-display text-2xl font-semibold tabular-nums ${tono === "bad" ? "text-bad-ink" : tono === "warn" ? "text-warn-ink" : "text-ink"}`}>{valor}</span>
      {detalle ? <span className="text-xs text-muted-foreground">{detalle}</span> : null}
    </Link>
  );
}

/** La foto de ahora: cada número es un enlace a la lista de conversaciones con su filtro. El AGENTE no tiene «sin asignar» (es del equipo, no suyo). */
export function AhoraDelTablero({ ahora, consulta }: { ahora: Ahora; consulta: ConsultaTablero }) {
  const ir = (filtro: ConsultaTablero["filtro"]) => urlTablero(consulta, { filtro });
  const sin = ahora.sin_asignar;
  const esp = ahora.esperando_primera_respuesta;
  return (
    <section aria-label="Ahora" className="flex flex-col gap-3">
      <h2 className="font-display text-base font-semibold">Ahora</h2>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-3">
        {sin ? <Numero href={ir("sin_asignar")} etiqueta="Sin asignar" valor={sin.total} detalle={sin.total ? `la más antigua espera ${formatoMinutos(sin.mas_antigua_minutos)}` : undefined} tono={sin.total > 0 ? "warn" : undefined} /> : null}
        <Numero href={ir("esperando")} etiqueta="Esperando respuesta" valor={esp.total} detalle={esp.total ? `la más antigua: ${formatoMinutos(esp.mas_antigua_minutos)}` : undefined} />
        <Numero href={ir("sla_vencido")} etiqueta="Plazo vencido" valor={ahora.sla_vencidos} tono={ahora.sla_vencidos > 0 ? "bad" : undefined} />
      </div>
      {ahora.abiertas_por_persona.length > 0 ? (
        <div className="overflow-x-auto rounded-2xl border border-line">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Conversaciones abiertas por persona</caption>
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">Persona</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Abiertas</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Esperando respuesta</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {ahora.abiertas_por_persona.map((p) => (
                <tr key={p.usuario_id} className="border-t border-line">
                  <td className="px-3 py-2 break-all">{p.email}</td>
                  <td className="px-3 py-2 text-right">
                    <Link href={urlTablero(consulta, { filtro: "abiertas", usuario_id: p.usuario_id })} className="font-medium text-primary underline-offset-4 hover:underline">{p.abiertas}</Link>
                  </td>
                  <td className="px-3 py-2 text-right">
                    <Link href={urlTablero(consulta, { filtro: "esperando", usuario_id: p.usuario_id })} className="font-medium text-primary underline-offset-4 hover:underline">{p.esperando}</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
