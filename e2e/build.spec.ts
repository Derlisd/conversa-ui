import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { expect, test } from "@playwright/test";
import { NOMBRE_COOKIE_SESION } from "../lib/nombre-cookie";
import { pantallasDeApp } from "../lib/pantallas-de-app";
import { psql } from "./semilla.ts";

/**
 * D-C por el OTRO lado: el artefacto construido, no `document.cookie`.
 *
 * `e2e/sesion.spec.ts` prueba que el JavaScript no LEE la cookie. No prueba que el JWT no se haya
 * ido de pasajero en lo que el servidor le MANDA al navegador: un payload RSC con el token
 * serializado (el token como prop de un Client Component) no aparece en `document.cookie` y deja
 * esa suite verde. Este spec mira justo eso, en dos pasadas sobre un build de PRODUCCIÓN propio
 * (`.next-d-c`: no pisa el `.next` del `pnpm dev`, ver `next.config.ts`):
 *
 *   1. EN DISCO, lo que se sirve al navegador: `static/` (el JS del cliente) y el HTML / `.rsc` /
 *      `.segments` prerenderizados de `server/app/`. Ahí no puede estar ni el NOMBRE de la cookie
 *      ni nada con la forma de un JWT.
 *   2. SERVIDO. Un valor que sólo existe en tiempo de request (el token de la sesión) no está en
 *      disco por definición, así que una prop con el token sólo se ve en la RESPUESTA: se levanta
 *      `next start` sobre ese build, se piden las pantallas con la sesión del globalSetup (HTML y
 *      payload RSC) y se busca el token EXACTO. Sin login propio: reusa la cookie de esa corrida.
 *
 * El código de servidor (`server/**.js`) queda fuera de la pasada 1 para el nombre de la cookie:
 * ahí vive legítimamente (`lib/sesion.ts`, `proxy.ts`). Eso no lo exime de la forma-JWT.
 *
 * Reglas del archivo: el token nunca se imprime ni entra en un matcher (sólo booleanos y conteos),
 * y los controles de abajo prueban que el buscador PUEDE encontrar: un barrido que no puede
 * fallar no prueba nada (docs/deuda-diferida.md de la API, "Cómo se ve una aserción que no puede fallar").
 *
 * Gasta 0 logins. Tarda lo que tarda `next build`.
 */

