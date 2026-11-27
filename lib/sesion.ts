import { cookies } from "next/headers";

/**
 * La sesión del operador: una cookie `httpOnly` y nada más.
 *
 * ## Por qué una cookie y no `localStorage`
 *
 * El JWT del operador es la credencial de mayor alcance del sistema: con ella
 * se ven y se administran TODAS las empresas. Si el token es alcanzable desde
 * el JavaScript del navegador, un XSS en cualquier pantalla de la consola se
 * lleva esa sesión entera. Por eso la decisión D-C: el token vive en una
 * cookie `httpOnly` que el navegador manda sola y que `document.cookie` no
 * puede leer, y el único código que la ve es el servidor de Next
 * (`lib/api.ts`). El navegador nunca habla con la API.
 *
 * ## Cuidado al usar `Sesion`
 *
 * `Sesion.token` es el JWT en claro. **Nunca** pasar un `Sesion` completo
 * como prop a un Client Component, ni devolverlo desde una Server Action, ni
 * ponerlo en una URL o en un `<input hidden>`: todo eso se serializa y viaja
 * al navegador, que es justo lo que esta cookie existe para evitar. Para la
 * pantalla alcanzan `email`, `usuarioId` y `tenantId`.
 *
 * ## Qué NO hace este archivo
 *
 * No verifica la firma del token (ver `decodificarPayload`). Verificar exige
 * el `JWT_SECRET`, y ese secreto vive en la API y en ningún otro lado.
 */
export type Sesion = {
  token: string;
  usuarioId: string;
  email: string;
  tenantId: string;
  expiraEn: Date;
};

/**
 * Nombre de la cookie. `proxy.ts` repite este valor en vez de importarlo:
 * importar desde acá arrastraría `next/headers` al bundle del proxy, que
 * corre antes de que exista un request de render y no lo admite.
 */
export const NOMBRE_COOKIE_SESION = process.env.SESION_COOKIE_NOMBRE ?? "conversa_sesion";

/** El payload que emite `POST /auth/empresa` (`AuthService.elegirEmpresa`), de lo que nos sirve. */
type PayloadSesion = {
  sub: string;
  email: string;
  tenant_id: string;
  exp: number;
};

/**
 * Decodifica el payload del JWT **sin verificar la firma**, a propósito.
 *
 * Verificar acá exigiría tener `JWT_SECRET` en la consola, y la decisión D-C
 * es precisamente que el secreto de firma no salga de la API. **La API
 * verifica** en cada request (`JwtStrategy`); si el token está falsificado,
 * responde 404 a todo. Lo único que la consola decide con esto es si vale la
 * pena mandar el request y a quién mostrarle en el riel — ninguna
 * autorización depende de esta función.
 *
 * Devuelve `null` ante cualquier cosa que no tenga la forma esperada: un
 * valor que no es un JWT, base64 inválido, JSON inválido, o un payload sin
 * los campos que necesitamos.
 */
function decodificarPayload(token: string): PayloadSesion | null {
  const partes = token.split(".");
  if (partes.length !== 3) return null;

  let crudo: unknown;
  try {
    crudo = JSON.parse(Buffer.from(partes[1], "base64url").toString("utf8"));
  } catch {
    return null;
  }

  if (typeof crudo !== "object" || crudo === null) return null;
  const payload = crudo as Record<string, unknown>;
  if (
    typeof payload.sub !== "string" ||
    typeof payload.email !== "string" ||
    typeof payload.tenant_id !== "string" ||
    typeof payload.exp !== "number"
  ) {
    return null;
  }

  return {
    sub: payload.sub,
    email: payload.email,
    tenant_id: payload.tenant_id,
    exp: payload.exp,
  };
}

