import { redirect } from "next/navigation";
import { connection } from "next/server";
import { PageHeader } from "@/components/ui";
import { leerConsultaCostos, mesActual, urlDeCostos } from "@/lib/costos";
import { leerAvisosCostos, leerClaveIa, leerConversacionesCostos, leerResumenCostos, leerTopesCostos } from "@/lib/costos-servidor";
import { PantallaDeLaPersona } from "../pantalla-de-la-persona";
import { AvisosDeGasto } from "./avisos";
import { ClaveIa } from "./clave-ia";
import { Resumen, SelectorDeMes, esVacio } from "./resumen";
import { TablaConversaciones } from "./tabla-conversaciones";
import { Topes } from "./topes";

export const metadata = { title: "Costos — Novasis Conecta" };

/**
 * Los costos de MI empresa: cuánto usó del plan, a quién le debe, en qué se gastó y qué topes puso. Solo el rol ADMIN: la API
 * responde 403 al agente y las lecturas lo llevan a `/sin-acceso`. Mes, búsqueda, filtro, orden y página vienen de la URL y se
 * resuelven en la API. Nunca se muestra lo que le cuesta a Novasis atender a la empresa: la API no lo da.
 */
export default async function Costos({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const actual = mesActual();
  const consulta = leerConsultaCostos(await searchParams, actual);
  const enCurso = consulta.mes === actual;
  const [resumen, conversaciones, topes, clave, avisos] = await Promise.all([
    leerResumenCostos(consulta.mes),
    leerConversacionesCostos(consulta),
    leerTopesCostos(),
    leerClaveIa(),
    enCurso ? leerAvisosCostos() : Promise.resolve([]),
  ]);
  // Una página que ya no existe (otra búsqueda, una URL vieja): se va a la última, no se pinta una tabla vacía.
  const ultima = Math.max(1, Math.ceil(conversaciones.total / consulta.tamanio));
  if (consulta.pagina > ultima) redirect(urlDeCostos({ ...consulta, pagina: ultima }, actual));
  const vacio = esVacio(resumen, conversaciones.total > 0 || consulta.q !== "" || consulta.habilidad !== "");
  return (
    <PantallaDeLaPersona>
      <div className="flex flex-col gap-6">
        <PageHeader
          eyebrow="Configuración"
          titulo="Costos"
          descripcion="Cuántas respuestas usaste de tu plan, qué debés a cada proveedor y en qué conversaciones se gastó."
          acciones={<SelectorDeMes mes={consulta.mes} actual={actual} />}
        />
        <AvisosDeGasto avisos={avisos} />
        <Resumen r={resumen} vacio={vacio} />
        {!vacio ? <TablaConversaciones filas={conversaciones.items} total={conversaciones.total} consulta={consulta} mesActual={actual} /> : null}
        <Topes topes={topes} conClavePropia={clave !== null} />
        {clave ? <ClaveIa estado={clave} /> : null}
      </div>
    </PantallaDeLaPersona>
  );
}
