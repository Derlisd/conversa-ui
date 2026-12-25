import { redirect } from "next/navigation";
import { leerBandeja } from "@/lib/bandeja/ajustes";
import { consultaParaApi, hrefDeListado, totalDePaginas, type ConfigListado, type Consulta, type Pagina } from "@/lib/listado";

/** Una página de un catálogo, leída en el servidor. Pedir más allá de la última lleva a la última. */
export async function leerPagina<T>(recurso: string, ruta: string, consulta: Consulta, config: ConfigListado): Promise<Pagina<T>> {
  const lectura = await leerBandeja<Pagina<T>>(`${recurso}?${consultaParaApi(consulta)}`);
  const ultima = totalDePaginas(lectura.total, consulta.tamanio);
  if (consulta.pagina > ultima) redirect(hrefDeListado(ruta, consulta, { pagina: ultima }, config));
  return lectura;
}
