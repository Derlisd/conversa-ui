import { execFileSync } from "node:child_process";
import { createCipheriv, createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { NOMBRE_COOKIE_SESION } from "../lib/nombre-cookie.ts";

/**
 * Siembra y limpieza de empresas de prueba para "Hoy", compartida por
 * `e2e/hoy.spec.ts` y `scripts/capturar.ts` (la captura reproducible). Hay que
 * sembrar por SQL porque no existe endpoint que cree mensajes ni entregas.
 *
 * Este módulo no importa Playwright ni Next: lo cargan Playwright y Node a
 * secas (Node 24 saca los tipos solo), por eso los imports llevan `.ts`.
 *
 * **La limpieza está acotada a los ids que quien llama sembró**: ni patrones por
 * nombre o slug, ni nada que pueda alcanzar datos ajenos. `limpiar` verifica al
 * final que no quede ninguna fila y LANZA si queda alguna.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function psql(sql: string): string {
  return execFileSync(
    "docker",
    ["exec", "-i", "conversa-postgres-1", "psql", "-U", "conversa", "-d", "conversa", "-v", "ON_ERROR_STOP=1", "-tA"],
    { input: sql, encoding: "utf8", timeout: 30_000 },
  );
}

/**
 * Credenciales de mentira, **cifradas de verdad**, para un canal sembrado.
 *
 * No es cosmética: de esto depende que la sonda deje el canal en paz. La sonda (cada 5 minutos, todos los canales vivos de
 * todas las empresas, sin forma de excluirse) primero RESUELVE el canal, y resolver descifra. Con el texto plano que se
 * sembraba antes ('no-es-una-credencial') el descifrado tiraba, y eso es `FALLA_INTERNA`: "no pudimos ni preguntar", que
 * alerta en el acto y sin plazo de gracia. Con un cifrado válido la sonda pasa de ahí y llega al único chequeo que importa:
 * META_CLOUD no implementa `estadoSesion` —no hay a quién preguntarle por una sesión de la nube de Meta— así que el canal es
 * `NO_SONDEABLE`, que se escribe UNA vez, no mide nada, no sale a la red y **no alerta**. Que es exactamente lo que un canal
 * sembrado tiene que ser para la consola: invisible.
 *
 * La clave es la misma que usa la API (`CIFRADO_KEY`, AES-256-GCM, formato `iv:tag:datos` en hex — ver
 * `src/common/cifrado.util.ts` del repo `conversa`). Se lee del entorno o del `.env` de la API; si no está, esto **tira con
 * un mensaje que lo dice**, en vez de dejar pasar en silencio un cifrado inválido y devolver los intermitentes. El valor
 * nunca se imprime, ni siquiera en el error.
 */
export function cifrarCredenciales(credenciales: Record<string, string>): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", claveDeCifrado(), iv);
  const datos = Buffer.concat([cipher.update(JSON.stringify(credenciales), "utf8"), cipher.final()]);
  return `${iv.toString("hex")}:${cipher.getAuthTag().toString("hex")}:${datos.toString("hex")}`;
}

/** Lo que lleva un canal META_CLOUD sembrado: los nombres que el proveedor lee, con valores que no sirven para nada. */
export const CREDENCIALES_DE_MENTIRA = { access_token: "no-es-un-token", app_secret: "no-es-un-secreto" };

let claveEnMemoria: Buffer | null = null;

function claveDeCifrado(): Buffer {
  if (claveEnMemoria) return claveEnMemoria;
  const hex = process.env.CIFRADO_KEY ?? delEnvDeLaApi("CIFRADO_KEY");
  if (!/^[0-9a-f]{64}$/i.test(hex)) {
    throw new Error("CIFRADO_KEY no son 64 hex: la semilla no puede cifrar credenciales válidas (el valor no se imprime).");
  }
  claveEnMemoria = Buffer.from(hex, "hex");
  return claveEnMemoria;
}

