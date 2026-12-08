import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { elegir } from "./elegir.ts";
import { idsDeEmpresasPorSlug, limpiar, limpiarPersonas } from "./semilla.ts";

/**
 * Empresas contra la API y la base de verdad (Task 9): la primera pantalla de la
 * consola que ESCRIBE.
 *
 * Las empresas y las personas se crean POR LA PANTALLA, así que sus ids no se
 * conocen de antemano. La limpieza se acota igual: por los slugs y los emails
 * EXACTOS que este spec generó (igualdad, nunca un patrón), y las personas se
 * borran primero con sus filas de `operador_audit` (FK RESTRICT; ver
 * `limpiarPersonas`).
 *
 * **La contraseña generada es un secreto, y elegir matchers prudentes NO alcanza.**
 * Al terminar un test fallado Playwright fotografía la pantalla (snapshot ARIA ->
 * `test-results/.../error-context.md`) sin importar qué matcher falló, y además
 * `toContainText`/`toContain` imprimen el texto recibido. Por eso:
 *   - lo que hace la pantalla con el secreto (se muestra una vez, Copiar, que se
 *     oculte) se prueba en `resultado.test.tsx` con una contraseña INVENTADA;
 *   - el único test de acá que ve el secreto real corre dentro de `try/finally`
 *     y lo SACA de la pantalla (`about:blank`) pase lo que pase, de modo que el
 *     snapshot de un fallo es el de una página en blanco; y dentro del `try` no
 *     hay aserciones sobre un contenedor que incluya el `<code>` del secreto.
 *
 * Los tests son SERIALES e interdependientes (comparten `SLUG_A`/`EMAIL_NUEVA`):
 * correr uno solo con `-g` espera una fila que nunca se creó y da un timeout mudo.
 *
 * `limpiarPersonas` (el borrado de `operador_audit` antes de las personas) lo
 * prueba `e2e/semilla.spec.ts`; las personas de ESTE spec nunca pegan a `/operador`.
 *
 * Hace 0 logins: la sesión es la del `globalSetup`.
 */

const SUFIJO = randomUUID().slice(0, 8);
const slugs: string[] = [];
const emails: string[] = [];

const slugNuevo = (clave: string) => {
  const slug = `e2e-emp-${clave}-${SUFIJO}`;
  slugs.push(slug);
  return slug;
};
const emailNuevo = (clave: string) => {
  const email = `e2e-emp-${clave}-${SUFIJO}@example.com`;
  emails.push(email);
  return email;
};

test.afterAll(() => {
  // Las personas primero (FK a empresas por membresías), luego las empresas.
  limpiarPersonas(emails);
  limpiar(idsDeEmpresasPorSlug(slugs));
});

async function altaEmpresa(page: Page, nombre: string, slug: string, ruc?: string) {
  await page.goto("/empresas/nueva");
  await page.getByLabel("Nombre").locator("visible=true").fill(nombre);
  await page.getByLabel("Slug").locator("visible=true").fill(slug);
  if (ruc) await page.getByLabel("RUC (opcional)").locator("visible=true").fill(ruc);
  await page.getByRole("button", { name: "Dar de alta la empresa" }).click();
}

const SLUG_A = slugNuevo("a");
const NOMBRE_A = `E2E Empresas A ${SUFIJO}`;
const RUC_A = "80123456-7";
const EMAIL_NUEVA = emailNuevo("nueva");

test.describe.configure({ mode: "serial" });

test("da de alta una empresa con nombre, slug y ruc", async ({ page }) => {
  await altaEmpresa(page, NOMBRE_A, SLUG_A, RUC_A);
  // Cae en el alta de su primera persona, ya con el nombre verdadero.
  await expect(page).toHaveURL(/\/empresas\/[0-9a-f-]{36}\/personas\?nueva=1$/);
  await expect(page.getByRole("status").filter({ hasText: "Empresa dada de alta" })).toBeVisible();
  await expect(page.getByText(NOMBRE_A).locator("visible=true")).toBeVisible();

  // La lista la muestra, con el RUC y el slug en mono y las cifras alineadas (§7).
  await page.goto("/empresas");
  // Con muchas empresas la lista pagina: se la busca por nombre.
  await page.getByRole("textbox", { name: "Buscar empresas" }).filter({ visible: true }).fill(NOMBRE_A);
  const fila = page.getByRole("row").filter({ hasText: NOMBRE_A }).filter({ visible: true });
  await expect(fila).toHaveCount(1);
  await expect(fila).toContainText(SLUG_A);
  const ruc = fila.getByRole("cell").nth(1);
  await expect(ruc).toHaveText(RUC_A);
  // La fuente de datos va en el valor de la celda; los dígitos tabulares y la alineación, en la celda (DataTable).
  const valor = (celda: typeof ruc) => celda.evaluate((el) => ({ f: getComputedStyle(el.querySelector("span") ?? el).fontFamily.toLowerCase(), n: getComputedStyle(el).fontVariantNumeric, a: getComputedStyle(el).textAlign }));
  const estiloRuc = await valor(ruc);
  expect(estiloRuc.f, "RUC en la fuente de datos (IBM Plex Mono), no en el fallback genérico").toContain("plex");
  const canales = await valor(fila.getByRole("cell").nth(2));
  expect(canales.f, "cifra en la fuente de datos").toContain("plex");
  expect(canales.n).toContain("tabular-nums");
  expect(canales.a).toBe("right");

  // El tablero la lista. OJO: esto prueba que "Hoy" muestra la empresa nueva, NO la línea
  // `revalidatePath("/hoy")` de `acciones.ts`, que hoy es inerte (ver el comentario ahí): sacarla no pone nada rojo.
  await page.goto("/hoy");
  await expect(page.getByRole("table")).toBeVisible();
  // «Hoy» también pagina en el servidor: la empresa nueva se busca por nombre.
  await page.getByRole("textbox", { name: "Buscar empresas" }).filter({ visible: true }).fill(NOMBRE_A);
  await expect(page.getByRole("row").filter({ hasText: NOMBRE_A })).toHaveCount(1);
});

