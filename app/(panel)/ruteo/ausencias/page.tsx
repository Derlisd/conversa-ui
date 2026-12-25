import { redirect } from "next/navigation";
import { connection } from "next/server";
import { PageHeader } from "@/components/ui";
import { ErrorApi } from "@/lib/api";
import { consultaParaApi, hrefDeListado, totalDePaginas } from "@/lib/listado";
import { leerPersonasParaSelector, leerRol, leerRuteo } from "@/lib/ruteo";
import type { Ausencia, Pagina, PersonaOpcion } from "@/lib/ruteo-tipos";
import { PantallaDeLaPersona } from "../../pantalla-de-la-persona";
import { CONFIG_AUSENCIAS, RUTA_AUSENCIAS, consultaAusenciasParaApi, leerConsultaAusencias } from "./consulta";
import { TablaAusencias } from "./tabla";

export const metadata = { title: "Ausencias — Novasis Conecta" };

/** Quién no está y quién lo cubre. El ADMIN ve y carga las de todos; el AGENTE sólo las suyas (y no tiene el selector de otras personas). */
export default async function Ausencias({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const params = await searchParams;
  const consulta = leerConsultaAusencias(params);
  const query = consultaAusenciasParaApi(consultaParaApi(consulta), consulta);
  const lectura = await leerRuteo<Pagina<Ausencia>>(`ausencias?${query}`);
  const ultima = totalDePaginas(lectura.total, consulta.tamanio);
  if (consulta.pagina > ultima) redirect(hrefDeListado(RUTA_AUSENCIAS, consulta, { pagina: ultima }, CONFIG_AUSENCIAS));
  // Sólo el ADMIN puede listar las personas: el AGENTE (según su rol) no las pide; un 403 inesperado también lo trata como AGENTE.
  let personas: PersonaOpcion[] | null = null;
  let totalPersonas = 0;
  if ((await leerRol()) !== "AGENTE") {
    try {
      const r = await leerPersonasParaSelector();
      personas = r.items;
      totalPersonas = r.total;
    } catch (error) {
      if (!(error instanceof ErrorApi && error.status === 403)) throw error;
    }
  }
  return (
    <PantallaDeLaPersona>
      <PageHeader eyebrow="Atención" titulo="Ausencias" descripcion="Vacaciones, licencias o días que alguien no atiende. Mientras tanto, sus clientes van a quien lo cubre." />
      <TablaAusencias lectura={lectura} consulta={consulta} personas={personas} totalPersonas={totalPersonas} />
    </PantallaDeLaPersona>
  );
}
