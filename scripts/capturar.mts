/**
 * Rehace `docs/capturas/hoy.png`, `empresas.png`, `empresas-persona.png` y `canales.png`: `pnpm captura`.
 *
 * Una captura que cuesta trabajo es una captura que se queda vieja, y una vieja
 * miente (ya pasó dos veces en este proyecto). Esto la vuelve un comando:
 *
 *   1. siembra datos de demostración que muestran lo que importa —las tres
 *      alertas: un canal fallando, entregas rendidas en 24 h y una empresa cerca
 *      del techo— con los mismos helpers que `e2e/hoy.spec.ts` (`e2e/semilla.ts`);
 *   2. hace un build de PRODUCCIÓN y levanta `next start` (nunca `next dev`: sin
 *      el indicador de desarrollo ni el overlay), entra por la pantalla de verdad
 *      y saca la captura en TEMA OSCURO;
 *   3. limpia lo que sembró, por id, y compara el conteo de filas de antes y de
 *      después: si no coincide, el script FALLA en vez de asumir que limpió.
 *
 * Gasta UN login (`POST /auth/login`: 10 por minuto por IP; una corrida completa
 * de Playwright gasta 6): no correrlo pegado a una. Necesita la API en
 * `API_URL` y `E2E_OPERADOR_*` en `.env.local`. Usa el puerto 3010 (no pisa un
 * `pnpm dev` en el 3000) y construye en `.next-captura`, no en `.next`: NO hace falta parar el `pnpm dev`.
 */
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { chromium } from "@playwright/test";
import { contarFilas, limpiar, limpiarPersonas, nuevaEmpresa, sembrarEmpresa, sembrarEntregaRendida, sembrarPersona } from "../e2e/semilla.ts";

try {
  process.loadEnvFile(".env.local");
} catch {
  // el chequeo de abajo dice qué falta
}
const email = process.env.E2E_OPERADOR_EMAIL;
const password = process.env.E2E_OPERADOR_PASSWORD;
if (!email || !password) throw new Error("Faltan E2E_OPERADOR_EMAIL y E2E_OPERADOR_PASSWORD en .env.local.");

// Build en su propio directorio: NO toca el `.next` de `pnpm dev` (ver `next.config.ts`), así que el dev server
// que siga corriendo —o el que se levante después— conserva sus rutas compiladas.
const ENTORNO_CAPTURA = { ...process.env, NEXT_DIST_DIR: ".next-captura" };
const PUERTO = 3010;
const URL_BASE = `http://localhost:${PUERTO}`;
const SALIDA = "docs/capturas/hoy.png";
const SALIDA_EMPRESAS = "docs/capturas/empresas.png";
const SALIDA_PERSONA = "docs/capturas/empresas-persona.png";
const SALIDA_CANALES = "docs/capturas/canales.png";

