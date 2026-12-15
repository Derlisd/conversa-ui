import { mesesParaElegir } from "@/lib/costos-operador";
import { nombreDeMes } from "@/lib/costos";
import type { Consulta } from "@/lib/listado";

/**
 * Elegir el mes: un formulario GET (anda sin JavaScript). Lo demás de la consulta (búsqueda, filtros, orden y tamaño) viaja en campos
 * ocultos; la página no, porque con otro mes la lista cambia. Elegir el mes en curso no escribe `mes` en la URL.
 */
export function SelectorDeMes({ mes, actual, consulta, accion = "/costos-empresas" }: { mes: string; actual: string; consulta?: Consulta; accion?: string }) {
  const meses = mesesParaElegir(actual);
  if (!meses.includes(mes)) meses.push(mes);
  const ocultos: [string, string][] = [];
  if (consulta) {
    if (consulta.q) ocultos.push(["q", consulta.q]);
    if (consulta.orden) {
      ocultos.push(["orden", consulta.orden], ["dir", consulta.dir]);
    }
    if (consulta.tamanio !== 20) ocultos.push(["tamanio", String(consulta.tamanio)]);
    for (const [k, v] of Object.entries(consulta.filtros)) if (k !== "mes") ocultos.push([k, v]);
  }
  return (
    <form method="get" action={accion} className="flex items-end gap-2">
      {ocultos.map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
        Mes
        <select name="mes" defaultValue={mes} className="h-10 rounded-lg border border-line bg-surface px-2 text-sm text-ink">
          {meses.map((m) => (
            <option key={m} value={m}>
              {nombreDeMes(m)}
              {m === actual ? " (en curso)" : ""}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" className="h-10 rounded-lg border border-line px-3 text-sm font-medium text-ink hover:border-primary/60">
        Ver
      </button>
    </form>
  );
}