const DIST = ".next-d-c";
const PUERTO = 3011;
const URL_BASE = `http://localhost:${PUERTO}`;
const ENTORNO = { ...process.env, NEXT_DIST_DIR: DIST };
// Un JWT: tres tramos base64url, los dos primeros son JSON (`{"…` -> `eyJ`).
const FORMA_JWT = /eyJ[A-Za-z0-9_-]{6,}\.eyJ[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}/;
// TODAS las pantallas con sesión (las `page.*` de `app/`, en cualquier grupo; `/entrar` y
// `/sin-acceso` no llevan sesión). Una lista corta es un testigo que da por probada la garantía entera: el revisor metió el token en
// `/empresas/:id/canales` y la versión de 4 pantallas quedó verde. Las de `:id` usan una empresa REAL de la base
// (sólo lectura). Cada `identidad` es texto propio de esa pantalla, no del riel: un 404 o un redirect a /entrar
// daría un barrido verde sobre la pantalla equivocada. `/limite` entra aunque no lea nada: la lista corta que el
// revisor encontró empezó siendo una lista con una excepción razonable, y una excepción por nombre es como
// vuelve a quedar corta. Barrer una pantalla de más cuesta un request; dejar una afuera cuesta la garantía.
const SIN_SESION = new Set(["entrar", "sin-acceso", "copiloto", "borrar-datos"]);
// La de una conversación (`:conversacion`) se pide con la sesión del ADMIN sembrado: la empresa del operador puede no tener ninguna.
const PANTALLAS: { ruta: string; identidad: string[] }[] = [
  { ruta: "/hoy", identidad: ["Necesita tu atención"] },
  { ruta: "/limite", identidad: ["Demasiadas consultas en este minuto"] },
  { ruta: "/empresas", identidad: ["Las empresas clientes y las personas"] },
  { ruta: "/empresas/nueva", identidad: ["Nueva empresa — Novasis Conecta"] },
  { ruta: "/empresas/:id", identidad: ["Dar de alta una persona", "Personas de la empresa"] },
  { ruta: "/empresas/:id/editar", identidad: ["Editar empresa — Novasis Conecta"] },
  { ruta: "/empresas/:id/canales", identidad: ["Canales", "Dar de alta un canal"] },
  { ruta: "/empresas/:id/canales/nuevo", identidad: ["Dar de alta un canal — Novasis Conecta"] },
  { ruta: "/empresas/:id/canales/redes", identidad: ["Conectar Instagram y Facebook — Novasis Conecta"] },
  { ruta: "/empresas/:id/entregas", identidad: ["cada hilo tiene su propia escala"] },
  { ruta: "/empresas/:id/webhooks", identidad: ["Ver entregas", "desactiva el endpoint y cancela sus entregas pendientes y rendidas"] },
  { ruta: "/empresas/:id/personas", identidad: ["Dar de alta una persona"] },
  { ruta: "/empresas/:id/bandeja", identidad: ["Bandeja", "Bandeja de la empresa"] },
  { ruta: "/empresas/:id/bot", identidad: ["Bot de la empresa — Novasis Conecta"] },
  { ruta: "/empresas/:id/ruteo", identidad: ["Derivación a vendedores de la empresa — Novasis Conecta"] },
  { ruta: "/empresas/:id/integracion-crm", identidad: ["Integración CRM de la empresa — Novasis Conecta"] },
  { ruta: "/consumo", identidad: ["Consumo y techo"] },
  { ruta: "/costos-empresas", identidad: ["Costos por empresa — Novasis Conecta"] },
  { ruta: "/costos-empresas/tarifas", identidad: ["Tarifas de costos — Novasis Conecta"] },
  { ruta: "/empresas/:id/costos", identidad: ["Costos de la empresa — Novasis Conecta"] },
  { ruta: "/operadores", identidad: ["Operadores — Novasis Conecta"] },
  { ruta: "/cuenta", identidad: ["Quién está usando esta consola."] },
  { ruta: "/otra-empresa", identidad: ["No guardamos nada"] },
  { ruta: "/mi-empresa", identidad: ["Consumo de este mes"] },
  { ruta: "/bandeja", identidad: ["Bandeja"] },
  { ruta: "/canales", identidad: ["Por dónde habla tu empresa"] },
  { ruta: "/equipo", identidad: ["Las personas que entran al panel"] },
  { ruta: "/llaves", identidad: ["Con una llave, un sistema tuyo puede usar Novasis Conecta"] },
  { ruta: "/hosts", identidad: ["A qué destinos puede mandar Novasis Conecta"] },
  { ruta: "/webhooks", identidad: ["A qué direcciones tuyas les avisamos"] },
  { ruta: "/bot", identidad: ["Un asistente que responde las consultas de tus clientes"] },
  { ruta: "/integracion-crm", identidad: ["Qué hace Novasis Conecta con los datos de tus conversaciones"] },
  { ruta: "/ajustes-bandeja", identidad: ["Dónde se atienden las conversaciones"] },
  { ruta: "/ajustes-bandeja/etiquetas", identidad: ["Etiquetas de la bandeja — Novasis Conecta"] },
  { ruta: "/ajustes-bandeja/resultados", identidad: ["Resultados de cierre — Novasis Conecta"] },
  { ruta: "/ajustes-bandeja/panel", identidad: ["Panel del cliente — Novasis Conecta"] },
  { ruta: "/ajustes-bandeja/respuestas", identidad: ["Respuestas rápidas — Novasis Conecta"] },
  { ruta: "/ajustes-bandeja/vistas", identidad: ["Vistas de la empresa — Novasis Conecta"] },
  { ruta: "/costos", identidad: ["Cuántas respuestas usaste de tu plan"] },
  { ruta: "/costos/:conversacion", identidad: ["Costos de una conversación — Novasis Conecta", "Respuestas de la conversación"] },
  { ruta: "/empresas/:id/seguimientos", identidad: ["Recordatorios de la empresa — Novasis Conecta"] },
  { ruta: "/mi-empresa/atencion", identidad: ["Mi atención — Novasis Conecta"] },
  { ruta: "/borrados", identidad: ["Pedidos de borrado — Novasis Conecta"] },
  { ruta: "/seguimientos", identidad: ["Recordatorios — Novasis Conecta"] },
  { ruta: "/ruteo", identidad: ["Ruteo — Novasis Conecta"] },
  { ruta: "/ruteo/ausencias", identidad: ["Ausencias — Novasis Conecta"] },
  { ruta: "/ruteo/equipos", identidad: ["Equipos de atención — Novasis Conecta"] },
  { ruta: "/ruteo/tablero", identidad: ["Tablero de ruteo — Novasis Conecta"] },
  { ruta: "/ruteo/transicion", identidad: ["Transición — Novasis Conecta"] },
  { ruta: "/ruteo/vendedores", identidad: ["Vendedores — Novasis Conecta"] },
];