/**
 * Una clave del `.env` de la API, al lado de este repo. Una sola fuente de verdad: copiarla acá sería un secreto más
 * que mantener. La ruta sale de `process.cwd()` y no de `import.meta.url` porque este módulo lo cargan los dos mundos:
 * Playwright lo transpila a CommonJS (donde `import.meta` es un error de sintaxis) y Node lo corre como ESM.
 */
function delEnvDeLaApi(nombre: "CIFRADO_KEY" | "JWT_SECRET"): string {
  const ruta = process.env.CONVERSA_API_ENV ?? resolve(process.cwd(), "../conversa/.env");
  let contenido: string;
  try {
    contenido = readFileSync(ruta, "utf8");
  } catch {
    throw new Error(`No se pudo leer el .env de la API (${ruta}). Pasá ${nombre} o CONVERSA_API_ENV al correr los e2e.`);
  }
  const linea = new RegExp(`^${nombre}=(.+)$`, "m").exec(contenido);
  if (!linea) throw new Error(`El .env de la API no tiene ${nombre}.`);
  return linea[1].trim().replace(/^["']|["']$/g, "");
}

export type EmpresaSembrada = { id: string; nombre: string; slug: string };

export function nuevaEmpresa(nombre: string, slugBase: string): EmpresaSembrada {
  return { id: randomUUID(), nombre, slug: slugBase };
}

type Opciones = { ruc?: string; diasDeAlta?: number };

/**
 * El canal lleva credenciales de mentira pero **cifradas de verdad** (`cifrarCredenciales`), y de eso depende que la sonda
 * lo deje en paz: ver ahí por qué. Aun así, **no cuentes TODAS las alertas de una empresa sembrada**: afirmá sobre la que
 * te importa, por su texto. Es lo que costó dos intermitentes (deuda 35 de la API).
 *
 * Una empresa con un canal de WhatsApp y `mensajes` salientes de hoy, de los
 * cuales `fallidos` están FALLIDOS (cuentan también en `mensajes`, igual que el
 * tablero). `creadas` recibe el id ANTES de insertar: si el insert falla a
 * medias, la limpieza igual lo busca.
 */
export function sembrarEmpresa(
  creadas: string[],
  e: EmpresaSembrada,
  techo: number,
  mensajes: number,
  fallidos = 0,
  { ruc = "80000001-9", diasDeAlta = 0 }: Opciones = {},
) {
  creadas.push(e.id);
  const canal = randomUUID();
  const contacto = randomUUID();
  const conversacion = randomUUID();
  psql(`
    BEGIN;
    INSERT INTO tenants (id, nombre, slug, ruc, techo_mensual, creado_en)
      VALUES ('${e.id}', '${e.nombre}', '${e.slug}', '${ruc}', ${techo}, now() - interval '${diasDeAlta} days');
    INSERT INTO canales (id, tenant_id, tipo, proveedor, identificador, credenciales_cifradas)
      VALUES ('${canal}', '${e.id}', 'WHATSAPP', 'META_CLOUD', 'sembrado-${e.id.slice(0, 8)}', '${cifrarCredenciales(CREDENCIALES_DE_MENTIRA)}');
    INSERT INTO contactos (id, tenant_id, telefono_e164) VALUES ('${contacto}', '${e.id}', '+595981${Math.floor(100000 + Math.random() * 899999)}');
    INSERT INTO conversaciones (id, tenant_id, canal_id, contacto_id) VALUES ('${conversacion}', '${e.id}', '${canal}', '${contacto}');
    INSERT INTO mensajes (tenant_id, conversacion_id, direccion, tipo, texto, estado, fecha)
      SELECT '${e.id}', '${conversacion}', 'SALIENTE', 'TEXTO', 'sembrado', CASE WHEN n <= ${fallidos} THEN 'FALLIDO' ELSE 'ENVIADO' END::mensaje_estado, now() FROM generate_series(1, ${mensajes}) AS n;
    COMMIT;`);
}

/** `cantidad` entregas RENDIDAS en un webhook propio de la empresa: de hoy, o de hace `haceDias` días (sin intentos, caen en `creado_en`). */
export function sembrarEntregaRendida(tenantId: string, cantidad = 1, haceDias = 0) {
  if (!Number.isInteger(haceDias) || haceDias < 0) throw new Error("haceDias fuera de rango");
  const webhook = randomUUID();
  psql(`
    BEGIN;
    INSERT INTO webhooks_salientes (id, tenant_id, url, secreto_cifrado, eventos)
      VALUES ('${webhook}', '${tenantId}', 'http://127.0.0.1:9/sembrado-${webhook}', 'no-es-un-secreto', '{MENSAJE_RECIBIDO}');
    INSERT INTO webhook_entregas (tenant_id, webhook_id, evento, payload, estado, intentos, ultimo_status)
      SELECT '${tenantId}', '${webhook}', 'MENSAJE_RECIBIDO', '{}', 'RENDIDA', 5, 500 FROM generate_series(1, ${cantidad});
    ${haceDias > 0 ? `UPDATE webhook_entregas SET creado_en = now() - interval '${haceDias} days' WHERE webhook_id = '${webhook}';` : ""}
    COMMIT;`);
}

/** Un webhook INERTE (su secreto no descifra): para entregas que se siembran ya cerradas y que nadie va a encolar. */
export function sembrarWebhook(tenantId: string): string {
  const webhook = randomUUID();
  psql(`INSERT INTO webhooks_salientes (id, tenant_id, url, secreto_cifrado, eventos)
      VALUES ('${webhook}', '${tenantId}', 'https://sembrado-${webhook}.example.com/hook', 'no-es-un-secreto', '{MENSAJE_RECIBIDO}');`);
  return webhook;
}

/**
 * Un webhook REAL de la empresa: lo crea la API (`POST /webhooks-salientes`), así su secreto queda cifrado
 * con la clave del servicio y el procesador de entregas puede firmar con él. La API sólo lo acepta por
 * `X-Api-Key`, así que se siembra una key de ESTA empresa (la base guarda su sha256, como la API) que
 * `limpiar` borra con ella. El secreto de la respuesta no se lee ni se guarda; sólo el `id`.
 *
 * La URL tiene que pasar la validación de destino de la API (https, host público): un servidor local de
 * prueba no sirve, `localhost` y las redes privadas son justo lo que esa validación rechaza.
 */
export async function crearWebhookReal(tenantId: string, url: string): Promise<string> {
  const base = process.env.API_URL;
  if (!base) throw new Error("Falta API_URL en el entorno.");
  const key = `convk_${randomBytes(32).toString("hex")}`;
  psql(`INSERT INTO api_keys (tenant_id, nombre, key_hash, key_prefix, scopes)
      VALUES ('${tenantId}', 'e2e-entregas', '${createHash("sha256").update(key).digest("hex")}', '${key.slice(0, 14)}', '{WEBHOOKS_ADMIN}');`);
  const r = await fetch(`${base}/webhooks-salientes`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": key },
    body: JSON.stringify({ url, eventos: ["MENSAJE_RECIBIDO"] }),
  });
  // Ni el cuerpo ni la key salen en el mensaje: la respuesta lleva el secreto del webhook en claro.
  if (r.status !== 201) throw new Error(`la API no creó el webhook de prueba (status ${r.status}${r.status === 400 ? ": ¿el destino no resuelve? sin red no hay salida hermética" : ""})`);
  const { id } = (await r.json()) as { id: string };
  if (!UUID.test(id)) throw new Error("la API devolvió un id de webhook que no es un UUID");
  return id;
}

/** Desde ahora la empresa sólo puede hablar con `host`: cualquier otro destino se rinde de inmediato, sin hacer ningún POST. */
export function restringirDestinos(tenantId: string, host: string) {
  if (!/^[a-z0-9.-]+$/.test(host)) throw new Error("host con caracteres inesperados");
  psql(`INSERT INTO hosts_permitidos (tenant_id, host) VALUES ('${tenantId}', '${host}');`);
}

export type IntentoSembrado = { /** ms desde la creación de la entrega hasta el CIERRE del intento. */ despuesDeMs: number; status: number | null; error: string | null };

type EntregaSembrada = {
  estado: "PENDIENTE" | "ENTREGADA" | "RENDIDA" | "CANCELADA";
  /** El contador `intentos` de la fila (puede no coincidir con `detalle`: así queda tras un reintento o antes de la migración). */
  intentos: number;
  /** Cuánto hace que se recibió el evento. */
  haceMs: number;
  detalle?: IntentoSembrado[];
  ultimoError?: string | null;
  ultimoStatus?: number | null;
  /** Para comprobar que el `payload` nunca llega a la pantalla. */
  payload?: string;
};

/** Una entrega con sus filas de intento en los instantes exactos que se pidan. Devuelve su id. */
export function sembrarEntrega(tenantId: string, webhookId: string, e: EntregaSembrada): string {
  const id = randomUUID();
  const creada = Date.now() - e.haceMs;
  const iso = (ms: number) => new Date(ms).toISOString();
  const payload = JSON.stringify({ texto: e.payload ?? "sembrado" }).replace(/'/g, "''");
  const error = e.ultimoError ? `'${e.ultimoError.replace(/'/g, "''")}'` : "NULL";
  const detalle = (e.detalle ?? [])
    .map((i) => `('${id}', ${i.status ?? "NULL"}, ${i.error === null ? "NULL" : `'${i.error.replace(/'/g, "''")}'`}, '${iso(creada + i.despuesDeMs)}')`)
    .join(",");
  psql(`
    BEGIN;
    INSERT INTO webhook_entregas (id, tenant_id, webhook_id, evento, payload, estado, intentos, ultimo_error, ultimo_status, creado_en)
      VALUES ('${id}', '${tenantId}', '${webhookId}', 'MENSAJE_RECIBIDO', '${payload}', '${e.estado}', ${e.intentos}, ${error}, ${e.ultimoStatus ?? "NULL"}, '${iso(creada)}');
    ${detalle ? `INSERT INTO webhook_entrega_intentos (entrega_id, status, error, creado_en) VALUES ${detalle};` : ""}
    COMMIT;`);
  return id;
}

/** `cantidad` entregas RENDIDAS sin filas de intento, de a una por segundo hacia atrás (la 1.ª es la más nueva), todas con `ultimo_error = 'sembrado'`. */
export function sembrarRendidasEnBloque(tenantId: string, webhookId: string, cantidad: number) {
  if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 1000) throw new Error("cantidad de entregas fuera de rango");
  psql(`
    INSERT INTO webhook_entregas (tenant_id, webhook_id, evento, payload, estado, intentos, ultimo_error, ultimo_status, creado_en)
      SELECT '${tenantId}', '${webhookId}', 'MENSAJE_RECIBIDO', '{}', 'RENDIDA', 5, 'sembrado', 500, now() - (n * interval '1 second')
      FROM generate_series(1, ${cantidad}) AS n;`);
}

