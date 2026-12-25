import { leerConsulta as leer, type ConfigListado, type Consulta } from "@/lib/listado";

export const RUTA_RESULTADOS = "/ajustes-bandeja/resultados";
export const CONFIG_RESULTADOS: ConfigListado = { ordenes: ["orden", "nombre"], ordenDefecto: { orden: "orden", dir: "asc" }, filtros: { activos: ["true", "false"] } };
export const leerConsultaResultados = (params: Record<string, string | string[] | undefined>): Consulta => leer(params, CONFIG_RESULTADOS);
