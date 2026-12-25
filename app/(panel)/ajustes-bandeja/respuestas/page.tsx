import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { PageHeader } from "@/components/ui";
import { exigirAdmin, leerBandeja } from "@/lib/bandeja/ajustes";
import type { Equipo, RespuestaRapida } from "@/lib/bandeja/tipos";
import { leerMiEmpresa } from "@/lib/panel";
import { leerPagina } from "../consulta";
import { PantallaDeLaPersona } from "../../pantalla-de-la-persona";
import { CONFIG_RESPUESTAS, RUTA_RESPUESTAS, leerConsultaRespuestas } from "./consulta";
import { TablaRespuestas } from "./tabla";

export const metadata = { title: "Respuestas rápidas — Novasis Conecta" };

/** El nombre es solo para la vista previa: sin él, va uno genérico. */
async function nombreDeLaEmpresa(): Promise<string> {
  try {
    return (await leerMiEmpresa()).nombre || "tu empresa";
  } catch (error) {
    unstable_rethrow(error);
    return "tu empresa";
  }
}

export default async function Respuestas({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  await exigirAdmin();
  const consulta = leerConsultaRespuestas(await searchParams);
  const [lectura, equipos, empresa] = await Promise.all([
    leerPagina<RespuestaRapida>("respuestas", RUTA_RESPUESTAS, consulta, CONFIG_RESPUESTAS),
    leerBandeja<Equipo[]>("equipos"),
    nombreDeLaEmpresa(),
  ]);
  return (
    <>
      <PageHeader eyebrow="Ajustes de la bandeja" titulo="Respuestas rápidas" descripcion="Textos listos para responder en segundos." />
      <PantallaDeLaPersona>
        <TablaRespuestas lectura={lectura} consulta={consulta} equipos={equipos} empresa={empresa} />
      </PantallaDeLaPersona>
    </>
  );
}
