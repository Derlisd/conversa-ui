import { leerConsulta as leer, type ConfigListado, type Consulta } from "@/lib/listado";

export const RUTA_ETIQUETAS = "/ajustes-bandeja/etiquetas";
export const CONFIG_ETIQUETAS: ConfigListado = { ordenes: ["nombre", "usos"], ordenDefecto: { orden: "nombre", dir: "asc" } };
export const leerConsultaEtiquetas = (params: Record<string, string | string[] | undefined>): Consulta => leer(params, CONFIG_ETIQUETAS);
