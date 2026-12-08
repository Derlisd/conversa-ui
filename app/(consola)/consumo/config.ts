import type { ConfigListado } from "@/lib/listado";

/** `GET /operador/consumo` (spec consola-operable): filtro `nivel`, orden `nombre|enviados_mes|porcentaje_techo`. */
export const NIVELES = ["sin_techo", "bajo", "cerca", "pasado"] as const;
export const ETIQUETA_NIVEL: Record<(typeof NIVELES)[number], string> = {
  sin_techo: "Sin techo",
  bajo: "Menos del 80 %",
  cerca: "Del 80 al 99 %",
  pasado: "100 % o más",
};

export const CONFIG_CONSUMO: ConfigListado = {
  ordenes: ["nombre", "enviados_mes", "porcentaje_techo"],
  ordenDefecto: { orden: "nombre", dir: "asc" },
  filtros: { nivel: NIVELES },
};
