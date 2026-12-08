import { redirect } from "next/navigation";
import { connection } from "next/server";
import { PageHeader } from "@/components/ui";
import { ErrorApi } from "@/lib/api";
import { consultaParaApi, hrefDeListado, totalDePaginas } from "@/lib/listado";
import { leerPersonasParaSelector, leerRuteo } from "@/lib/ruteo";
import type { Ausencia, Pagina, PersonaOpcion } from "@/lib/ruteo-tipos";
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
  // Sólo el ADMIN puede listar las personas: un 403 es la señal de que quien mira es un AGENTE.
  let personas: PersonaOpcion[] | null = null;
  try {
    personas = await leerPersonasParaSelector();
  } catch (error) {
    if (!(error instanceof ErrorApi && error.status === 403)) throw error;
  }
  return (
    <>
      <PageHeader eyebrow="Atención" titulo="Ausencias" descripcion="Vacaciones, licencias o días que alguien no atiende. Mientras tanto, sus clientes van a quien lo cubre." />
      <TablaAusencias lectura={lectura} consulta={consulta} personas={personas} />
    </>
  );
}
