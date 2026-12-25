import { leerConsulta as leer, type ConfigListado, type Consulta } from "@/lib/listado";

export const RUTA_RESPUESTAS = "/ajustes-bandeja/respuestas";
export const CONFIG_RESPUESTAS: ConfigListado = {
  ordenes: ["atajo", "titulo"],
  ordenDefecto: { orden: "atajo", dir: "asc" },
  filtrosLibres: { equipo_id: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i },
};
export const leerConsultaRespuestas = (params: Record<string, string | string[] | undefined>): Consulta => leer(params, CONFIG_RESPUESTAS);
