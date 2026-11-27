import { NextResponse } from "next/server";
import { apiFetch } from "@/lib/api";
import { guardarSesion } from "@/lib/sesion";

/**
 * Arnés de `e2e/sesion.spec.ts`. **No es una pantalla ni una API de la
 * consola.**
 *
 * ## Por qué existe
 *
 * La tesis de la Task 2 es que el token no es alcanzable desde el JavaScript
 * del navegador, y eso sólo se prueba contra un navegador de verdad, con una
 * cookie escrita por `guardarSesion` después de un login real. La pantalla
 * que va a hacer ese login (`/entrar`) la trae la Task 3. Sin este arnés, el
 * e2e tendría que escribir la cookie con `context.addCookies`, y entonces
 * `lib/sesion.ts` no estaría en el camino: sacarle `httpOnly` no pondría el
 * test en rojo y el test no probaría nada.
 *
 * ## Por qué no es una puerta
 *
 * - No acepta credenciales: el email y la contraseña salen del entorno del
 *   servidor (`E2E_OPERADOR_EMAIL`, `E2E_OPERADOR_PASSWORD`). No hay forma de
 *   usarlo para entrar como otra persona.
 * - No acepta un token: hace el login de dos pasos él mismo. No hay forma de
 *   fijarle una sesión desde afuera.
 * - Sin esas dos variables, o con `NODE_ENV=production`, responde **404** —
 *   misma doctrina que el guard de operador de la API: lo que no corresponde
 *   ver, no existe. Un despliegue real no las define y la ruta no está.
 * - No devuelve cuerpo: 204. El token no aparece en la respuesta.
 *
 * ## Qué hacer con esto en la Task 3
 *
 * Cuando exista `/entrar`, este archivo se puede borrar y `e2e/sesion.spec.ts`
 * repuntar al login de verdad. Lo que **no** se puede perder en esa mudanza es
 * la afirmación de que `document.cookie` no ve la cookie: es el único test del
 * proyecto que prueba D-C.
 */

/** Las dos empresas del paso 2 vienen de `POST /auth/login`. Sólo se usa `tenant_id`. */
type RespuestaLogin = { token_seleccion: string; empresas: { tenant_id: string }[] };

function credenciales(): { email: string; password: string } | null {
  const email = process.env.E2E_OPERADOR_EMAIL;
  const password = process.env.E2E_OPERADOR_PASSWORD;
  if (process.env.NODE_ENV === "production" || !email || !password) return null;
  return { email, password };
}

/** Dice si el arnés está armado, sin decir con qué. El e2e lo usa para explicar un rojo. */
export async function GET() {
  return new NextResponse(null, { status: credenciales() ? 204 : 404 });
}

export async function POST() {
  const creds = credenciales();
  if (!creds) return new NextResponse(null, { status: 404 });

  // Paso 1: credenciales -> token de selección (vive 5 minutos) + empresas.
  const paso1 = await apiFetch<RespuestaLogin>("/auth/login", {
    method: "POST",
    sinCredencial: true,
    body: JSON.stringify(creds),
  });

  const empresa = paso1.empresas[0];
  if (!empresa) {
    // Sin el email, que es un dato de la persona: el operador del seed siempre
    // es ADMIN de la empresa `operador`, así que esto significa seed a medias.
    return NextResponse.json({ error: "el operador de prueba no tiene ninguna empresa" }, { status: 409 });
  }

  // Paso 2: el token de selección va en el header, no en la cookie -> por eso
  // `sinCredencial`, con el `Authorization` puesto a mano. Es el mismo camino
  // que va a usar la Server Action de la Task 3.
  const paso2 = await apiFetch<{ access_token: string }>("/auth/empresa", {
    method: "POST",
    sinCredencial: true,
    headers: { Authorization: `Bearer ${paso1.token_seleccion}` },
    body: JSON.stringify({ tenant_id: empresa.tenant_id }),
  });

  await guardarSesion(paso2.access_token);

  // 204: ni el token ni nada derivado de él vuelve en el cuerpo.
  return new NextResponse(null, { status: 204 });
}
