import { leerConsulta as leer, type ConfigListado, type Consulta } from "@/lib/listado";

export const RUTA_VISTAS = "/ajustes-bandeja/vistas";
export const CONFIG_VISTAS: ConfigListado = { ordenes: ["nombre"], ordenDefecto: { orden: "nombre", dir: "asc" } };
export const leerConsultaVistas = (params: Record<string, string | string[] | undefined>): Consulta => leer(params, CONFIG_VISTAS);
