import type { ConfigListado } from "@/lib/listado";

/** Personas de una empresa (spec consola-operable): filtros `rol` y `bloqueada`; orden `email|alta|rol`. */
export const CONFIG_PERSONAS: ConfigListado = {
  ordenes: ["email", "alta", "rol"],
  ordenDefecto: { orden: "email", dir: "asc" },
  filtros: { rol: ["ADMIN", "AGENTE"], bloqueada: ["true", "false"] },
};