/** Borra SÓLO las empresas de `creadas` (y lo que cuelga de ellas) y lanza si queda algo. */
export function limpiar(creadas: string[]) {
  if (creadas.length === 0) return;
  for (const id of creadas) if (!UUID.test(id)) throw new Error("id de limpieza que no es un UUID");
  const ids = `ARRAY[${creadas.map((id) => `'${id}'`).join(",")}]::uuid[]`;
  psql(`
    BEGIN;
    DELETE FROM webhook_entrega_intentos WHERE entrega_id IN (SELECT id FROM webhook_entregas WHERE tenant_id = ANY(${ids}));
    DELETE FROM webhook_entregas WHERE tenant_id = ANY(${ids});
    DELETE FROM webhooks_salientes WHERE tenant_id = ANY(${ids});
    DELETE FROM hosts_permitidos WHERE tenant_id = ANY(${ids});
    DELETE FROM api_key_audit WHERE api_key_id IN (SELECT id FROM api_keys WHERE tenant_id = ANY(${ids}));
    DELETE FROM api_keys WHERE tenant_id = ANY(${ids});
    DELETE FROM mensajes WHERE tenant_id = ANY(${ids});
    DELETE FROM conversaciones WHERE tenant_id = ANY(${ids});
    DELETE FROM contactos WHERE tenant_id = ANY(${ids});
    DELETE FROM canales WHERE tenant_id = ANY(${ids});
    DELETE FROM bot_config WHERE tenant_id = ANY(${ids});
    DELETE FROM operador_audit WHERE tenant_objetivo = ANY(${ids});
    DELETE FROM membresias WHERE tenant_id = ANY(${ids});
    DELETE FROM tenants WHERE id = ANY(${ids});
    COMMIT;`);
  const quedan = psql(`SELECT count(*) FROM tenants WHERE id = ANY(${ids});`).trim();
  if (quedan !== "0") throw new Error(`la limpieza dejó ${quedan} empresas sembradas en la base`);
}

