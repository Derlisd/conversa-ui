// Ver el encabezado de `lib/sesion.ts`: si esto entra en el grafo de un
// Client Component, el build falla en vez de filtrar la credencial.
import "server-only";
import { adjuntarCredencial } from "./sesion";

/**
 * El único punto de paso de la consola hacia la API (R7).
 *
 * No hay un `/api/proxy` espejo: el proxy del lado del servidor son los
 * Server Components y las Server Actions, y esta función es la única que ve
 * la credencial. Un espejo duplicaría la superficie de la API y cada ruta
 * espejada sería un lugar donde olvidarse de adjuntar —o de NO filtrar— el
 * token. Acá se adjunta en un solo lugar y se revisa en un solo lugar.
 *
 * El navegador nunca llama a la API: por eso la API no habilita CORS.
 */

/**
 * Un status de error de la API, con su cuerpo.
 *
 * `message` **nunca** incluye el token, el header `Authorization` ni el
 * cuerpo de la respuesta. Es lo que termina en un stack trace, en el log del
 * servidor de Next y, si alguien lo muestra sin pensar, en una pantalla.
 * El cuerpo viaja en `cuerpo`, aparte, para que mostrarlo sea una decisión
 * explícita de quien atrapa el error y no un accidente de interpolar un
 * mensaje. La ruta se incluye **sin query string**, que es el otro lugar por
 * donde un secreto puede viajar.
 */
export class ErrorApi extends Error {
  constructor(
    readonly status: number,
    readonly cuerpo: unknown,
    ruta: string,
    /** La cabecera `Retry-After`, si vino. */
    readonly reintentarEn: string | null = null,
  ) {
    super(`La API respondió ${status} en ${ruta.split("?")[0]}`);
    this.name = "ErrorApi";
  }
}

function urlBase(): string {
  const base = process.env.API_URL;
  if (!base) {
    throw new Error("Falta API_URL en el entorno: la consola no sabe a qué API hablarle.");
  }
  return base;
}

/**
 * Llama a la API con la credencial de la cookie de sesión, que adjunta
 * `adjuntarCredencial` (`lib/sesion.ts`) — el único lugar que ve el token.
 *
 * - `sinCredencial: true` para los endpoints anónimos (`POST /auth/login`) y
 *   para los que llevan otro token en el header puesto por quien llama
 *   (`POST /auth/empresa`, que va con el token de selección). Un
 *   `Authorization` propio **sin** esa bandera lanza: antes se pisaba en
 *   silencio.
 * - Sin sesión y sin `sinCredencial` **lanza**, en vez de mandar un request
 *   anónimo. Un request anónimo a la consola de operador devuelve 404, que es
 *   indistinguible de "no existe" (R8): la pantalla terminaría diciendo "no
 *   hay ninguna empresa" en vez de mandar a entrar de nuevo. Las pantallas
 *   deciden por la cookie (`leerSesion()`) antes de pedirle nada a la API;
 *   este `throw` es la red por si alguna se olvida.
 * - `cache: 'no-store'` por defecto: es una consola de operación, donde un
 *   dato viejo es un dato equivocado. Quien quiera cachear algo lo pide
 *   explícitamente en `init`.
 */
export async function apiFetch<T>(
  ruta: string,
  init: RequestInit & { sinCredencial?: boolean } = {},
): Promise<T> {
  const { sinCredencial, headers, ...resto } = init;
  const cabeceras = new Headers(headers);

  if (!sinCredencial) {
    // Minor N3, ronda 2: pedir las dos cosas a la vez es un error de
    // programación, y antes el header del llamador se evaporaba en silencio.
    // El mensaje no incluye el valor, que podría ser una credencial.
    if (cabeceras.has("Authorization")) {
      throw new Error(
        `apiFetch hacia ${ruta.split("?")[0]} recibió un Authorization propio sin sinCredencial. ` +
          "Las dos cosas juntas no tienen sentido: o la credencial sale de la cookie, o la pone " +
          "quien llama y avisa con sinCredencial: true.",
      );
    }

    // `adjuntarCredencial` es lo único que toca el token: acá no hay ninguna
    // variable que lo contenga, sólo un booleano que dice si se pudo.
    const adjuntada = await adjuntarCredencial(cabeceras);
    if (!adjuntada) {
      throw new Error(
        `apiFetch sin sesión hacia ${ruta.split("?")[0]}: la pantalla tenía que decidir por la cookie ` +
          "(leerSesion() === null => /entrar) antes de llamar a la API. Un request anónimo acá da 404 " +
          "y se lee como “no existe”.",
      );
    }
  }

  // Con `FormData` (adjuntos) el `Content-Type` lo pone `fetch`, con el límite del multipart.
  if (resto.body !== undefined && !(resto.body instanceof FormData) && !cabeceras.has("Content-Type")) {
    cabeceras.set("Content-Type", "application/json");
  }

  const respuesta = await fetch(`${urlBase()}${ruta}`, {
    cache: "no-store",
    ...resto,
    headers: cabeceras,
  });

  // 204 (y 205/304) no tienen cuerpo: `PUT /operador/canales/:id/credenciales`
  // es el caso de la consola. Parsearlo tiraría un error de JSON sobre una
  // llamada que salió bien.
  const sinCuerpo = respuesta.status === 204 || respuesta.status === 205 || respuesta.status === 304;

  if (!respuesta.ok) {
    throw new ErrorApi(respuesta.status, sinCuerpo ? null : await leerCuerpo(respuesta), ruta, respuesta.headers.get("retry-after"));
  }

  if (sinCuerpo) return undefined as T;
  return (await leerCuerpo(respuesta)) as T;
}

/**
 * Como `apiFetch`, pero devuelve la `Response` sin leer el cuerpo: para los flujos (SSE) que se retransmiten tal cual.
 * `null` = sin sesión utilizable (y no se llama a la API). `signal` corta el pedido cuando el navegador se va.
 */
export async function apiStream(ruta: string, init: { signal: AbortSignal }): Promise<Response | null> {
  const cabeceras = new Headers({ Accept: "text/event-stream" });
  if (!(await adjuntarCredencial(cabeceras))) return null;
  return fetch(`${urlBase()}${ruta}`, { cache: "no-store", headers: cabeceras, signal: init.signal });
}

/** El cuerpo como JSON si la API lo mandó como JSON; si no, el texto crudo. Nunca lanza. */
async function leerCuerpo(respuesta: Response): Promise<unknown> {
  const tipo = respuesta.headers.get("content-type") ?? "";
  try {
    return tipo.includes("application/json") ? await respuesta.json() : await respuesta.text();
  } catch {
    return null;
  }
}