test("un slug repetido muestra el error de la API, no una pantalla rota", async ({ page }) => {
  await altaEmpresa(page, "Otra con el mismo slug", SLUG_A);
  await expect(page.getByRole("alert").filter({ hasText: "Ya existe" })).toContainText("Ya existe una empresa con ese slug");
  // Sigue en el formulario, con lo escrito, y la pantalla está sana.
  await expect(page).toHaveURL(/\/empresas\/nueva$/);
  await expect(page.getByLabel("Slug")).toHaveValue(SLUG_A);
  await expect(page.getByRole("heading", { name: "Nueva empresa", level: 1 })).toBeVisible();
});

test("el slug reservado del operador se rechaza", async ({ page }) => {
  // `operador` es el slug de la empresa del propio operador (scripts/seed.ts): ya existe, así que es un conflicto.
  await altaEmpresa(page, `E2E Reservada ${SUFIJO}`, "operador");
  await expect(page.getByRole("alert").filter({ hasText: "Ya existe" })).toContainText("Ya existe una empresa con ese slug");
  await expect(page).toHaveURL(/\/empresas\/nueva$/);
});

/** Va a la pantalla de alta de personas de la empresa A, por la lista y la ficha (como lo haría una persona). */
async function irAAltaDePersona(page: Page) {
  await page.goto(`/empresas?q=${encodeURIComponent(NOMBRE_A)}`);
  await page.getByRole("link", { name: NOMBRE_A }).filter({ visible: true }).click();
  await expect(page.getByRole("heading", { name: NOMBRE_A, level: 1 })).toBeVisible();
  await page.getByRole("link", { name: "Dar de alta una persona" }).click();
  await expect(page.getByRole("heading", { name: "Dar de alta una persona", level: 1 })).toBeVisible();
}

/**
 * Espera a que el panel diga que el secreto ya no está. NO se espera con `waitFor({ state: "detached" })`
 * sobre el `<code>`: si falla, el call log de Playwright imprime el elemento resuelto, con su texto
 * (`locator resolved to visible <code>…SECRETO…</code>`), y lo escribe en la terminal y en error-context.md
 * (lo probó una mutación). Se espera por una señal que NO contiene el secreto.
 */
async function esperarQueSeOculte(page: Page) {
  await page.getByText("ya se mostró y no se puede volver a ver").waitFor({ timeout: 5_000 });
}

async function enviarPersona(page: Page, email: string, rol: "ADMIN" | "AGENTE") {
  await page.getByLabel("Email").fill(email);
  await elegir(page, "Rol", rol);
  await page.getByRole("button", { name: "Dar de alta a la persona" }).click();
}

test("da de alta una persona y muestra la contraseña generada UNA vez", async ({ page }) => {
  await irAAltaDePersona(page);
  let password = "";
  try {
    await enviarPersona(page, EMAIL_NUEVA, "ADMIN");

    // VENTANA PELIGROSA: el secreto está en pantalla. Acá NO hay aserciones de `expect` sobre locators:
    // al fallar, un matcher de locator escribe un snapshot ARIA de la página (con el secreto) en
    // `test-results/.../error-context.md`. `waitFor`/`click`/`innerText` fallan sin ese snapshot.
    const codigo = page.getByLabel("Contraseña inicial");
    await codigo.waitFor({ timeout: 10_000 });
    password = (await codigo.innerText()).trim();
    await page.getByRole("button", { name: "Ya la guardé" }).click(); // cableado real; la lógica del panel: resultado.test.tsx
    await esperarQueSeOculte(page);
  } finally {
    // Pase lo que pase, nada de lo que siga (ni el snapshot de un fallo) ve la pantalla con el secreto.
    // Si el try falló con el secreto a la vista, esto también lo saca.
    await page.goto("about:blank");
  }

  // El secreto ya no está en pantalla: desde acá se puede afirmar con matchers de locator. Igual, sobre booleanos.
  expect(/^[A-Za-z0-9_-]{16}$/.test(password), "la contraseña generada tiene la forma esperada (16 caracteres base64url)").toBe(true);
  await page.goto("/empresas");
  await irAAltaDePersona(page);
  await expect(page.getByLabel("Contraseña inicial")).toHaveCount(0);
  expect((await page.content()).includes(password), "tras volver a la pantalla no queda en la página").toBe(false);
});