/**
 * Una persona que ya existe, con membresía en la empresa. Sirve para mostrar el
 * alta de "alguien que ya estaba" SIN que ninguna contraseña generada pase por
 * pantalla: el hash no es de ninguna contraseña real, nadie puede entrar con él.
 * `emails` recibe el email ANTES de insertar (para que la limpieza lo busque aunque el insert falle).
 */
export function sembrarPersona(emails: string[], email: string, tenantId: string, rol: "ADMIN" | "AGENTE") {
  emails.push(email);
  psql(`
    BEGIN;
    INSERT INTO usuarios (email, password_hash) VALUES ('${email}', 'sembrado-no-es-un-hash');
    INSERT INTO membresias (usuario_id, tenant_id, rol)
      SELECT id, '${tenantId}', '${rol}'::usuario_rol FROM usuarios WHERE email = '${email}';
    COMMIT;`);
}

/** Los ids de las empresas con EXACTAMENTE estos slugs (igualdad, nunca un patrón): para las que se crean por la pantalla y su id no se conoce de antemano. */
export function idsDeEmpresasPorSlug(slugs: string[]): string[] {
  if (slugs.length === 0) return [];
  for (const s of slugs) if (!/^[a-z0-9-]+$/.test(s)) throw new Error("slug de limpieza con caracteres inesperados");
  const lista = slugs.map((s) => `'${s}'`).join(",");
  return psql(`SELECT id FROM tenants WHERE slug IN (${lista});`).split("\n").map((l) => l.trim()).filter(Boolean);
}

