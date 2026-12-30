import "server-only";
import { unstable_rethrow } from "next/navigation";
import type { CanalDeLaEmpresa } from "./alcance";
import { apiFetch } from "./api";

/** Un dato que solo sirve para un aviso: si la API no lo da (403, 404, caída), la pantalla va sin ese aviso. */
export async function leerSiSePuede<T>(ruta: string): Promise<T | null> {
  try {
    return await apiFetch<T>(ruta);
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
}

/** Los canales de la empresa (`GET /mi-empresa/canales`), o `null` si no se sabe. */
export async function leerCanalesSiSePuede(): Promise<CanalDeLaEmpresa[] | null> {
  const canales = await leerSiSePuede<CanalDeLaEmpresa[]>("/mi-empresa/canales");
  return Array.isArray(canales) ? canales : null;
}
