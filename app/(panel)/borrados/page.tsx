import { redirect } from "next/navigation";
import { connection } from "next/server";
import { PageHeader } from "@/components/ui";
import { CONFIG_BORRADOS } from "@/lib/borrado";
import { leerPedidos } from "@/lib/borrado-servidor";
import { hrefDeListado, leerConsulta } from "@/lib/listado";
import { PantallaDeLaPersona } from "../pantalla-de-la-persona";
import { TablaBorrados } from "./tabla";

export const metadata = { title: "Pedidos de borrado — Novasis Conecta" };

/** Quién pidió que se borren sus datos, y en qué quedó cada pedido. Búsqueda, filtros, orden y página viven en la URL y los resuelve la API. */
export default async function Borrados({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const consulta = leerConsulta(await searchParams, CONFIG_BORRADOS);
  const lista = await leerPedidos(consulta);
  const ultima = Math.max(1, Math.ceil(lista.total / consulta.tamanio));
  if (lista.total > 0 && consulta.pagina > ultima) redirect(hrefDeListado("/borrados", consulta, { pagina: ultima }, CONFIG_BORRADOS));
  return (
    <PantallaDeLaPersona>
      <div className="flex flex-col gap-6">
        <PageHeader
          eyebrow="Privacidad"
          titulo="Pedidos de borrado"
          descripcion="Las personas que pidieron que se borren sus datos, y los borrados que hizo tu empresa. Revisá los que esperan tu decisión."
        />
        <TablaBorrados filas={lista.items} total={lista.total} consulta={consulta} />
      </div>
    </PantallaDeLaPersona>
  );
}