let servidor: ChildProcess | undefined;
let token = "";
// `next build` reescribe tsconfig.json (formato y `include`): se devuelve tal cual estaba, para no ensuciar el árbol.
let tsconfigOriginal = "";

function archivos(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const ruta = join(dir, e.name);
    if (e.isDirectory()) return archivos(ruta);
    // Los enlaces a paquetes de `node_modules` son carpetas de afuera del build, o que se recorren en su lugar.
    const s = statSync(ruta);
    return s.isDirectory() || s.size === 0 ? [] : [ruta];
  });
}

/** Lo que llega al navegador: el JS del cliente y lo prerenderizado. NO el código de servidor ni la caché de compilación. */
function esDelNavegador(rel: string): boolean {
  if (rel.startsWith("static/")) return true;
  if (!rel.startsWith("server/app/")) return false;
  return !/\.(js|js\.map|nft\.json)$/.test(rel);
}

/** Rutas relativas (nunca el contenido) de los archivos de `dir` que cumplen `candidato` y contienen algo que `busca` reconoce. */
function buscar(dir: string, candidato: (rel: string) => boolean, busca: (contenido: Buffer) => boolean): { examinados: number; con: string[] } {
  const todos = archivos(dir)
    .map((ruta) => ({ ruta, rel: relative(dir, ruta) }))
    .filter(({ rel }) => !rel.startsWith("cache/") && candidato(rel));
  return { examinados: todos.length, con: todos.filter(({ ruta }) => busca(readFileSync(ruta))).map(({ rel }) => rel) };
}

const contiene = (aguja: string) => (c: Buffer) => c.includes(aguja);
const conFormaDeJwt = (c: Buffer) => FORMA_JWT.test(c.toString("latin1"));

test.describe.configure({ mode: "serial" });
test.setTimeout(420_000);

/** El token de una de las sesiones que dejó el `globalSetup`. */
function tokenDe(archivo: string): string {
  const { cookies } = JSON.parse(readFileSync(`e2e/.auth/${archivo}`, "utf8")) as { cookies: { name: string; value: string }[] };
  return cookies.find((c) => c.name === NOMBRE_COOKIE_SESION)?.value ?? "";
}

