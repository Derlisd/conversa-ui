import { Card, CardContent, CardDescription, CardHeader, CardTitle, Nota } from "@/components/ui";
import { usd, type MetricasCrm, type MuestraValidador } from "@/lib/integracion-crm";

const suma = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** Las métricas del mes de la integración, por día, y la muestra de turnos con números no verificados (sólo el operador la ve). */
export function MetricasIntegracion({ metricas, muestra }: { metricas: MetricasCrm; muestra: MuestraValidador }) {
  const dias = metricas.por_dia;
  const totales = [
    { etiqueta: "Resúmenes listos", valor: suma(dias.map((d) => d.resumenes.listo)) },
    { etiqueta: "Resúmenes fallidos", valor: suma(dias.map((d) => d.resumenes.fallidos)) },
    { etiqueta: "Leads nuevos", valor: suma(dias.map((d) => d.leads.lead_nuevo)) },
    { etiqueta: "Sugerencias del copiloto", valor: suma(dias.map((d) => d.copiloto.sugerencias)) },
    { etiqueta: "Audios transcriptos", valor: suma(dias.map((d) => d.transcripciones.lista)) },
    { etiqueta: "Audios fallidos", valor: suma(dias.map((d) => d.transcripciones.fallida)) },
    { etiqueta: "Números no verificados (observados)", valor: suma(dias.map((d) => d.validador.observados)) },
  ];
  const costo = suma(dias.map((d) => d.resumenes_costo_usd));
  return (
    <Card>
      <CardHeader>
        <CardTitle>Métricas del mes</CardTitle>
        <CardDescription>Sumas de los días del mes en curso (hora de Asunción).</CardDescription>
      </CardHeader>
      <CardContent className="@container flex flex-col gap-4">
        {metricas.alertas.resumenes_fallidos ? <Nota tono="bad">Más del 10 % de los resúmenes de la última hora quedaron sin sincronizar.</Nota> : null}
        {metricas.alertas.transcripcion_lenta ? <Nota tono="warn">La transcripción de audios está tardando más de 20 segundos (p95).</Nota> : null}
        <dl className="grid gap-x-6 gap-y-1 text-sm @md:grid-cols-2">
          {totales.map((t) => (
            <div key={t.etiqueta} className="flex justify-between gap-4 border-b border-line py-1">
              <dt className="text-muted-foreground">{t.etiqueta}</dt>
              <dd className="font-mono text-ink">{t.valor}</dd>
            </div>
          ))}
          <div className="flex justify-between gap-4 border-b border-line py-1">
            <dt className="text-muted-foreground">Costo de resúmenes (USD)</dt>
            <dd className="font-mono text-ink">{usd(costo)}</dd>
          </div>
        </dl>
        <div>
          <h3 className="font-mono text-[11px] font-medium tracking-[0.12em] text-muted-foreground uppercase">Turnos con números no verificados (30 días)</h3>
          {muestra.turnos.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">Ningún turno marcado en los últimos 30 días.</p>
          ) : (
            <ul className="mt-2 flex flex-col gap-2 text-sm">
              {muestra.turnos.map((t) => (
                <li key={t.turno_id} className="rounded-md border border-line p-2">
                  <span className="font-mono text-xs text-muted-foreground">{t.iniciado_en}</span>
                  <p className="mt-1 whitespace-pre-wrap text-ink">{t.texto ?? "(sin texto)"}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
