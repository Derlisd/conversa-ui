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

/**
 * Qué hace el techo mensual de mensajes. Lo que dicen estos textos es lo que pasa de verdad: el tope SÍ frena al bot (deja de responder
 * solo) y NO frena a las personas de la empresa ni a los envíos por API. Antes decían que no cortaba nada, y eso ya no es cierto.
 */
export const NOTA_TECHO =
  "El techo se guarda, se muestra y frena al bot: cuando una empresa lo alcanza, el bot deja de responder solo. No frena a las personas que escriben desde el panel ni los envíos por API.";
export const AYUDA_TECHO = "Vacío o 0 es sin techo. Al alcanzarlo, el bot deja de responder; las personas y los envíos por API siguen.";
