import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { EmptyState, PageHeader } from "@/components/ui";
import { Importe } from "@/componentes/importe";
import { ErrorApi } from "@/lib/api";
import { etiquetaHabilidad, mesActual, nombreDeMes } from "@/lib/costos";
import { leerRespuestasDeConversacion } from "@/lib/costos-servidor";
import { formatearFecha, formatearNumero } from "@/lib/formato";
import { UUID } from "@/lib/formulario";
import { Seccion, TD, TH, TablaScroll } from "../seccion";

export const metadata = { title: "Costos de una conversación — Novasis Conecta" };

const MES = /^\d{4}-(0[1-9]|1[0-2])$/;
const uno = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/** Las respuestas de UNA conversación en el mes: cuáles estaban incluidas en el plan, cuáles se pagan y cuánto. */
export default async function CostosDeConversacion({
  params,
  searchParams,
}: {
  params: Promise<{ conversacionId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const { conversacionId } = await params;
  if (!UUID.test(conversacionId)) notFound();
  const sp = await searchParams;
  const actual = mesActual();
  const mes = MES.test(uno(sp.mes)) ? uno(sp.mes) : actual;
  const pedida = /^\d{1,5}$/.test(uno(sp.pagina)) ? Math.max(1, Number(uno(sp.pagina))) : 1;
  const tamanio = 50;
  let datos;
  try {
    datos = await leerRespuestasDeConversacion(conversacionId, mes, pedida, tamanio);
  } catch (error) {
    // Una conversación que no es de tu empresa (o ya no está) es un 404, igual que una ruta que no existe.
    if (error instanceof ErrorApi && error.status === 404) notFound();
    throw error;
  }
  const totalPaginas = Math.max(1, Math.ceil(datos.total / tamanio));
  const base = `/costos/${conversacionId}`;
  const href = (pagina: number) => `${base}?${new URLSearchParams({ ...(mes !== actual ? { mes } : {}), ...(pagina > 1 ? { pagina: String(pagina) } : {}) })}`.replace(/\?$/, "");
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={<Link href={mes !== actual ? `/costos?mes=${mes}` : "/costos"} className="underline-offset-2 hover:underline">← Volver a costos</Link>}
        titulo="Respuestas de la conversación"
        descripcion={`Lo que se respondió en ${nombreDeMes(mes)} y cómo se contó cada respuesta.`}
      />
      <Seccion id="respuestas" titulo="Respuestas">
        {datos.items.length === 0 ? (
          <EmptyState titulo="No hay respuestas en este mes" descripcion="Probá con otro mes desde la pantalla de costos." />
        ) : (
          <TablaScroll etiqueta="Respuestas de la conversación">
            <thead>
              <tr>
                <th scope="col" className={TH}>Fecha</th>
                <th scope="col" className={TH}>Habilidad</th>
                <th scope="col" className={`${TH} text-right`}>Mensajes</th>
                <th scope="col" className={`${TH} text-right`}>Fotos</th>
                <th scope="col" className={TH}>Costo</th>
              </tr>
            </thead>
            <tbody>
              {datos.items.map((r, i) => (
                <tr key={`${r.turno_id ?? r.mensaje_id ?? "x"}-${i}`}>
                  <td className={`${TD} whitespace-nowrap`}>{formatearFecha(r.fecha)}</td>
                  <td className={TD}>
                    {etiquetaHabilidad(r.habilidad)}
                    {r.habilidad_deducida ? <span className="ms-1 text-xs text-muted-foreground">(deducida)</span> : null}
                  </td>
                  <td className={`${TD} text-right tabular-nums`}>{formatearNumero(r.mensajes)}</td>
                  <td className={`${TD} text-right tabular-nums`}>{formatearNumero(r.fotos)}</td>
                  <td className={TD}>
                    <Importe valor={r.totales} incluido={r.incluido} estimado={r.estimado} />
                  </td>
                </tr>
              ))}
            </tbody>
          </TablaScroll>
        )}
        {datos.total > tamanio ? (
          <nav aria-label="Páginas de respuestas" className="flex items-center gap-3 text-sm">
            {pedida > 1 ? <Link href={href(pedida - 1)} className="underline">Anterior</Link> : null}
            <span className="text-muted-foreground tabular-nums">{`Página ${pedida} de ${totalPaginas}`}</span>
            {pedida < totalPaginas ? <Link href={href(pedida + 1)} className="underline">Siguiente</Link> : null}
          </nav>
        ) : null}
      </Seccion>
    </div>
  );
}