async function esperarServidor(servidor: ChildProcess) {
  for (let i = 0; i < 60; i++) {
    if (servidor.exitCode !== null) throw new Error("`next start` terminó antes de responder (¿puerto 3010 ocupado?).");
    try {
      if ((await fetch(`${URL_BASE}/entrar`)).ok) return;
    } catch {
      // todavía no escucha
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("`next start` no respondió en 30 s.");
}

const antes = contarFilas();
const creadas: string[] = [];
const emails: string[] = [];
let servidor: ChildProcess | undefined;
let falla: unknown;

try {
  try {
    await fetch(URL_BASE);
    throw new Error(`Ya hay algo escuchando en ${URL_BASE}: no se puede levantar el build de producción.`);
  } catch (e) {
    if (e instanceof Error && e.message.startsWith("Ya hay")) throw e;
  }

  const sufijo = randomUUID().slice(0, 6);
  const demo = (nombre: string, n: number) => nuevaEmpresa(`Demo ${nombre}`, `demo-captura-${sufijo}-${n}`);
  // Empresa cerca del techo (86%), entregas rendidas en 24 h, un canal fallando, y una sana.
  sembrarEmpresa(creadas, demo("Óptica Mirador", 1), 2000, 1724, 0, { ruc: "80055512-3", diasDeAlta: 60 });
  const paraguay = demo("Distribuidora Paraná", 2);
  sembrarEmpresa(creadas, paraguay, 12000, 8903, 0, { ruc: "80098765-1", diasDeAlta: 135 });
  sembrarEntregaRendida(paraguay.id, 23);
  sembrarEmpresa(creadas, demo("Agroservicios del Este", 3), 0, 4512, 7, { ruc: "80077431-9", diasDeAlta: 175 });
  const farmacia = demo("Farmacia San Blas", 4);
  sembrarEmpresa(creadas, farmacia, 3000, 612, 0, { ruc: "80031200-4", diasDeAlta: 47 });
  // Para la captura del alta de alguien que YA existe: así la contraseña generada
  // (el único secreto que muestra la consola) nunca pasa por una captura.
  const emailExistente = `ana.demo-${sufijo}@example.com`;
  sembrarPersona(emails, emailExistente, farmacia.id, "ADMIN");

  console.log("build de producción…");
  execFileSync("pnpm", ["build"], { stdio: "ignore", timeout: 300_000, env: ENTORNO_CAPTURA });
  servidor = spawn("pnpm", ["exec", "next", "start", "-p", String(PUERTO)], { stdio: "ignore", detached: true, env: ENTORNO_CAPTURA });
  await esperarServidor(servidor);

  const navegador = await chromium.launch();
  try {
    const contexto = await navegador.newContext({ baseURL: URL_BASE, colorScheme: "dark", viewport: { width: 1440, height: 1000 } });
    const pagina = await contexto.newPage();
    await pagina.goto("/entrar");
    await pagina.getByLabel("Email").fill(email);
    await pagina.getByLabel("Contraseña").fill(password);
    await pagina.getByRole("button", { name: "Entrar" }).click();
    await pagina.waitForURL(/\/hoy$/, { timeout: 15_000 });
    await pagina.getByRole("table").waitFor(); // el stream tiene que terminar
    await pagina.addStyleTag({ content: "nextjs-portal{display:none!important}" }); // por si algo del dev se coló
    await pagina.screenshot({ path: SALIDA });
    console.log(`captura: ${SALIDA}`);

    await pagina.getByRole("link", { name: "Empresas", exact: true }).click();
    await pagina.waitForURL(/\/empresas$/);
    await pagina.getByRole("table").waitFor();
    await pagina.screenshot({ path: SALIDA_EMPRESAS });
    console.log(`captura: ${SALIDA_EMPRESAS}`);

    // Alta de una persona que ya existía, pidiendo otro rol: la pantalla dice el rol que QUEDÓ.
    await pagina.getByRole("row").filter({ hasText: farmacia.nombre }).getByRole("link", { name: "Dar de alta una persona" }).click();
    // Con `cacheComponents` Next deja las pantallas ya visitadas ocultas en el DOM: el "Email" del login
    // (que esta sesión visitó) sigue ahí, oculto. Se apunta al visible.
    await pagina.getByLabel("Email").locator("visible=true").fill(emailExistente);
    await pagina.getByLabel("Rol").selectOption("AGENTE");
    await pagina.getByRole("button", { name: "Dar de alta a la persona" }).click();
    const resultado = pagina.getByRole("region", { name: "Resultado" });
    await resultado.waitFor();
    // Red: si por algún motivo apareciera una contraseña, NO se saca la foto.
    if ((await pagina.getByLabel("Contraseña inicial").count()) > 0) throw new Error("la captura de la persona mostraría una contraseña generada: abortada");
    await pagina.screenshot({ path: SALIDA_PERSONA });
    console.log(`captura: ${SALIDA_PERSONA}`);

    // Canales: se da de alta uno POR LA PANTALLA (así la lista muestra uno de verdad y se prueba el alta), con
    // credenciales inventadas por corrida. La foto se saca DESPUÉS del alta, cuando el formulario ya no existe.
    await pagina.getByRole("link", { name: "Empresas", exact: true }).click();
    await pagina.waitForURL(/\/empresas$/);
    await pagina.getByRole("row").filter({ hasText: farmacia.nombre }).getByRole("link", { name: "Canales", exact: true }).click();
    await pagina.getByRole("link", { name: "Dar de alta un canal" }).click();
    const credAccess = `EAAG-${randomUUID()}`;
    const credApp = `app-${randomUUID()}`;
    const visible = (nombre: string, exacto = false) => pagina.getByLabel(nombre, { exact: exacto }).locator("visible=true");
    await visible("Identificador", true).fill("+595 981 555 012");
    await visible("Identificador externo").fill(`1${Math.floor(Math.random() * 1e11)}`);
    await visible("Access token").fill(credAccess);
    await visible("App secret").fill(credApp);
    await pagina.getByRole("button", { name: "Dar de alta el canal" }).locator("visible=true").click();
    await pagina.getByRole("status").filter({ hasText: "Canal dado de alta" }).waitFor();
    // Red: ninguna credencial tipeada ni verify token en lo servido (HTML con payload RSC y DOM, incluido lo oculto): si no, NO se saca la foto.
    const html = await pagina.content();
    if (html.includes(credAccess) || html.includes(credApp)) throw new Error("la captura de canales mostraría una credencial: abortada");
    if ((await pagina.getByLabel("Verify token").count()) > 0) throw new Error("la captura de canales mostraría un verify token: abortada");
    await pagina.screenshot({ path: SALIDA_CANALES });
    console.log(`captura: ${SALIDA_CANALES}`);
  } finally {
    await navegador.close();
  }
} catch (e) {
  falla = e;
} finally {
  if (servidor?.pid) {
    try {
      process.kill(-servidor.pid); // todo el grupo: pnpm lanza next como hijo
    } catch {
      // ya había terminado
    }
  }
  try {
    limpiarPersonas(emails);
    limpiar(creadas);
  } catch (e) {
    falla ??= e;
  }
  const despues = contarFilas();
  if (antes !== despues) {
    falla ??= new Error(`el script dejó cambios en la base.\n  antes:   ${antes}\n  después: ${despues}`);
  } else {
    console.log(`base intacta: ${despues}`);
  }
}
if (falla) {
  console.error(falla instanceof Error ? falla.message : falla);
  process.exit(1);
}
