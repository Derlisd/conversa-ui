import Link from "next/link";
import { Nota, Etiqueta } from "@/components/ui";
import { Seccion, TD, TH, TablaScroll } from "@/app/(panel)/costos/seccion";
import { nombreDeMes } from "@/lib/costos";
import { textoFaltante, type FaltanteTarifa } from "@/lib/costos-operador";
import { formatearNumero } from "@/lib/formato";
import { AccionConDialogo } from "../../accion-con-dialogo";
import { completarSinDato } from "../acciones";

export type PaginaFaltantes = { items: FaltanteTarifa[]; total: number; pagina: number; tamanio: number };

const href = (mes: string, actual: string, q: string, pagina: number) => {
  const p = new URLSearchParams();
  if (mes !== actual) p.set("mes", mes);
  if (q) p.set("fq", q);
  if (pagina > 1) p.set("fpagina", String(pagina));
  const s = p.toString();
  return `/costos-empresas/tarifas${s ? `?${s}` : ""}#faltantes`;
};

/**
 * Qué costos del mes siguen «Sin dato» por falta de tarifa: modelos de IA y categorías y destinos de Meta, con cuántos eventos y empresas.
 * Si ya hay una tarifa vigente se puede completar (siempre con confirmación). Paginado y con búsqueda en el servidor; el estado va en la
 * URL (`fq`, `fpagina`, `mes`), aparte de los de la lista de tarifas de abajo. Anda sin JavaScript.
 */
export function Faltantes({ pagina, mes, actual, q, parametrosDeLista }: { pagina: PaginaFaltantes; mes: string; actual: string; q: string; parametrosDeLista: [string, string][] }) {
  const ultima = Math.max(1, Math.ceil(pagina.total / pagina.tamanio));
  const completables = pagina.items.some((i) => i.tiene_tarifa);
  return (
    <Seccion
      id="faltantes"
      titulo="Lo que está sin dato por falta de tarifa"
      ayuda={`Costos de ${nombreDeMes(mes)} que no tienen importe todavía: sin dato no es cero, se muestran así hasta que haya una tarifa.`}
    >
      <form method="get" action="/costos-empresas/tarifas" className="flex flex-wrap items-end gap-2" role="search">
        {mes !== actual ? <input type="hidden" name="mes" value={mes} /> : null}
        {parametrosDeLista.map(([k, val]) => (
          <input key={k} type="hidden" name={k} value={val} />
        ))}
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          Buscar por modelo o categoría
          <input name="fq" defaultValue={q} maxLength={100} className="h-10 w-64 rounded-lg border border-line bg-surface px-3 text-sm text-ink" />
        </label>
        <button type="submit" className="h-10 rounded-lg border border-line px-3 text-sm font-medium text-ink hover:border-primary/60">
          Buscar
        </button>
        {q ? (
          <Link href={href(mes, actual, "", 1)} className="h-10 content-center text-sm text-muted-foreground underline">
            Limpiar
          </Link>
        ) : null}
      </form>

      {pagina.total === 0 ? (
        <p className="text-sm text-muted-foreground">{q ? "Nada coincide con esa búsqueda." : "No hay nada sin dato por falta de tarifa en este mes."}</p>
      ) : (
        <>
          <TablaScroll etiqueta="Costos sin dato por falta de tarifa">
            <thead>
              <tr>
                <th scope="col" className={TH}>Qué falta</th>
                <th scope="col" className={TH}>Moneda</th>
                <th scope="col" className={`${TH} text-right`}>Eventos</th>
                <th scope="col" className={`${TH} text-right`}>Empresas</th>
                <th scope="col" className={TH}>Estado</th>
              </tr>
            </thead>
            <tbody>
              {pagina.items.map((i) => (
                <tr key={`${i.tipo}|${i.clave}|${i.moneda}|${i.prefijo ?? ""}`}>
                  <td className={TD}>{textoFaltante(i)}</td>
                  <td className={`${TD} font-mono text-xs`}>{i.moneda}</td>
                  <td className={`${TD} text-right tabular-nums`}>{formatearNumero(i.eventos)}</td>
                  <td className={`${TD} text-right tabular-nums`}>{formatearNumero(i.empresas)}</td>
                  <td className={TD}>{i.tiene_tarifa ? <Etiqueta tono="ok">Hay tarifa: se puede completar</Etiqueta> : <Etiqueta tono="warn">Falta cargar la tarifa</Etiqueta>}</td>
                </tr>
              ))}
            </tbody>
          </TablaScroll>
          <nav aria-label="Páginas de lo que falta" className="flex flex-wrap items-center gap-3 text-sm">
            {pagina.pagina > 1 ? <Link href={href(mes, actual, q, pagina.pagina - 1)} className="underline">Anterior</Link> : <span className="text-muted-foreground">Anterior</span>}
            <span className="text-muted-foreground tabular-nums">
              Página {pagina.pagina} de {ultima} · {formatearNumero(pagina.total)} {pagina.total === 1 ? "pendiente" : "pendientes"}
            </span>
            {pagina.pagina < ultima ? <Link href={href(mes, actual, q, pagina.pagina + 1)} className="underline">Siguiente</Link> : <span className="text-muted-foreground">Siguiente</span>}
          </nav>
        </>
      )}

      <div className="flex flex-col items-start gap-2">
        {pagina.total > 0 && !completables ? <Nota tono="info">Todavía no hay tarifa vigente para nada de esta página: cargala abajo y después completá.</Nota> : null}
        <AccionConDialogo
          accion={completarSinDato.bind(null, "")}
          boton="Completar lo que está sin dato"
          contexto={nombreDeMes(mes)}
          titulo="¿Completar lo que está sin dato?"
          mensaje={`Vamos a calcular, con la tarifa vigente, los costos de ${nombreDeMes(mes)} de todas las empresas que hoy no tienen importe. Quedan registrados como un ajuste y marcados como calculados con tarifa; nunca se cambia un importe que ya se conoce. Lo que no tenga una tarifa vigente sigue sin dato. Es seguro repetirlo.`}
          confirmar="Sí, completar"
          enCurso="Completando…"
          variante="default"
        >
          <input type="hidden" name="mes" value={mes} />
        </AccionConDialogo>
      </div>
    </Seccion>
  );
}
