import "server-only";
import { revalidatePath } from "next/cache";
import { llamarBandeja } from "@/lib/bandeja/ajustes";
import { UUID, type EstadoAccion } from "@/lib/formulario";

/** El paso común de crear, editar y borrar en los catálogos: llamar a la API, releer la pantalla y decir qué pasó. */
export async function escribir(metodo: "POST" | "PATCH" | "DELETE", ruta: string, cuerpo: unknown, pantalla: string, hecho: string): Promise<EstadoAccion> {
  const r = await llamarBandeja(metodo, ruta, cuerpo, "No pudimos guardar ahora. Probá de nuevo en un momento.");
  if (!r.ok) return { error: r.error };
  revalidatePath(pantalla);
  return { hecho };
}

/** El id que manda el navegador no se arma en una URL sin mirarlo. */
export const idInvalido = (id: string): EstadoAccion | null => (UUID.test(id) ? null : { error: "Ese elemento no es válido. Recargá la página." });
