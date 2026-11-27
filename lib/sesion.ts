// Si este módulo aparece en el grafo de un Client Component, el build falla.
// Es la red de la que depende todo lo de abajo: `next/headers` ya sería un
// error en el cliente, pero esto lo convierte en un error de build con un
// mensaje que dice por qué, en vez de un fallo en runtime en una pantalla.
import "server-only";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { NOMBRE_COOKIE_SESION } from "./nombre-cookie";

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
 * puede leer, y el único código que la ve es el servidor de Next.
 * El navegador nunca habla con la API.
 *
 * ## Por qué `Sesion` no tiene el token
 *
 * Porque mientras exista una expresión cuyo valor sea el JWT, existe algo que
 * alguien puede pasar como prop a un Client Component o devolver desde una
 * Server Action — y las dos cosas lo serializan en el payload RSC y lo mandan
 * al navegador, con lo cual la cookie `httpOnly` no habría servido para nada.
 * Así que este módulo no exporta el valor: exporta el **acto** de adjuntarlo
 * (`adjuntarCredencial`). `Sesion` es lo que una pantalla necesita saber de
 * quién está mirando, y es seguro pasarla para abajo.
 *
 * `adjuntarCredencial` es lo único en todo el repo que toca el token, y
 * `lib/api.ts` es su único llamador.
 *
 * ## Qué NO hace este archivo
 *
 * No verifica la firma del token (ver `decodificarPayload`). Verificar exige
 * el `JWT_SECRET`, y ese secreto vive en la API y en ningún otro lado.
 */
export type Sesion = {
  usuarioId: string;
  email: string;
  tenantId: string;
  expiraEn: Date;
};

/** El payload que emite `POST /auth/empresa` (`AuthService.elegirEmpresa`), de lo que nos sirve. */
type PayloadSesion = {
  sub: string;
  email: string;
  tenant_id: string;
  /**
   * El `exp` ya convertido en instante, y **garantizado válido**: quien reciba
   * un `PayloadSesion` no puede toparse con un `Invalid Date`. Por eso el tipo
   * no guarda el número crudo — ver la tercera guarda de `decodificarPayload`.
   */
  expiraEn: Date;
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
 * Devuelve `null` ante cualquier cosa que no tenga la forma esperada, y las
 * dos guardas de abajo son la diferencia entre `null` y una sesión fantasma:
 *
 * - **Tres partes.** Un valor de dos partes (un JWT al que le sacaron la
 *   firma) tiene un payload perfectamente decodificable. Sin esta guarda se
 *   leería como una sesión válida, y un token sin firma no es un token.
 * - **Los cuatro claims, con su tipo.** Sin esta guarda, un payload sin `exp`
 *   produce `new Date(NaN)`, y `NaN <= Date.now()` es `false`: `leerSesion`
 *   devolvería una sesión **viva** con `expiraEn` inválido y `usuarioId`
 *   `undefined`. Esa es la trampa de R8 materializada — la consola creería
 *   que hay sesión, mandaría el request, la API responderían 404 en todo, y el
 *   operador vería "no hay ninguna empresa" en vez de volver a entrar.
 * - **El `exp` tiene que ser un instante representable.** `typeof exp ===
 *   "number"` acepta `Infinity`, y `Infinity <= Date.now()` también es
 *   `false`: la misma sesión fantasma por la puerta de al lado. Un finito
 *   enorme (`1e300`) hace lo mismo sin ser infinito, porque se sale del rango
 *   de `Date`. Así que la guarda no pregunta nada sobre el número: construye
 *   la fecha y pregunta si es válida, que es lo que de verdad se necesita, y
 *   cubre los dos casos con una sola razón.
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

  // La guarda que de verdad hace falta, y la única: `Number.isFinite` acá
  // sería código muerto — sacarlo no pone ningún test en rojo, porque
  // `new Date(Infinity)` ya es un Invalid Date y cae igual. Esto cubre los dos
  // casos (infinito, y finito fuera del rango de `Date`) con una sola razón.
  const expiraEn = new Date(payload.exp * 1000);
  if (Number.isNaN(expiraEn.getTime())) return null;

  return {
    sub: payload.sub,
    email: payload.email,
    tenant_id: payload.tenant_id,
    expiraEn,
  };
}

/**
 * La cookie y su payload, si hay una sesión que vale la pena usar.
 *
 * **R8 vive acá, en un solo lugar.** La decisión "esta sesión sirve" (el
 * `exp`) y la lectura del valor del token salen de la misma función, así que
 * no pueden derivar: es imposible que `adjuntarCredencial` mande un token que
 * `leerSesion` ya considera muerto.
 *
 * Privada a propósito: devuelve el token, y nada fuera de este archivo lo ve.
 */
async function sesionCruda(): Promise<{ token: string; payload: PayloadSesion } | null> {
  const store = await cookies();
  const token = store.get(NOMBRE_COOKIE_SESION)?.value;
  if (!token) return null;

  const payload = decodificarPayload(token);
  if (!payload) return null;

  // `Date.now()` es un valor inestable: con `cacheComponents`, Next marca como
  // error leerlo mientras se "prerenderiza" (la validación de dev lo hace
  // aunque `cookies()` ya haya resuelto: lo trata como dato de prefetch).
  // `connection()` dice "de acá en adelante, sólo en el request real", que es
  // verdad: juzgar un `exp` contra la hora de un prerender sería juzgarlo
  // contra una hora vieja.
  await connection();
  if (payload.expiraEn.getTime() <= Date.now()) return null;

  return { token, payload };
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

  const segundosDeVida = Math.floor((payload.expiraEn.getTime() - Date.now()) / 1000);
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
 * Pone `Authorization: Bearer <token>` en `cabeceras` si hay una sesión viva,
 * y devuelve si lo puso. **Es lo único en el repo que toca el token.**
 *
 * Exporta el acto, no el valor: no hay ninguna expresión cuyo tipo sea "el
 * token", así que no hay nada que pasar como prop por descuido. El único
 * llamador es `apiFetch` (`lib/api.ts`).
 *
 * `false` significa "no hay sesión utilizable" — no hay cookie, el valor no es
 * un JWT con los claims que hacen falta, o ya venció. Quien llama decide qué
 * hacer; lo que no tiene que hacer es mandar el request igual (ver el `throw`
 * de `apiFetch`).
 */
export async function adjuntarCredencial(cabeceras: Headers): Promise<boolean> {
  const cruda = await sesionCruda();
  if (!cruda) return false;

  cabeceras.set("Authorization", `Bearer ${cruda.token}`);
  return true;
}

/**
 * Quién está mirando, según la cookie, o `null` si no hay sesión utilizable.
 * **No incluye el token** (ver el encabezado del archivo): es seguro pasar
 * esto para abajo, a un Client Component o al cuerpo de una respuesta.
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
  const cruda = await sesionCruda();
  if (!cruda) return null;

  return {
    usuarioId: cruda.payload.sub,
    email: cruda.payload.email,
    tenantId: cruda.payload.tenant_id,
    expiraEn: cruda.payload.expiraEn,
  };
}
