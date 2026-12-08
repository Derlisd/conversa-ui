import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { PageHeader } from "@/components/ui";
import { consultaParaApi, hrefDeListado, leerConsulta, totalDePaginas } from "@/lib/listado";
import { leerRuteo } from "@/lib/ruteo";
import type { Metricas, Transicion } from "@/lib/ruteo-tipos";
import { MetricasDeTransicion } from "./metricas";
import { TarjetaTransicion } from "./tarjeta";

export const metadata = { title: "Transición — Novasis Conecta" };
const RUTA = "/ruteo/transicion";

/**
 * El pasaje desde los números viejos: una tarjeta por vendedor con su código, enlace, QR y respuesta automática (el AGENTE ve sólo la suya),
 * y las métricas. La lista es paginada en el servidor, con búsqueda por vendedor.
 */
export default async function PaginaTransicion({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const consulta = leerConsulta(await searchParams, { tamanioDefecto: 20 });
  const [lectura, metricas] = await Promise.all([leerRuteo<Transicion>(`transicion?${consultaParaApi(consulta)}`), leerRuteo<Metricas>("transicion/metricas")]);
  const cartera = new Map((metricas.cartera ?? []).map((c) => [c.vinculoId, c]));
  const paginas = totalDePaginas(lectura.total, consulta.tamanio);
  if (consulta.pagina > paginas) redirect(hrefDeListado(RUTA, consulta, { pagina: paginas }));
  return (
    <>
      <PageHeader
        eyebrow="Atención"
        titulo="Transición desde los números viejos"
        descripcion="Cada vendedor pasa a sus clientes al número central con un enlace, un QR y una respuesta automática en su número de siempre."
      />
      <form action={RUTA} method="get" className="flex flex-wrap items-end gap-2" role="search">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-ink">Buscar vendedor</span>
          <input name="q" defaultValue={consulta.q} placeholder="Nombre del vendedor" className="h-10 w-64 rounded-lg border border-line bg-surface px-3 text-sm" />
        </label>
        <button type="submit" className="h-10 rounded-lg border border-line px-3 text-sm font-medium">Buscar</button>
        {consulta.q ? <Link href={RUTA} className="pb-2 text-sm text-primary underline-offset-4 hover:underline">Limpiar la búsqueda</Link> : null}
      </form>
      {lectura.items.length === 0 ? (
        <p className="rounded-xl border border-line px-4 py-6 text-sm text-muted-foreground">
          {consulta.q ? "Ningún vendedor coincide con la búsqueda." : "Todavía no hay vendedores vinculados. Vinculá a cada vendedor con su persona en «Vendedores» y la tarjeta aparece acá."}
        </p>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {lectura.items.map((t) => {
            const c = cartera.get(t.vinculoId);
            return <TarjetaTransicion key={t.vinculoId} tarjeta={t} migrado={c ? { porcentaje: c.porcentaje, migrados: c.migrados, total: c.clientes_con_telefono } : undefined} />;
          })}
        </div>
      )}
      {paginas > 1 ? (
        <nav aria-label="Páginas" className="flex items-center gap-3 text-sm">
          {consulta.pagina > 1 ? <Link href={hrefDeListado(RUTA, consulta, { pagina: consulta.pagina - 1 })} className="underline">Anterior</Link> : null}
          <span className="text-muted-foreground tabular-nums">{`Página ${consulta.pagina} de ${paginas}`}</span>
          {consulta.pagina < paginas ? <Link href={hrefDeListado(RUTA, consulta, { pagina: consulta.pagina + 1 })} className="underline">Siguiente</Link> : null}
        </nav>
      ) : null}
      <MetricasDeTransicion metricas={metricas} />
    </>
  );
}
