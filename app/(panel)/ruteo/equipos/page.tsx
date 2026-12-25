import { redirect } from "next/navigation";
import { connection } from "next/server";
import { PageHeader } from "@/components/ui";
import { consultaParaApi, hrefDeListado, totalDePaginas } from "@/lib/listado";
import { leerPersonasParaSelector, leerRuteo } from "@/lib/ruteo";
import type { Equipo, Pagina } from "@/lib/ruteo-tipos";
import { PantallaDeLaPersona } from "../../pantalla-de-la-persona";
import { CONFIG_EQUIPOS, RUTA_EQUIPOS, leerConsultaEquipos } from "./consulta";
import { TablaEquipos } from "./tabla";

export const metadata = { title: "Equipos de atención — Novasis Conecta" };

/** Los equipos por área (ventas, cobranzas, soporte…) a donde van las conversaciones sin dueño. Sólo ADMIN. */
export default async function Equipos({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const consulta = leerConsultaEquipos(await searchParams);
  const lectura = await leerRuteo<Pagina<Equipo>>(`equipos?${consultaParaApi(consulta)}`, { soloAdmin: true });
  const ultima = totalDePaginas(lectura.total, consulta.tamanio);
  if (consulta.pagina > ultima) redirect(hrefDeListado(RUTA_EQUIPOS, consulta, { pagina: ultima }, CONFIG_EQUIPOS));
  const { items: personas, total: totalPersonas } = await leerPersonasParaSelector();
  return (
    <PantallaDeLaPersona>
      <PageHeader eyebrow="Atención" titulo="Equipos" descripcion="Cada equipo es un área con sus personas. El bot deriva al equipo que corresponde y Chatwoot lo reparte entre sus miembros." />
      <TablaEquipos lectura={lectura} consulta={consulta} personas={personas} totalPersonas={totalPersonas} />
    </PantallaDeLaPersona>
  );
}