test("tras dar de alta a una persona nueva el panel dice que la contraseña no se vuelve a ver", async ({ page }) => {
  // Una persona más (nueva), sólo para ver el panel con el secreto ya oculto: se oculta en la misma ventana sin matchers.
  const email = emailNuevo("segunda");
  await irAAltaDePersona(page);
  try {
    await enviarPersona(page, email, "AGENTE");
    const codigo = page.getByLabel("Contraseña inicial");
    await codigo.waitFor({ timeout: 10_000 });
    await page.getByRole("button", { name: "Ya la guardé" }).click();
    await esperarQueSeOculte(page);
  } finally {
    // (esta vez no hace falta salir de la página: el secreto ya se ocultó; pero si el try falló, se va)
    if ((await page.getByLabel("Contraseña inicial").count()) > 0) await page.goto("about:blank");
  }
  const resultado = page.getByRole("region", { name: "Resultado" });
  await expect(resultado).toContainText("Persona nueva");
  await expect(resultado).toContainText("no se puede volver a ver");
});

test("dar de alta a alguien que ya existe avisa que se le agregó la membresía y NO promete rol nuevo", async ({ page }) => {
  await irAAltaDePersona(page);
  // EMAIL_NUEVA quedó ADMIN en el test anterior. Se pide AGENTE: la API devuelve 201 con el rol VIEJO.
  await enviarPersona(page, EMAIL_NUEVA, "AGENTE");

  const resultado = page.getByRole("region", { name: "Resultado" });
  await expect(resultado).toContainText("ya existía");
  await expect(resultado).toContainText("Su contraseña no cambió");
  // Muestra el rol que QUEDÓ, y lo dice claro.
  await expect(resultado).toContainText("con el rol ADMIN");
  await expect(resultado).toContainText("Pediste AGENTE, pero ya tenía ADMIN");
  await expect(resultado).toContainText("Cambiar rol");
  // No inventa un lugar para una contraseña que no hay, ni dice que se actualizó nada.
  await expect(resultado.getByLabel("Contraseña inicial")).toHaveCount(0);
  await expect(resultado.getByRole("button", { name: "Copiar" })).toHaveCount(0);
  expect(/actualiz|cambiamos el rol|rol nuevo/i.test(await resultado.innerText()), "no promete un rol nuevo").toBe(false);
});

test("una empresa que no existe da 404, no un formulario", async ({ page }) => {
  await page.goto(`/empresas/${randomUUID()}/personas`);
  await expect(page.getByRole("heading", { name: "Dar de alta una persona" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "No encontramos eso", level: 1 })).toBeVisible();
});

test("sin JavaScript se puede buscar y paginar empresas", async ({ browser, baseURL }) => {
  // `javaScriptEnabled:false` no sirve acá: el layout de la consola va en un Suspense y el contenido llega por streaming con un script
  // en línea, así que sin JS sólo se ve el aviso «necesita JavaScript» (Ruling P2-H, ver el test de /hoy). Lo que se prueba es la
  // página SIN HIDRATAR: se cortan los paquetes de React (`/_next/static/**/*.js`), queda el HTML tal cual y navega por GET y enlaces.
  const contexto = await browser.newContext({ storageState: "e2e/.auth/operador.json" });
  await contexto.route(/\/_next\/static\/.*\.js/, (ruta) => ruta.abort());
  try {
    const pagina = await contexto.newPage();
    // Paginar: con tamaño 1 y más de una empresa, «Siguiente» es un enlace real.
    await pagina.goto(`${baseURL}/empresas?tamanio=1`);
    const primera = (await pagina.getByRole("table").getByRole("link").first().innerText()).trim();
    await pagina.getByRole("link", { name: "Siguiente" }).click();
    await expect(pagina).toHaveURL(/pagina=2/);
    await expect(pagina.getByText("Página 2 de")).toBeVisible();
    await pagina.getByRole("link", { name: "Anterior" }).click();
    await expect(pagina.getByText("Página 1 de")).toBeVisible();
    // Buscar: el formulario GET lleva q y conserva el tamaño.
    await pagina.getByRole("searchbox", { name: "Buscar empresas" }).or(pagina.getByLabel("Buscar empresas")).fill(primera);
    await pagina.getByRole("button", { name: "Aplicar búsqueda" }).press("Enter");
    await expect(pagina).toHaveURL(/q=/);
    await expect(pagina).toHaveURL(/tamanio=1/);
    await expect(pagina.getByRole("table").getByRole("link", { name: primera }).first()).toBeVisible();
  } finally {
    await contexto.close();
  }
});
