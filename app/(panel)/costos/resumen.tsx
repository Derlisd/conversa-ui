import Link from "next/link";
import { Nota, EmptyState } from "@/components/ui";
import { Importe } from "@/componentes/importe";
import { formatearFecha, formatearNumero } from "@/lib/formato";
import { AVISO_TEXTO, DETALLE_DESTINO, ETIQUETA_DESTINO, etiquetaHabilidad, mesesElegibles, nombreDeMes, type ResumenCostos } from "@/lib/costos";
import { Seccion, TD, TH, TablaScroll } from "./seccion";

/** Elegir el mes: un formulario GET (anda sin JavaScript). Cambiar de mes vuelve a la primera página de la lista. */
export function SelectorDeMes({ mes, actual }: { mes: string; actual: string }) {
  const meses = mesesElegibles(actual);
  if (!meses.includes(mes)) meses.push(mes);
  return (
    <form method="get" action="/costos" className="flex items-end gap-2">
      <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
        Mes
        <select name="mes" defaultValue={mes} className="h-10 rounded-lg border border-line bg-surface px-2 text-sm text-ink">
          {meses.map((m) => (
            <option key={m} value={m}>
              {nombreDeMes(m)}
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

function RespuestasIncluidas({ plan }: { plan: ResumenCostos["plan"] }) {
  const { incluidas, usadas, extra_usadas, tope_extra, precio_extra } = plan;
  const pct = incluidas && incluidas > 0 ? Math.round((usadas / incluidas) * 100) : null;
  return (
    <Seccion id="incluidas" titulo="Respuestas incluidas en tu plan" ayuda="Cada respuesta del asistente a un cliente cuenta una vez, aunque lleve varios mensajes o fotos.">
      {incluidas === null ? (
        <p className="text-sm text-ink">
          Usaste <b className="tabular-nums">{formatearNumero(usadas)}</b> respuestas este mes. Tu plan no tiene un máximo de respuestas.
        </p>
      ) : (
        <div className="flex flex-col gap-1.5">
          <p className="text-sm text-ink">
            <b className="tabular-nums">{formatearNumero(usadas)}</b> de <span className="tabular-nums">{formatearNumero(incluidas)}</span> respuestas usadas
            {pct !== null ? <span className="text-muted-foreground tabular-nums"> · {pct}%</span> : null}
          </p>
          <div
            role="meter"
            aria-label="Respuestas incluidas usadas"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.min(pct ?? 0, 100)}
            aria-valuetext={`${pct ?? 0}%`}
            className="h-2 w-full overflow-hidden rounded-full bg-muted"
          >
            <span className={`block h-full ${pct !== null && pct >= 100 ? "bg-bad" : pct !== null && pct >= 80 ? "bg-warn" : "bg-primary"}`} style={{ width: `${Math.min(pct ?? 0, 100)}%` }} />
          </div>
        </div>
      )}
      {extra_usadas > 0 || precio_extra ? (
        <p className="text-sm text-muted-foreground">
          Respuestas extra este mes: <b className="text-ink tabular-nums">{formatearNumero(extra_usadas)}</b>
          {tope_extra !== null ? <> de un máximo de {formatearNumero(tope_extra)}</> : null}
          {precio_extra ? (
            <>
              {" "}
              · Cada una cuesta <Importe valor={precio_extra} />
            </>
          ) : null}
          .
        </p>
      ) : null}
    </Seccion>
  );
}

function CuantoDebes({ r }: { r: ResumenCostos }) {
  return (
    <Seccion id="deuda" titulo="Cuánto debés y a quién" ayuda="Lo que se paga fuera de tu plan, separado por quién lo cobra. Las monedas no se suman entre sí.">
      {r.a_pagar.length === 0 ? (
        <p className="text-sm text-muted-foreground">En {nombreDeMes(r.mes)} no tenés nada para pagar fuera de tu plan.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line/60">
          {r.a_pagar.map((d) => (
            <li key={d.a} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2">
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink">{ETIQUETA_DESTINO[d.a]}</p>
                <p className="text-xs text-muted-foreground">{DETALLE_DESTINO[d.a]}</p>
              </div>
              <p className="text-sm font-semibold text-ink">
                <Importe valor={d.totales} />
              </p>
            </li>
          ))}
        </ul>
      )}
      {r.sin_conversacion.length > 0 ? (
        <p className="text-xs text-muted-foreground">
          Parte de esto no pertenece a una conversación: <Importe valor={r.sin_conversacion} />.
        </p>
      ) : null}
      {r.gratis_meta.length > 0 ? (
        <div className="flex flex-col gap-1 border-t border-line/60 pt-3">
          <h3 className="text-sm font-medium text-ink">Conversaciones gratis de Meta</h3>
          <ul className="text-sm text-muted-foreground">
            {r.gratis_meta.map((g) => (
              <li key={g.canal_id}>
                {g.identificador}: <b className="text-ink tabular-nums">{formatearNumero(g.usados)}</b>
                {g.incluidos !== null ? <> de {formatearNumero(g.incluidos)} gratis usadas</> : <> usadas (sin dato de cuántas incluye Meta)</>}
                {g.zona_supuesta ? <span> (calculado con el horario de Asunción)</span> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </Seccion>
  );
}

function PorHabilidad({ r }: { r: ResumenCostos }) {
  return (
    <Seccion id="habilidades" titulo="Por habilidad del asistente" ayuda="En qué se usaron las respuestas de este mes.">
      <TablaScroll etiqueta="Costos por habilidad">
        <thead>
          <tr>
            <th scope="col" className={TH}>Habilidad</th>
            <th scope="col" className={`${TH} text-right`}>Respuestas</th>
            <th scope="col" className={`${TH} text-right`}>Mensajes</th>
            <th scope="col" className={TH}>Costo</th>
          </tr>
        </thead>
        <tbody>
          {r.por_habilidad.map((h) => (
            <tr key={h.habilidad}>
              <th scope="row" className={`${TD} text-left font-medium`}>
                {etiquetaHabilidad(h.habilidad)}
                {h.habilidad_deducida ? (
                  <span className="ms-1 text-xs font-normal text-muted-foreground" title="Para los mensajes más viejos la habilidad se deduce: no quedó registrada.">
                    (deducida)
                  </span>
                ) : null}
              </th>
              <td className={`${TD} text-right tabular-nums`}>{formatearNumero(h.respuestas)}</td>
              <td className={`${TD} text-right tabular-nums`}>{formatearNumero(h.mensajes)}</td>
              <td className={TD}>
                <Importe valor={h.totales} incluido={h.incluido} estimado={h.estimado} />
              </td>
            </tr>
          ))}
        </tbody>
      </TablaScroll>
    </Seccion>
  );
}

/** Con todo vacío: explica desde cuándo se mide en vez de mostrar ceros. */
export function EstadoVacio({ r }: { r: ResumenCostos }) {
  return (
    <Seccion id="vacio" titulo="Todavía no hay consumos para mostrar">
      <EmptyState
        titulo={r.desde_cuando ? `No hubo consumos en ${nombreDeMes(r.mes)}` : "Todavía no medimos ningún consumo"}
        descripcion={
          r.desde_cuando
            ? `Medimos tus costos desde el ${formatearFecha(r.desde_cuando)}. Probá con otro mes, o volvé cuando tu asistente haya respondido.`
            : "Apenas tu asistente responda o se envíe un mensaje con costo, vas a ver acá cuánto se usó de tu plan y cuánto debés a cada proveedor."
        }
      />
    </Seccion>
  );
}

export function esVacio(r: ResumenCostos, hayConversaciones: boolean): boolean {
  return r.plan.usadas === 0 && r.plan.extra_usadas === 0 && r.a_pagar.length === 0 && r.por_habilidad.length === 0 && r.gratis_meta.length === 0 && !hayConversaciones;
}

export function Resumen({ r, vacio }: { r: ResumenCostos; vacio: boolean }) {
  return (
    <>
      {r.avisos.length > 0 ? (
        <div className="flex flex-col gap-2">
          {r.avisos.map((a) => (
            <Nota key={`${a.tipo}-${a.umbral}`} tono={a.umbral === 100 ? "bad" : "warn"}>
              {AVISO_TEXTO[a.tipo](a.umbral)}{" "}
              <Link href="#topes" className="underline">Ver los topes</Link>
            </Nota>
          ))}
        </div>
      ) : null}
      {vacio ? (
        <EstadoVacio r={r} />
      ) : (
        <>
          <RespuestasIncluidas plan={r.plan} />
          <CuantoDebes r={r} />
          <PorHabilidad r={r} />
        </>
      )}
    </>
  );
}
