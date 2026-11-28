"use server";

import { redirect } from "next/navigation";
import { borrarSesion } from "@/lib/sesion";

/**
 * Salir: borra la cookie de sesión y manda a `/entrar`. Es lo único que "salir" puede significar acá: el JWT no
 * tiene revocación del lado de la API, así que el token sigue valiendo hasta su `exp`, pero deja de existir en
 * este navegador (ver `borrarSesion`). No depende de que haya sesión viva: salir de una sesión que ya no está es un no-op.
 */
export async function salir(): Promise<void> {
  await borrarSesion();
  redirect("/entrar");
}
