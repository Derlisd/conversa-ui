/**
 * El nombre de la cookie de sesión, en un solo lugar.
 *
 * Vive en su propio módulo, **sin un solo import**, porque sus tres
 * consumidores corren en tres mundos distintos: `lib/sesion.ts` (render y
 * Server Actions, `server-only`), `proxy.ts` (antes de resolver la ruta, en
 * otro runtime, donde `next/headers` no existe) y `e2e/sesion.spec.ts` (el
 * proceso de Playwright, que no es Next). Antes el literal estaba copiado en
 * los tres: la razón era no arrastrar `next/headers` al bundle del proxy, y
 * esa razón no aplica a un archivo que no importa nada.
 *
 * Importa que sea uno y no tres porque la deriva entre las copias era
 * **invisible**: con `SESION_COOKIE_NOMBRE` definida —y el `.env.example` del
 * repo la define, descomentada— las tres copias leen la misma variable y
 * ningún test nota que los defaults ya no coinciden. El único test que lo
 * atrapaba dependía de que la variable NO estuviera puesta. Con un solo módulo
 * el problema deja de existir en vez de quedar vigilado.
 */
export const NOMBRE_COOKIE_SESION = process.env.SESION_COOKIE_NOMBRE ?? "conversa_sesion";
