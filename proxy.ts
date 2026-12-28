import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { NOMBRE_COOKIE_SESION } from "./lib/nombre-cookie";
import { cspCopiloto } from "./lib/csp-copiloto";

/**
 * Comodidad de navegación, **no** autorización.
 *
 * Lo único que hace es mandar a `/entrar` a quien entra a una pantalla de la
 * consola sin cookie de sesión, para que no vea una pantalla romperse. La
 * autorización de verdad la hace la API en cada request: sin un JWT válido de
 * una persona con `es_operador`, `/operador/*` responde 404 a todo. Si este
 * archivo desapareciera, nadie vería un dato que no le corresponde — sólo
 * vería errores más feos.
 *
 * Tampoco juzga si el token sirve: mira si la cookie está, nada más. Quien
 * decide de verdad es `leerSesion()` (`lib/sesion.ts`), que corre en el
 * render y sí mira el `exp`. Esa división es a propósito: el proxy corre
 * antes de resolver la ruta, en un runtime distinto, y no debe compartir
 * módulos con el código de render (ver las limitaciones de Proxy en los docs
 * de Next). De `lib/sesion.ts` no se puede importar nada por eso mismo —
 * arrastraría `next/headers` —, así que el nombre de la cookie vive en
 * `lib/nombre-cookie.ts`, que no importa nada y lo pueden compartir los tres.
 */

export function proxy(request: NextRequest) {
  // `/copiloto` (iframe de Chatwoot) no exige sesión —su plan B es el popup— pero SÍ lleva el `frame-ancestors` calculado ahora, con el
  // `CHATWOOT_ORIGEN` del proceso en marcha (no el del build).
  const { pathname } = request.nextUrl;
  if (pathname === "/copiloto" || pathname.startsWith("/copiloto/")) {
    const respuesta = NextResponse.next();
    respuesta.headers.set("Content-Security-Policy", cspCopiloto());
    return respuesta;
  }
  if (request.cookies.get(NOMBRE_COOKIE_SESION)?.value) {
    return NextResponse.next();
  }
  // Los pedidos de la pantalla de la bandeja contestan 401: una redirección a `/entrar` es un 200 con HTML, y la conexión de
  // eventos la tomaría como «conectado».
  if (pathname.startsWith("/bandeja/api/")) {
    return new NextResponse(null, { status: 401, headers: { "Cache-Control": "no-store" } });
  }

  // Sin `?volver=`: reconstruir el destino después de entrar significa
  // redirigir a una URL que vino del request, y eso es un redirect abierto
  // esperando a que alguien se olvide de validarlo. Después de entrar se va a
  // `/hoy`, que es donde la persona quería estar nueve de cada diez veces.
  return NextResponse.redirect(new URL("/entrar", request.url));
}

/**
 * El nombre del export es `config`, no `proxyConfig`.
 *
 * Verificado contra esta versión de Next (16.4.6), no asumido: el build lee
 * el matcher con `extractExportedConstValue(ast, 'config')`
 * (`node_modules/next/dist/build/analysis/get-page-static-info.js`), y el
 * string `proxyConfig` no aparece en ningún lado de `next/dist`. Un export
 * llamado `proxyConfig` se ignoraría **en silencio** y el proxy quedaría sin
 * matcher, o sea corriendo en TODOS los requests: `/entrar` incluido (bucle
 * de redirecciones) y `_next/static` incluido (la consola sin CSS ni JS).
 *
 * El matcher nombra cada sección y sus subrutas. `/` no está: la Task 3 la
 * convierte en una redirección que decide por su cuenta, y `/entrar` tampoco,
 * porque es el destino.
 */
export const config = {
  matcher: [
    "/copiloto",
    "/copiloto/:path*",
    "/hoy",
    "/hoy/:path*",
    "/empresas",
    "/empresas/:path*",
    "/canales",
    "/canales/:path*",
    "/consumo",
    "/consumo/:path*",
    "/operadores",
    "/operadores/:path*",
    "/otra-empresa",
    "/otra-empresa/:path*",
    "/cuenta",
    "/cuenta/:path*",
    "/mi-empresa",
    "/mi-empresa/:path*",
    "/bandeja",
    "/bandeja/:path*",
    "/equipo",
    "/equipo/:path*",
    "/llaves",
    "/llaves/:path*",
    "/hosts",
    "/hosts/:path*",
    "/webhooks",
    "/webhooks/:path*",
    "/borrados",
    "/borrados/:path*",
    "/bot",
    "/bot/:path*",
    "/seguimientos",
    "/seguimientos/:path*",
    "/ruteo",
    "/ruteo/:path*",
    "/ajustes-bandeja",
    "/ajustes-bandeja/:path*",
    "/costos",
    "/costos/:path*",
    "/costos-empresas",
    "/costos-empresas/:path*",
    "/integracion-crm",
    "/integracion-crm/:path*",
    "/entregas",
    "/entregas/:path*",
    "/limite",
    "/limite/:path*",
  ],
};