/**
 * Borra SÓLO a las personas con EXACTAMENTE estos emails y lanza si queda alguna.
 *
 * Primero sus filas de `operador_audit` (acotadas a esos `usuario_id`): la clave
 * foránea `operador_audit.usuario_id` es RESTRICT y el `OperadorGuard` deja una
 * fila por request, así que una persona que pegó contra `/operador` no se puede
 * borrar sin ellas (docs/deuda-diferida.md, 6c y 6d de la API). El error de
 * una FK en un `afterAll` no nombra la auditoría: por eso está dicho acá. Y el
 * arreglo NO es ampliar el borrado hasta que pase.
 */
export function limpiarPersonas(emails: string[]) {
  if (emails.length === 0) return;
  for (const e of emails) if (!/^[a-z0-9@._+-]+$/.test(e)) throw new Error("email de limpieza con caracteres inesperados");
  const lista = emails.map((e) => `'${e}'`).join(",");
  const ids = `(SELECT id FROM usuarios WHERE email IN (${lista}))`;
  psql(`
    BEGIN;
    DELETE FROM operador_audit WHERE usuario_id IN ${ids};
    DELETE FROM membresias WHERE usuario_id IN ${ids};
    DELETE FROM usuarios WHERE id IN ${ids};
    COMMIT;`);
  const quedan = psql(`SELECT count(*) FROM usuarios WHERE email IN (${lista});`).trim();
  if (quedan !== "0") throw new Error(`la limpieza dejó ${quedan} personas sembradas en la base`);
}

