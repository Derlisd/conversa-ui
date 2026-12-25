import { connection } from "next/server";
import { PageHeader } from "@/components/ui";
import { exigirAdmin, leerBandeja } from "@/lib/bandeja/ajustes";
import type { Equipo, Vista } from "@/lib/bandeja/tipos";
import { leerPagina } from "../consulta";
import { PantallaDeLaPersona } from "../../pantalla-de-la-persona";
import { CONFIG_VISTAS, RUTA_VISTAS, leerConsultaVistas } from "./consulta";
import { TablaVistas } from "./tabla";

export const metadata = { title: "Vistas de la empresa — Novasis Conecta" };

export default async function Vistas({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  await exigirAdmin();
  const consulta = leerConsultaVistas(await searchParams);
  const [lectura, equipos] = await Promise.all([leerPagina<Vista>("vistas/empresa", RUTA_VISTAS, consulta, CONFIG_VISTAS), leerBandeja<Equipo[]>("equipos")]);
  return (
    <>
      <PageHeader eyebrow="Ajustes de la bandeja" titulo="Vistas" descripcion="Filtros guardados que aparecen en la bandeja de todo tu equipo." />
      <PantallaDeLaPersona>
        <TablaVistas lectura={lectura} consulta={consulta} equipos={equipos} />
      </PantallaDeLaPersona>
    </>
  );
}
