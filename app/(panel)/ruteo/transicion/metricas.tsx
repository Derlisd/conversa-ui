import { Card, CardContent, CardHeader, CardTitle, EmptyState } from "@/components/ui";
import { diaEnParaguay } from "@/lib/ruteo-fechas";
import type { Metricas } from "@/lib/ruteo-tipos";

export type TotalDia = { dia: string; con_codigo: number; ya_clientes: number; nuevos: number; enlace_descartado: number };

/** Suma los vendedores de cada día: el gráfico muestra cuántos contactos llegaron con algún código. */
export function totalesPorDia(dias: Metricas["dias"]): TotalDia[] {
  const mapa = new Map<string, TotalDia>();
  for (const d of dias) {
    const t = mapa.get(d.dia) ?? { dia: d.dia, con_codigo: 0, ya_clientes: 0, nuevos: 0, enlace_descartado: 0 };
    t.con_codigo += d.con_codigo;
    t.ya_clientes += d.ya_clientes;
    t.nuevos += d.nuevos;
    t.enlace_descartado += d.enlace_descartado;
    mapa.set(d.dia, t);
  }
  return [...mapa.values()].sort((a, b) => a.dia.localeCompare(b.dia));
}

const corto = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;

/** Cuántos contactos llegaron con un código, por día, y cuánto de la cartera ya migró. Barras en CSS: nada para cargar. */
export function MetricasDeTransicion({ metricas }: { metricas: Metricas }) {
  const dias = totalesPorDia(metricas.dias);
  const maximo = Math.max(1, ...dias.map((d) => d.con_codigo));
  const total = dias.reduce((s, d) => s + d.con_codigo, 0);
  return (
    <Card className="gap-4 py-5" role="region" aria-label="Métricas de la transición">
      <CardHeader>
        <CardTitle>
          <h2 className="font-display text-base font-semibold">Cómo va el pasaje</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        {dias.length === 0 ? (
          <EmptyState titulo="Todavía no llegó nadie con un código." descripcion="Cuando un cliente escriba desde el enlace o con el código de un vendedor, lo vas a ver acá." />
        ) : (
          <>
            <p className="text-sm text-muted-foreground">{`${total} ${total === 1 ? "contacto llegó" : "contactos llegaron"} con un código entre el ${corto(diaEnParaguay(metricas.desde))} y el ${corto(diaEnParaguay(metricas.hasta))}.`}</p>
            <div role="img" aria-label={`Contactos por día con código, hasta ${maximo} en un día`}>
              <div className="flex h-32 items-end gap-1 border-b border-line">
                {dias.map((d) => (
                  <div key={d.dia} className="flex h-full min-w-0 max-w-12 flex-1 flex-col items-center justify-end gap-0.5" title={`${corto(d.dia)}: ${d.con_codigo} (${d.nuevos} nuevos, ${d.ya_clientes} ya clientes)`}>
                    <span className="text-[11px] tabular-nums text-muted-foreground">{d.con_codigo}</span>
                    <div className="w-full rounded-t bg-primary" style={{ height: `${Math.max(4, (d.con_codigo / maximo) * 80)}%` }} />
                  </div>
                ))}
              </div>
              <div className="mt-1 flex gap-1">
                {dias.map((d) => (
                  <span key={d.dia} className="min-w-0 max-w-12 flex-1 text-center text-[11px] tabular-nums text-muted-foreground">
                    {corto(d.dia)}
                  </span>
                ))}
              </div>
            </div>
            <details className="text-sm">
              <summary className="cursor-pointer font-medium text-ink">Ver los números por día</summary>
              <table className="mt-2 w-full text-left text-xs">
                <thead className="text-muted-foreground">
                  <tr>
                    <th className="py-1 pe-3 font-medium">Día</th>
                    <th className="py-1 pe-3 font-medium">Con código</th>
                    <th className="py-1 pe-3 font-medium">Ya eran clientes</th>
                    <th className="py-1 pe-3 font-medium">Nuevos</th>
                    <th className="py-1 font-medium">Enlace descartado</th>
                  </tr>
                </thead>
                <tbody className="tabular-nums">
                  {dias.map((d) => (
                    <tr key={d.dia}>
                      <td className="py-0.5 pe-3">{corto(d.dia)}</td>
                      <td className="py-0.5 pe-3">{d.con_codigo}</td>
                      <td className="py-0.5 pe-3">{d.ya_clientes}</td>
                      <td className="py-0.5 pe-3">{d.nuevos}</td>
                      <td className="py-0.5">{d.enlace_descartado}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-2 text-xs text-muted-foreground">«Enlace descartado»: el cliente vino por el enlace de un vendedor pero en tu sistema de gestión es cliente de otro; manda tu sistema.</p>
            </details>
          </>
        )}
        {metricas.cartera === null ? <p className="text-xs text-muted-foreground">Tu sistema de gestión todavía no informa cuántos clientes con teléfono tiene cada vendedor, así que no podemos calcular el porcentaje de cartera migrada.</p> : null}
      </CardContent>
    </Card>
  );
}