/**
 * Guarda el `access_token` de `POST /auth/empresa` en la cookie de sesión.
 *
 * Sólo se puede llamar desde una Server Action o un Route Handler: durante el
 * render de un Server Component, Next no deja escribir cookies.
 *
 * `maxAge` sale del `exp` del token para que el navegador tire la cookie
 * cuando el token muera. Sin eso quedaría una cookie viva con un token
 * muerto adentro, y como un token vencido da **404 en todo** en la consola
 * (el guard de operador finge ruta inexistente), la persona vería "no hay
 * ninguna empresa" en vez de la pantalla de entrar.
 */
export async function guardarSesion(token: string): Promise<void> {
  const payload = decodificarPayload(token);
  if (!payload) {
    // Sin el `exp` no hay `maxAge`, y sin `maxAge` la cookie sobreviviría al
    // token. Mejor fallar fuerte acá que guardar una sesión que no se puede
    // caducar. El mensaje no incluye el token.
    throw new Error("El token de sesión no tiene la forma de un JWT con exp: no se guarda.");
  }

  const segundosDeVida = payload.exp - Math.floor(Date.now() / 1000);
  if (segundosDeVida <= 0) {
    throw new Error("El token de sesión ya está vencido: no se guarda.");
  }

  const store = await cookies();
  store.set({
    name: NOMBRE_COOKIE_SESION,
    value: token,
    // Las cuatro, juntas, son la sesión: `httpOnly` la saca del alcance de
    // `document.cookie` (y por lo tanto de un XSS), `sameSite: 'lax'` la deja
    // fuera de los requests cross-site que no son navegación, `secure` la
    // limita a contexto seguro (localhost cuenta como seguro en todos los
    // navegadores) y `path: '/'` la hace válida para toda la consola.
    httpOnly: true,
    sameSite: "lax",
    secure: true,
    path: "/",
    maxAge: segundosDeVida,
  });
}

/**
 * Borra la cookie de sesión. Es todo lo que "salir" significa: el JWT no
 * tiene revocación del lado de la API (§9.10), así que el token sigue siendo
 * válido hasta su `exp` — lo que se termina acá es el acceso desde este
 * navegador. Igual que `guardarSesion`, sólo desde una Server Action o un
 * Route Handler.
 */
export async function borrarSesion(): Promise<void> {
  const store = await cookies();
  store.delete(NOMBRE_COOKIE_SESION);
}

/**
 * La sesión según la cookie, o `null` si no hay ninguna utilizable.
 *
 * **R8: la sesión se juzga por la cookie, nunca por el status de la
 * respuesta.** En la consola de operador, un token vencido o inválido
 * devuelve 404 en TODO, indistinguible de "no existe", porque el guard finge
 * ruta inexistente a propósito. Si una pantalla deduce el estado de la sesión
 * del status, le muestra "no hay ninguna empresa" a alguien que en realidad
 * tiene que volver a entrar. Entonces: primero `leerSesion()`, y si es
 * `null`, a `/entrar`.
 *
 * **Ventana conocida (R8):** un token revocado pero no vencido no existe como
 * concepto — la API no tiene revocación —, pero un token cuyo usuario perdió
 * `es_operador` (o cuya empresa se suspendió) sigue teniendo `exp` vivo. Para
 * esta función la sesión es válida, y la consola va a mostrar pantallas
 * vacías hasta que el token venza. Queda documentado, no resuelto:
 * resolverlo necesita revocación, que no existe.
 *
 * Se puede llamar durante el render (sólo lee).
 */
export async function leerSesion(): Promise<Sesion | null> {
  const store = await cookies();
  const token = store.get(NOMBRE_COOKIE_SESION)?.value;
  if (!token) return null;

  const payload = decodificarPayload(token);
  if (!payload) return null;

  const expiraEn = new Date(payload.exp * 1000);
  if (expiraEn.getTime() <= Date.now()) return null;

  return {
    token,
    usuarioId: payload.sub,
    email: payload.email,
    tenantId: payload.tenant_id,
    expiraEn,
  };
}
