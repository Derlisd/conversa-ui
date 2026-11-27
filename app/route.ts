import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { leerSesion } from "@/lib/sesion";

/**
 * `/` no muestra nada: decide a dónde ir. Con sesión, a `/hoy`; sin ella, a
 * `/entrar`. Se juzga por la cookie (R8), nunca por una llamada a la API.
 *
 * Es un Route Handler y no una página a propósito: con `cacheComponents`, una
 * página que lee la cookie tiene que ir dentro de un `Suspense`, y entonces el
 * `redirect()` ocurre con la respuesta ya empezada — Next lo degrada a un
 * `<meta http-equiv="refresh" content="1;…">`: un 200 y un segundo de espera.
 * Acá es un 307 de verdad.
 *
 * (Las afirmaciones de tokens que vivían en la página de andamiaje de esta
 * ruta se mudaron a `/entrar`: ver e2e/andamiaje.spec.ts.)
 */
export async function GET(request: NextRequest) {
  const destino = (await leerSesion()) ? "/hoy" : "/entrar";
  return NextResponse.redirect(new URL(destino, request.url));
}
