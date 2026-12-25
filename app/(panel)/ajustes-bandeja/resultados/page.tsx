import { connection } from "next/server";
import { PageHeader } from "@/components/ui";
import { exigirAdmin } from "@/lib/bandeja/ajustes";
import type { ResultadoCierre } from "@/lib/bandeja/tipos";
import { leerPagina } from "../consulta";
import { PantallaDeLaPersona } from "../../pantalla-de-la-persona";
import { CONFIG_RESULTADOS, RUTA_RESULTADOS, leerConsultaResultados } from "./consulta";
import { TablaResultados } from "./tabla";

export const metadata = { title: "Resultados de cierre — Novasis Conecta" };

export default async function Resultados({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  await exigirAdmin();
  const consulta = leerConsultaResultados(await searchParams);
  const lectura = await leerPagina<ResultadoCierre>("resultados", RUTA_RESULTADOS, consulta, CONFIG_RESULTADOS);
  return (
    <>
      <PageHeader eyebrow="Ajustes de la bandeja" titulo="Resultados de cierre" descripcion="Cómo puede terminar una conversación." />
      <PantallaDeLaPersona>
        <TablaResultados lectura={lectura} consulta={consulta} />
      </PantallaDeLaPersona>
    </>
  );
}
