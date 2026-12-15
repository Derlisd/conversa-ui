import { Etiqueta } from "@/components/ui";
import { Importe } from "@/componentes/importe";
import { Seccion, TD, TH, TablaScroll } from "@/app/(panel)/costos/seccion";
import { etiquetaCategoria, etiquetaPagador, type DetalleCostosEmpresa } from "@/lib/costos-operador";
import { formatearNumero } from "@/lib/formato";

function Cifra({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-xl border border-line px-3 py-2.5">
      <dt className="text-xs font-medium text-muted-foreground">{titulo}</dt>
      <dd className="m-0 text-base font-semibold text-ink">{children}</dd>
    </div>
  );
}

/**
 * El mes de UNA empresa: costo de Novasis, venta y margen arriba; abajo, quién paga, en qué categoría y con qué modelo. Sin dato no es
 * cero («Sin dato» o «+ N sin dato»), las monedas van aparte y lo estimado y la habilidad deducida se marcan.
 */
export function DetalleCostos({ d }: { d: DetalleCostosEmpresa }) {
  const vacio = d.por_categoria.length === 0 && d.por_pagador.length === 0 && d.costo.length === 0;
  return (
    <>
      <Seccion id="resumen" titulo="Costo, venta y margen del mes" ayuda="Costo de Novasis es lo que paga Novasis (plan y respuestas extra). El margen es la venta menos ese costo.">
        <dl className="m-0 grid gap-3 @sm:grid-cols-3">
          <Cifra titulo="Costo de Novasis">
            <Importe valor={d.costo} estimado={d.estimados > 0} />
          </Cifra>
          <Cifra titulo="Venta (respuestas extra)">
            <Importe valor={d.venta} cero="Sin venta" />
          </Cifra>
          <Cifra titulo="Margen">
            <Importe valor={d.margen} cero="Margen cero" estimado={d.estimados > 0 && d.margen !== null} />
          </Cifra>
        </dl>
        {d.estimados > 0 ? (
          <p className="text-xs text-muted-foreground">
            {formatearNumero(d.estimados)} {d.estimados === 1 ? "evento tiene" : "eventos tienen"} un importe estimado (zona o moneda de Meta supuestas, o la apertura del libro): el costo es aproximado.
          </p>
        ) : null}
      </Seccion>
      {vacio ? (
        <p className="text-sm text-muted-foreground">No hay movimientos de costos de esta empresa en el mes elegido.</p>
      ) : (
        <>
          <Seccion id="pagadores" titulo="Quién paga" ayuda="Solo lo que paga Novasis entra en el costo y el margen; lo que la empresa paga directo a Meta, a su proveedor de IA o al de su canal se muestra aparte.">
            <TablaScroll etiqueta="Costos por quién paga">
              <thead>
                <tr>
                  <th scope="col" className={TH}>Quién paga</th>
                  <th scope="col" className={`${TH} text-right`}>Respuestas</th>
                  <th scope="col" className={`${TH} text-right`}>Costo</th>
                  <th scope="col" className={`${TH} text-right`}>Venta</th>
                </tr>
              </thead>
              <tbody>
                {d.por_pagador.map((p) => (
                  <tr key={p.pagador}>
                    <td className={TD}>{etiquetaPagador(p.pagador)}</td>
                    <td className={`${TD} text-right tabular-nums`}>{formatearNumero(p.respuestas)}</td>
                    <td className={`${TD} text-right`}><Importe valor={p.costo} /></td>
                    <td className={`${TD} text-right`}><Importe valor={p.venta} cero="Sin venta" /></td>
                  </tr>
                ))}
              </tbody>
            </TablaScroll>
          </Seccion>
          <Seccion id="categorias" titulo="Por categoría" ayuda="En qué se gastó. «Habilidad deducida»: no se registró qué habilidad del asistente la generó y se dedujo por el tipo de gasto.">
            <TablaScroll etiqueta="Costos por categoría">
              <thead>
                <tr>
                  <th scope="col" className={TH}>Categoría</th>
                  <th scope="col" className={TH}>Quién paga</th>
                  <th scope="col" className={`${TH} text-right`}>Eventos</th>
                  <th scope="col" className={`${TH} text-right`}>Costo</th>
                  <th scope="col" className={TH}>Notas</th>
                </tr>
              </thead>
              <tbody>
                {d.por_categoria.map((c) => (
                  <tr key={`${c.categoria}|${c.pagador}`}>
                    <td className={TD}>{etiquetaCategoria(c.categoria)}</td>
                    <td className={TD}>{etiquetaPagador(c.pagador)}</td>
                    <td className={`${TD} text-right tabular-nums`}>{formatearNumero(c.eventos)}</td>
                    <td className={`${TD} text-right`}><Importe valor={c.costo} estimado={c.estimados > 0} /></td>
                    <td className={TD}>
                      <span className="flex flex-wrap gap-1">
                        {c.habilidad_deducida ? <Etiqueta tono="info">Habilidad deducida</Etiqueta> : null}
                        {c.estimados > 0 ? <Etiqueta tono="warn">{formatearNumero(c.estimados)} estimados</Etiqueta> : null}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </TablaScroll>
          </Seccion>
          {d.por_modelo.length > 0 ? (
            <Seccion id="modelos" titulo="Por modelo de IA" ayuda="Cuántas llamadas hizo cada modelo y cuánto texto procesó (entrada: lo que se le manda; salida: lo que contesta).">
              <TablaScroll etiqueta="Costos por modelo de IA">
                <thead>
                  <tr>
                    <th scope="col" className={TH}>Modelo</th>
                    <th scope="col" className={TH}>Quién paga</th>
                    <th scope="col" className={`${TH} text-right`}>Llamadas</th>
                    <th scope="col" className={`${TH} text-right`}>Texto de entrada</th>
                    <th scope="col" className={`${TH} text-right`}>Texto de salida</th>
                    <th scope="col" className={`${TH} text-right`}>Costo</th>
                  </tr>
                </thead>
                <tbody>
                  {d.por_modelo.map((m) => (
                    <tr key={`${m.modelo ?? ""}|${m.pagador}`}>
                      <td className={`${TD} font-mono text-xs`}>{m.modelo ?? <span className="font-sans text-muted-foreground">Sin modelo informado</span>}</td>
                      <td className={TD}>{etiquetaPagador(m.pagador)}</td>
                      <td className={`${TD} text-right tabular-nums`}>{formatearNumero(m.llamadas)}</td>
                      <td className={`${TD} text-right tabular-nums`}>{formatearNumero(m.tokens_entrada)}</td>
                      <td className={`${TD} text-right tabular-nums`}>{formatearNumero(m.tokens_salida)}</td>
                      <td className={`${TD} text-right`}><Importe valor={m.costo} /></td>
                    </tr>
                  ))}
                </tbody>
              </TablaScroll>
            </Seccion>
          ) : null}
        </>
      )}
    </>
  );
}
