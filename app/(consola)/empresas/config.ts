import type { ConfigListado } from "@/lib/listado";

/** Lo que la API de empresas acepta (spec consola-operable): filtros `estado` y `canales`, orden `nombre|creado_en|canales`. */
export const CONFIG_EMPRESAS: ConfigListado = {
  ordenes: ["nombre", "creado_en", "canales"],
  ordenDefecto: { orden: "nombre", dir: "asc" },
  filtros: { estado: ["ACTIVO", "SUSPENDIDO"], canales: ["con", "sin"] },
};