test.beforeAll(async () => {
  // El plazo del archivo no alcanza a este gancho: sin el suyo, `next build` tiene 30 s.
  test.setTimeout(420_000);
  token = tokenDe("operador.json");
  // Un canario vacío o que no parece un JWT haría que "no aparece" fuera trivialmente cierto.
  if (!FORMA_JWT.test(token) || token.length < 100) throw new Error("La sesión del globalSetup no trae un JWT: este spec no tendría qué buscar.");

  tsconfigOriginal = readFileSync("tsconfig.json", "utf8");
  execFileSync("pnpm", ["exec", "next", "build"], { stdio: "ignore", timeout: 300_000, env: ENTORNO });
  servidor = spawn("pnpm", ["exec", "next", "start", "-p", String(PUERTO)], { stdio: "ignore", detached: true, env: ENTORNO });
  for (let i = 0; i < 60; i++) {
    if (servidor.exitCode !== null) throw new Error(`\`next start\` terminó antes de responder (¿puerto ${PUERTO} ocupado?).`);
    try {
      if ((await fetch(`${URL_BASE}/entrar`)).ok) return;
    } catch {
      // todavía no escucha
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("`next start` no respondió en 30 s.");
});

test.afterAll(() => {
  if (servidor?.pid) {
    try {
      process.kill(-servidor.pid); // todo el grupo: pnpm lanza next como hijo
    } catch {
      // ya había terminado
    }
  }
  rmSync(DIST, { recursive: true, force: true });
  if (tsconfigOriginal) writeFileSync("tsconfig.json", tsconfigOriginal);
});

test("control: el buscador encuentra lo que existe (si no, 'no aparece' no significaría nada)", () => {
  // 1. Sobre un archivo plantado en un directorio temporal, con un valor que no está en ningún lado del repo.
  const dir = mkdtempSync(join(tmpdir(), "buscar-"));
  try {
    const canario = `canario-${crypto.randomUUID()}`;
    writeFileSync(join(dir, "a.rsc"), `x${canario}y`);
    writeFileSync(join(dir, "b.rsc"), "nada");
    expect(buscar(dir, () => true, contiene(canario))).toEqual({ examinados: 2, con: ["a.rsc"] });
    writeFileSync(join(dir, "c.rsc"), `{"t":"${"eyJhbGciOiJIUzI1NiJ9"}.${"eyJzdWIiOiIxMjM0NTYifQ"}.${"c2lnbmF0dXJhLWRlLXBydWViYQ"}"}`);
    expect(buscar(dir, () => true, conFormaDeJwt).con).toEqual(["c.rsc"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  // 2. Sobre el build real: el nombre de la cookie EXISTE en el código de servidor. Si el buscador no lo ve ahí, no sirve.
  const enServidor = buscar(DIST, (rel) => rel.startsWith("server/") && rel.endsWith(".js"), contiene(NOMBRE_COOKIE_SESION));
  expect(enServidor.con.length).toBeGreaterThan(0);
  // 3. Y el barrido del navegador mira de verdad algo: hay JS de cliente y hay páginas prerenderizadas.
  expect(buscar(DIST, (rel) => rel.startsWith("static/") && rel.endsWith(".js"), () => true).examinados).toBeGreaterThan(3);
  expect(buscar(DIST, (rel) => rel.startsWith("server/app/") && /\.(html|rsc)$/.test(rel), () => true).examinados).toBeGreaterThan(3);
});

test("en disco: ni el nombre de la cookie ni un JWT en lo que se sirve al navegador", () => {
  const nombre = buscar(DIST, esDelNavegador, contiene(NOMBRE_COOKIE_SESION));
  expect(nombre.examinados).toBeGreaterThan(10);
  expect(nombre.con).toEqual([]);
  const jwt = buscar(DIST, esDelNavegador, conFormaDeJwt);
  expect(jwt.con).toEqual([]);
});

test("en disco: ninguna forma de JWT en el build entero, código de servidor incluido", () => {
  expect(buscar(DIST, () => true, conFormaDeJwt).con).toEqual([]);
});

test("servido: el token de la sesión no viaja en el HTML ni en el payload RSC de ninguna pantalla", async () => {
  const empresa = psql("SELECT id FROM tenants WHERE deleted = false ORDER BY creado_en LIMIT 1;").trim();
  expect(empresa).toMatch(/^[0-9a-f]{8}-[0-9a-f-]{27}$/);
  const { tenantId } = JSON.parse(readFileSync("e2e/.auth/admin-datos.json", "utf8")) as { tenantId: string };
  expect(tenantId).toMatch(/^[0-9a-f]{8}-[0-9a-f-]{27}$/);
  const conversacion = psql(`SELECT id FROM conversaciones WHERE tenant_id = '${tenantId}' LIMIT 1;`).trim();
  // Una pantalla nueva sin entrada acá deja la garantía sin testigo en ella: el conteo lo hace ruidoso.
  // Toda `app/` y sin lista de grupos (un grupo de rutas nuevo, `app/(cliente)/…`, entra solo): menos las dos pantallas sin sesión.
  const paginas = pantallasDeApp("app").filter(({ seccion }) => seccion !== null && !SIN_SESION.has(seccion));
  expect(PANTALLAS.length, `PANTALLAS no cubre las ${paginas.length} pantallas con sesión de app/`).toBe(paginas.length);
  for (const { ruta: plantilla, identidad } of PANTALLAS) {
    const ruta = plantilla.replace(":id", empresa).replace(":conversacion", conversacion);
    const sesion = plantilla.includes(":conversacion") ? tokenDe("admin.json") : token;
    for (const rsc of [false, true]) {
      const r = await fetch(`${URL_BASE}${ruta}`, {
        headers: { cookie: `${NOMBRE_COOKIE_SESION}=${sesion}`, ...(rsc ? { RSC: "1" } : {}) },
      });
      const cuerpo = await r.text();
      // Que sea LA pantalla: un 404 o un redirect a /entrar daría un barrido verde sobre la página equivocada.
      expect(r.status, `${plantilla} rsc=${rsc}`).toBe(200);
      for (const texto of identidad) expect(cuerpo.includes(texto), `${plantilla} rsc=${rsc} no es la pantalla (${texto})`).toBe(true);
      expect(cuerpo.includes(sesion), `${plantilla} rsc=${rsc}: el token viaja en el cuerpo`).toBe(false);
      expect(FORMA_JWT.test(cuerpo), `${plantilla} rsc=${rsc}: algo con forma de JWT`).toBe(false);
    }
  }
});
