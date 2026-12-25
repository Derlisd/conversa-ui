import { redirect } from "next/navigation";
import { connection } from "next/server";
import { PageHeader } from "@/components/ui";
import { ErrorApi } from "@/lib/api";
import { consultaParaApi, hrefDeListado, totalDePaginas } from "@/lib/listado";
import { leerPersonasParaSelector, leerRuteo } from "@/lib/ruteo";
import type { Vinculos } from "@/lib/ruteo-tipos";
import { PantallaDeLaPersona } from "../../pantalla-de-la-persona";
import { CONFIG_VENDEDORES, RUTA_VENDEDORES, leerConsultaVendedores } from "./consulta";
import { TablaVendedores } from "./tabla";

export const metadata = { title: "Vendedores — Novasis Conecta" };

/** Qué persona atiende a cada vendedor de tu sistema de gestión. Búsqueda, filtro y página vienen de la URL y se leen acá. Sólo ADMIN. */
export default async function Vendedores({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const consulta = leerConsultaVendedores(await searchParams);
  const query = consultaParaApi(consulta);
  let lectura: Vinculos;
  try {
    lectura = await leerRuteo<Vinculos>(`vinculos?${query}`, { soloAdmin: true });
  } catch (error) {
    if (error instanceof ErrorApi && error.status === 503) {
      return (
        <>
          <PageHeader eyebrow="Atención" titulo="Vendedores" />
          <p role="alert" className="rounded-xl bg-warn-soft px-3 py-2.5 text-sm text-warn-ink">No pudimos consultar a tu sistema de gestión ahora. Probá de nuevo en un momento.</p>
        </>
      );
    }
    throw error;
  }
  const ultima = totalDePaginas(lectura.total, consulta.tamanio);
  if (consulta.pagina > ultima) redirect(hrefDeListado(RUTA_VENDEDORES, consulta, { pagina: ultima }, CONFIG_VENDEDORES));
  const { items: personas, total: totalPersonas } = await leerPersonasParaSelector();
  return (
    <PantallaDeLaPersona>
      <PageHeader eyebrow="Atención" titulo="Vendedores" descripcion="Quién atiende en el chat a los clientes de cada vendedor. Cada vendedor lleva un código de 4 letras para pasar a sus clientes desde su número viejo." />
      <TablaVendedores lectura={lectura} consulta={consulta} personas={personas} totalPersonas={totalPersonas} />
    </PantallaDeLaPersona>
  );
}
