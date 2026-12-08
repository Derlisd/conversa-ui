import { IdentidadEmpresa } from "@/componentes/identidad-empresa";
import Link from "next/link";
import { Send } from "lucide-react";
import { Button, Campo, Card, EmptyState, Etiqueta, Nota, PageHeader, type Tono } from "@/components/ui";
import { calcularHilo, Hilo } from "@/componentes/hilo";
import { formatearFecha, formatearHoraConSegundos, formatearNumero } from "@/lib/formato";
import { ENTREGAS_POR_PAGINA, leerEmpresa, leerEntregas, leerWebhooksSalientes, type EstadoEntrega } from "@/lib/operador";
import { DATO } from "../../../estilos";
import { Migas } from "../../../migas";
import { PestanasEmpresa } from "../pestanas";
import { textoDeAviso } from "./aviso";
import { destino } from "../webhooks/destino";
import { ETIQUETA_ESTADO, ETIQUETA_EVENTO, ETIQUETA_FILTRO, FILTROS, consultaExtra, filtroValido, leerFiltrosExtra, rangoParaApi } from "./filtro";
import { prepararLote } from "./lote";
import { ReintentarLote, ReintentarUna } from "./reintentar";

const CONTROL = "h-9 rounded-lg border border-line bg-surface px-3 text-sm text-ink outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/15";

export const metadata = { title: "Entregas de la empresa — Novasis Conecta" };

const TONO_ESTADO: Record<EstadoEntrega, Tono> = { RENDIDA: "bad", ENTREGADA: "ok", PENDIENTE: "warn", CANCELADA: "warn" };

/**
 * Las entregas de webhooks salientes de UNA empresa, cada una con su hilo: la línea de tiempo de sus
 * intentos. Por defecto las RENDIDAS (a lo que lleva la alerta de "Hoy"), con filtro por estado.
 *
 * El nombre de la empresa sale de la lista de empresas del operador (no hay endpoint por id): una empresa
 * que no está ahí —un id inventado o ajeno— da 404, nunca otra cosa.
 *
 * El `payload` de cada entrega (mensajes y teléfonos de clientes finales) llega de la API y NO se muestra.
 */
