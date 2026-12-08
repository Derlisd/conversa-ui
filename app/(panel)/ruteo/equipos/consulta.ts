import { leerConsulta as leer, type ConfigListado, type Consulta } from "@/lib/listado";

export const RUTA_EQUIPOS = "/ruteo/equipos";
export const CONFIG_EQUIPOS: ConfigListado = { ordenes: ["nombre", "clave"], ordenDefecto: { orden: "nombre", dir: "asc" }, filtros: { activo: ["true", "false"] } };
export const leerConsultaEquipos = (params: Record<string, string | string[] | undefined>): Consulta => leer(params, CONFIG_EQUIPOS);
