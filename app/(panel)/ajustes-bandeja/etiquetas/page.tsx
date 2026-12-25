import { connection } from "next/server";
import { PageHeader } from "@/components/ui";
import { exigirAdmin } from "@/lib/bandeja/ajustes";
import type { Etiqueta } from "@/lib/bandeja/tipos";
import { leerPagina } from "../consulta";
import { PantallaDeLaPersona } from "../../pantalla-de-la-persona";
import { CONFIG_ETIQUETAS, RUTA_ETIQUETAS, leerConsultaEtiquetas } from "./consulta";
import { TablaEtiquetas } from "./tabla";

export const metadata = { title: "Etiquetas de la bandeja — Novasis Conecta" };

export default async function Etiquetas({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  await exigirAdmin();
  const consulta = leerConsultaEtiquetas(await searchParams);
  const lectura = await leerPagina<Etiqueta>("etiquetas", RUTA_ETIQUETAS, consulta, CONFIG_ETIQUETAS);
  return (
    <>
      <PageHeader eyebrow="Ajustes de la bandeja" titulo="Etiquetas" descripcion="Las etiquetas que tu equipo les puede poner a las conversaciones." />
      <PantallaDeLaPersona>
        <TablaEtiquetas lectura={lectura} consulta={consulta} />
      </PantallaDeLaPersona>
    </>
  );
}
