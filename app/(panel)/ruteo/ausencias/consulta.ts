import { leerConsulta as leer, type ConfigListado, type Consulta } from "@/lib/listado";

export const RUTA_AUSENCIAS = "/ruteo/ausencias";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** Filtros: vigentes (sí/no), la persona y el rango de días. Lo inválido se descarta antes de llegar a la API. */
export const CONFIG_AUSENCIAS: ConfigListado = {
  ordenes: ["desde", "hasta"],
  ordenDefecto: { orden: "desde", dir: "desc" },
  filtros: { vigentes: ["true", "false"] },
  filtrosLibres: { usuario_id: UUID, desde: FECHA, hasta: FECHA },
};
export const leerConsultaAusencias = (params: Record<string, string | string[] | undefined>): Consulta => leer(params, CONFIG_AUSENCIAS);

/** La query de la API: los días del filtro cubren el día entero en Paraguay (UTC-3). */
export function consultaAusenciasParaApi(base: URLSearchParams, consulta: Consulta): URLSearchParams {
  const p = new URLSearchParams(base);
  if (consulta.filtros.desde) p.set("desde", new Date(`${consulta.filtros.desde}T00:00:00-03:00`).toISOString());
  if (consulta.filtros.hasta) p.set("hasta", new Date(`${consulta.filtros.hasta}T23:59:59-03:00`).toISOString());
  return p;
}