/** Filas por tabla de lo que se siembra: para comprobar "antes == después" contando, no asumiendo. */
export function contarFilas(): string {
  return psql(`
    SELECT 'tenants=' || (SELECT count(*) FROM tenants)
      || ' canales=' || (SELECT count(*) FROM canales)
      || ' contactos=' || (SELECT count(*) FROM contactos)
      || ' conversaciones=' || (SELECT count(*) FROM conversaciones)
      || ' mensajes=' || (SELECT count(*) FROM mensajes)
      || ' webhooks=' || (SELECT count(*) FROM webhooks_salientes)
      || ' entregas=' || (SELECT count(*) FROM webhook_entregas)
      || ' intentos=' || (SELECT count(*) FROM webhook_entrega_intentos)
      || ' api_keys=' || (SELECT count(*) FROM api_keys)
      || ' hosts_permitidos=' || (SELECT count(*) FROM hosts_permitidos)
      || ' usuarios=' || (SELECT count(*) FROM usuarios)
      || ' membresias=' || (SELECT count(*) FROM membresias);`).trim();
}

/**
 * Un canal META_CLOUD REAL, creado por la API (`POST /operador/empresas/:id/canales`) con la sesión del operador del
 * `globalSetup`. Desde la Task 6 la consola ya no da de alta WhatsApp/Meta con credenciales a mano (tiene su alta guiada,
 * que comprueba contra Meta y no se puede hacer sin Meta), pero la API conserva esa ruta y es la que deja el canal con
 * su verify token generado, que es lo que los e2e de canales necesitan. Ni el cuerpo ni el token salen en los mensajes.
 */
export async function crearCanalMetaPorApi(tenantId: string, c: { identificador: string; externo: string; accessToken: string; appSecret: string }): Promise<string> {
  const base = process.env.API_URL ?? "http://localhost:3100/api/v1";
  const estado = JSON.parse(readFileSync("e2e/.auth/operador.json", "utf8")) as { cookies: { name: string; value: string }[] };
  const token = estado.cookies.find((k) => k.name === NOMBRE_COOKIE_SESION)?.value;
  if (!token) throw new Error("No hay cookie de sesión del operador en e2e/.auth/operador.json (¿corrió el globalSetup?).");
  const r = await fetch(`${base}/operador/empresas/${tenantId}/canales`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify({
      tipo: "WHATSAPP",
      proveedor: "META_CLOUD",
      identificador: c.identificador,
      identificador_externo: c.externo,
      credenciales: { access_token: c.accessToken, app_secret: c.appSecret },
    }),
  });
  if (r.status !== 201) throw new Error(`la API no creó el canal META_CLOUD de prueba (status ${r.status})`);
  const { id } = (await r.json()) as { id: string };
  if (!UUID.test(id)) throw new Error("la API devolvió un id de canal que no es un UUID");
  return id;
}

/**
 * La cookie de sesión de una persona sembrada, firmada como lo hace la API y válida por una hora: entrar por la pantalla gastaría
 * un login de los diez por minuto, y ya se usan nueve. El token no se imprime.
 */