export default async function EntregasDeEmpresa({
  params,
  searchParams,
}: {
  params: Promise<{ tenantId: string }>;
  searchParams: Promise<{ estado?: string; pagina?: string; r?: string; webhook_id?: string; desde?: string; hasta?: string }>;
}) {
  const { tenantId } = await params;
  const { estado, pagina: paginaCruda, r, ...crudosExtra } = await searchParams;
  const empresa = await leerEmpresa(tenantId);

  const filtro = filtroValido(estado) ?? "RENDIDA";
  const pagina = /^\d{1,5}$/.test(paginaCruda ?? "") && Number(paginaCruda) >= 1 ? Number(paginaCruda) : 1;
  const extra = leerFiltrosExtra(crudosExtra);
  const [{ filas, total }, webhooks] = await Promise.all([
    leerEntregas(empresa.id, { estado: filtro === "todas" ? undefined : (filtro as EstadoEntrega), pagina, webhookId: extra.webhook_id, ...rangoParaApi(extra) }),
    leerWebhooksSalientes(empresa.id),
  ]);
  const hayExtra = Object.keys(extra).length > 0;
  const aviso = textoDeAviso(r);

  // El lote lleva los ids de las RENDIDAS que esta página muestra (la API ignora lo demás, pero no se promete de más).
  const lote = prepararLote(filas.filter((f) => f.estado === "RENDIDA").map((f) => f.id));
  const desde = (pagina - 1) * ENTREGAS_POR_PAGINA + 1;
  const hasta = desde + filas.length - 1;
  const hayMas = total > hasta;
  const href = (f: string, p = 1) => `/empresas/${empresa.id}/entregas?estado=${f}${consultaExtra(extra)}${p > 1 ? `&pagina=${p}` : ""}`;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow={<Migas href="/empresas">Empresas</Migas>}
        titulo="Entregas"
        descripcion={
          <>
            de <b>{empresa.nombre}</b>
            <IdentidadEmpresa slug={empresa.slug} ruc={empresa.ruc} /> · cada hilo tiene su propia escala: no se comparan largos entre filas
          </>
        }
        acciones={lote.enviar.length > 0 ? <ReintentarLote tenantId={empresa.id} ids={lote.enviar} omitidas={lote.omitidas} fueraDePagina={filtro === "RENDIDA" ? total - filas.length : 0} filtro={filtro} extra={extra} /> : null}
      />
      <PestanasEmpresa tenantId={empresa.id} actual="entregas" />

      {aviso ? (
        <div role="status">
          <Nota tono="ok">{aviso}</Nota>
        </div>
      ) : null}

      <nav aria-label="Filtrar por estado" className="flex flex-wrap gap-1.5">
        {FILTROS.map((f) => (
          <Button key={f} asChild size="sm" variant={f === filtro ? "default" : "outline"}>
            <Link href={href(f)} aria-current={f === filtro ? "page" : undefined}>
              {ETIQUETA_FILTRO[f]}
            </Link>
          </Button>
        ))}
      </nav>

      {/* Un formulario GET: sin JavaScript también filtra (la URL lleva todo). */}
      <form method="get" aria-label="Filtrar entregas" className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="estado" value={filtro} />
        <Campo etiqueta="Endpoint" id="filtro-webhook">
          <select id="filtro-webhook" name="webhook_id" defaultValue={extra.webhook_id ?? ""} className={`${CONTROL} max-w-72`}>
            <option value="">Todos</option>
            {webhooks.map((w) => (
              <option key={w.id} value={w.id}>
                {destino(w.url)}
                {w.activo ? "" : " (de baja)"}
              </option>
            ))}
          </select>
        </Campo>
        <Campo etiqueta="Desde" id="filtro-desde">
          <input id="filtro-desde" name="desde" type="date" defaultValue={extra.desde ?? ""} className={CONTROL} />
        </Campo>
        <Campo etiqueta="Hasta" id="filtro-hasta">
          <input id="filtro-hasta" name="hasta" type="date" defaultValue={extra.hasta ?? ""} className={CONTROL} />
        </Campo>
        <Button type="submit" variant="outline" size="sm">
          Filtrar
        </Button>
        {hayExtra ? (
          <Button asChild variant="ghost" size="sm">
            <Link href={href(filtro).split("&")[0]}>Quitar estos filtros</Link>
          </Button>
        ) : null}
      </form>

      {filas.length === 0 ? (
        <Card className="gap-0 rounded-2xl border-line bg-surface py-0 shadow-none" role="status">
          <EmptyState
            icono={<Send className="size-5" aria-hidden />}
            titulo={
              total > 0
                ? "No hay entregas en esta página."
                : hayExtra
                  ? "No hay entregas que coincidan con estos filtros."
                  : filtro === "RENDIDA"
                  ? "Ninguna entrega se rindió. Los webhooks de esta empresa están recibiendo sus avisos."
                  : filtro === "todas"
                    ? "Esta empresa todavía no tiene ninguna entrega."
                    : `No hay entregas ${ETIQUETA_FILTRO[filtro].toLowerCase()}.`
            }
          />
        </Card>
      ) : (
        <section className="@container overflow-hidden rounded-2xl border border-line bg-surface" aria-label="Entregas">
          <p className={`${DATO} m-0 border-b border-line px-4 py-2.5 text-xs text-muted-foreground`}>
            {total > filas.length ? `Mostrando ${formatearNumero(desde)}–${formatearNumero(hasta)} de ${formatearNumero(total)}.` : `${formatearNumero(total)} ${total === 1 ? "entrega" : "entregas"}.`}
          </p>
          <ul className="m-0 list-none divide-y divide-line p-0">
            {filas.map((f) => {
              const recibida = new Date(f.creado_en);
              return (
                <li key={f.id} data-entrega={f.id} className="grid items-center gap-3 px-4 py-3.5 transition-colors hover:bg-muted/40 @min-[48rem]:grid-cols-[13rem_minmax(0,1fr)_auto] @min-[48rem]:gap-5">
                  <div>
                    <div className="text-[13.5px] font-semibold text-ink">{ETIQUETA_EVENTO[f.evento] ?? "Evento"}</div>
                    <div className={`${DATO} mt-0.5 text-[11.5px] text-muted-foreground`}>
                      {formatearFecha(f.creado_en)} · {formatearHoraConSegundos(recibida)}
                    </div>
                    <div className={`${DATO} mt-0.5 flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted-foreground`}>
                      <Etiqueta tono={TONO_ESTADO[f.estado]}>
                        <span data-estado={f.estado}>{ETIQUETA_ESTADO[f.estado]}</span>
                      </Etiqueta>
                      <span>· {calcularHilo({ intentos: f.intentos_detalle, creadoEn: f.creado_en, estado: f.estado, contados: f.intentos }).resumen}</span>
                    </div>
                    <div className={`${DATO} mt-0.5 text-[11.5px] text-muted-foreground`}>{f.id.slice(0, 8)}</div>
                  </div>
                  <Hilo intentos={f.intentos_detalle} creadoEn={f.creado_en} estado={f.estado} contados={f.intentos} ultimoError={f.ultimo_error} />
                  <div className="min-w-24">{f.estado === "RENDIDA" ? <ReintentarUna tenantId={empresa.id} entregaId={f.id} filtro={filtro} extra={extra} /> : null}</div>
                </li>
              );
            })}
          </ul>
          <p className="m-0 border-t border-line px-4 py-2.5 text-[12.5px] leading-relaxed text-muted-foreground [&_b]:font-semibold [&_b]:text-ink">
            Cada punto es el <b>cierre</b> de un intento, medido desde que se recibió el evento: incluye lo que tardó el destino en contestar. Dentro de una fila la separación es tiempo real, no un dibujo parejo; <b>cada hilo tiene su propia escala</b>, así que dos filas de igual largo pueden haber durado 31 s y 1 min 23 s: el tiempo está escrito bajo cada punto.
          </p>
          {pagina > 1 || hayMas ? (
            <nav aria-label="Páginas" className="flex justify-between gap-2 border-t border-line px-4 py-2.5">
              {pagina > 1 ? (
                <Button asChild variant="outline" size="sm">
                  <Link href={href(filtro, pagina - 1)}>← Anteriores</Link>
                </Button>
              ) : (
                <span />
              )}
              {hayMas ? (
                <Button asChild variant="outline" size="sm">
                  <Link href={href(filtro, pagina + 1)}>Siguientes →</Link>
                </Button>
              ) : null}
            </nav>
          ) : null}
        </section>
      )}
    </div>
  );
}