export function cookieDeSesion({ usuarioId, email, tenantId }: { usuarioId: string; email: string; tenantId: string }) {
  const ahora = Math.floor(Date.now() / 1000);
  const parte = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const datos = `${parte({ alg: "HS256", typ: "JWT" })}.${parte({ sub: usuarioId, email, tenant_id: tenantId, tipo: "sesion", iat: ahora, exp: ahora + 3600 })}`;
  const firma = createHmac("sha256", process.env.JWT_SECRET ?? delEnvDeLaApi("JWT_SECRET")).update(datos).digest("base64url");
  return { name: NOMBRE_COOKIE_SESION, value: `${datos}.${firma}`, domain: "localhost", path: "/", httpOnly: true, secure: true, sameSite: "Lax" as const, expires: ahora + 3600 };
}

export type PersonaSembrada = { usuarioId: string; email: string; nombre: string };
type ConversacionSembrada = { nombre: string; /** Hace cuánto escribió el cliente por última vez. */ hace: string; monto?: number };

/**
 * Una empresa con la bandeja propia prendida: un ADMIN, un AGENTE, un canal con credenciales de mentira y las conversaciones pedidas,
 * sin asignar. La borran `limpiar` y `limpiarPersonas`.
 */
export function sembrarBandeja(creadas: string[], emails: string[], e: EmpresaSembrada, conversaciones: ConversacionSembrada[]) {
  sembrarEmpresa(creadas, e, 0, 0);
  // La que trae `sembrarEmpresa`, sin mensajes, sobra acá.
  psql(`DELETE FROM conversaciones WHERE tenant_id = '${e.id}'; DELETE FROM contactos WHERE tenant_id = '${e.id}';
        INSERT INTO bandeja_config (tenant_id, modo) VALUES ('${e.id}', 'CONECTA');`);
  const persona = (nombre: string, rol: "ADMIN" | "AGENTE"): PersonaSembrada => {
    const email = `${e.slug}-${rol.toLowerCase()}@example.com`;
    sembrarPersona(emails, email, e.id, rol);
    psql(`UPDATE membresias SET alias_publico = '${nombre}' WHERE tenant_id = '${e.id}' AND usuario_id = (SELECT id FROM usuarios WHERE email = '${email}');`);
    return { usuarioId: psql(`SELECT id FROM usuarios WHERE email = '${email}';`).trim(), email, nombre };
  };
  const personas = { admin: persona("Persona uno", "ADMIN"), agente: persona("Persona dos", "AGENTE") };
  const ids = conversaciones.map((c, i) => {
    const [contacto, id] = [randomUUID(), randomUUID()];
    psql(`
      BEGIN;
      INSERT INTO contactos (id, tenant_id, telefono_e164, nombre) VALUES ('${contacto}', '${e.id}', '59598100000${i}', '${c.nombre}');
      INSERT INTO conversaciones (id, tenant_id, canal_id, contacto_id, estado, ultimo_mensaje_en, ultimo_entrante_en, monto_en_juego, monto_en_juego_moneda)
        SELECT '${id}', '${e.id}', id, '${contacto}', 'HUMANO', now() - interval '${c.hace}', now() - interval '${c.hace}', ${c.monto ?? "NULL"}, ${c.monto ? "'PYG'" : "NULL"}
        FROM canales WHERE tenant_id = '${e.id}';
      COMMIT;`);
    sembrarEntrante(e.id, id, `Consulta de ${c.nombre}`, c.hace);
    return id;
  });
  return { ...personas, ids };
}

/** Un mensaje del cliente escrito directo en la base: la API no se entera, y no publica nada. */
export function sembrarEntrante(tenantId: string, conversacionId: string, texto: string, hace = "0 seconds") {
  psql(`
    BEGIN;
    INSERT INTO mensajes (tenant_id, conversacion_id, direccion, tipo, texto, estado, fecha)
      VALUES ('${tenantId}', '${conversacionId}', 'ENTRANTE', 'TEXTO', '${texto}', 'ENTREGADO', now() - interval '${hace}');
    UPDATE conversaciones SET ultimo_mensaje_en = now() - interval '${hace}', ultimo_entrante_en = now() - interval '${hace}' WHERE id = '${conversacionId}';
    COMMIT;`);
}
