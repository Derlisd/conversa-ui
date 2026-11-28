import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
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
 * **La contraseña generada es un secreto.** Ningún `expect` de este archivo
 * puede llevarla en su mensaje de fallo (`toMatch`/`toContain` imprimen el valor
 * recibido): todo se afirma sobre booleanos. `test-results/` se revisa al final
 * de la corrida (ver `afterAll`).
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
  await page.getByLabel("Nombre").fill(nombre);
  await page.getByLabel("Slug").fill(slug);
  if (ruc) await page.getByLabel("RUC (opcional)").fill(ruc);
  await page.getByRole("button", { name: "Dar de alta la empresa" }).click();
}

const SLUG_A = slugNuevo("a");
const NOMBRE_A = `E2E Empresas A ${SUFIJO}`;
const RUC_A = "80123456-7";
const EMAIL_NUEVA = emailNuevo("nueva");

test.describe.configure({ mode: "serial" });

test("da de alta una empresa con nombre, slug y ruc", async ({ page }) => {
  // Pasa por "Hoy" ANTES de dar de alta y vuelve a él navegando por el riel (no con `goto`): el caché
  // del cliente es lo que `revalidatePath("/hoy")` invalida, y un `goto` lo saltea.
  await page.goto("/hoy");
  await expect(page.getByRole("table")).toBeVisible();
  await altaEmpresa(page, NOMBRE_A, SLUG_A, RUC_A);
  // Cae en el alta de su primera persona, ya con el nombre verdadero.
  await expect(page).toHaveURL(/\/empresas\/[0-9a-f-]{36}\/personas\?nueva=1$/);
  await expect(page.getByRole("status").filter({ hasText: "Empresa dada de alta" })).toBeVisible();
  await expect(page.getByText(NOMBRE_A)).toBeVisible();

  // La lista la muestra, con el RUC y el slug en mono y las cifras alineadas (§7).
  await page.goto("/empresas");
  const fila = page.getByRole("row").filter({ hasText: NOMBRE_A });
  await expect(fila).toHaveCount(1);
  await expect(fila).toContainText(SLUG_A);
  const ruc = fila.getByRole("cell").nth(1);
  await expect(ruc).toHaveText(RUC_A);
  const estilo = await ruc.evaluate((el) => ({ f: getComputedStyle(el).fontFamily.toLowerCase(), n: getComputedStyle(el).fontVariantNumeric }));
  expect(estilo.f).toContain("mono");
  expect(estilo.n).toContain("tabular-nums");
  const canales = await fila.getByRole("cell").nth(2).evaluate((el) => ({ f: getComputedStyle(el).fontFamily.toLowerCase(), a: getComputedStyle(el).textAlign }));
  expect(canales.f).toContain("mono");
  expect(canales.a).toBe("right");

  // revalidatePath("/hoy"): el tablero cambia cuando entra una empresa.
  await page.getByRole("link", { name: "Hoy", exact: true }).click();
  await expect(page).toHaveURL(/\/hoy$/);
  await expect(page.getByRole("table")).toBeVisible();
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

/** Va a la pantalla de alta de personas de la empresa A, por la lista (como lo haría una persona). */
async function irAAltaDePersona(page: Page) {
  await page.goto("/empresas");
  await page.getByRole("row").filter({ hasText: NOMBRE_A }).getByRole("link", { name: "Dar de alta una persona" }).click();
  await expect(page.getByRole("heading", { name: "Dar de alta una persona", level: 1 })).toBeVisible();
}

async function enviarPersona(page: Page, email: string, rol: "ADMIN" | "AGENTE") {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Rol").selectOption(rol);
  await page.getByRole("button", { name: "Dar de alta a la persona" }).click();
}

test("da de alta una persona y muestra la contraseña generada UNA vez", async ({ page }) => {
  await irAAltaDePersona(page);
  await enviarPersona(page, EMAIL_NUEVA, "ADMIN");

  const resultado = page.getByRole("region", { name: "Resultado" });
  await expect(resultado).toContainText("Persona nueva");
  await expect(resultado).toContainText("única vez");
  await expect(resultado).toContainText("no se va a poder volver a ver");
  await expect(resultado.getByRole("button", { name: "Copiar" })).toBeVisible();

  const password = (await resultado.getByLabel("Contraseña inicial").innerText()).trim();
  // Booleanos: un fallo NO puede imprimir la contraseña.
  expect(/^[A-Za-z0-9_-]{16}$/.test(password), "la contraseña generada tiene la forma esperada (16 caracteres base64url)").toBe(true);
  expect(page.url().includes(password), "la contraseña no está en la URL").toBe(false);

  // "Ya la guardé" la saca de la pantalla.
  await resultado.getByRole("button", { name: "Ya la guardé" }).click();
  await expect(resultado.getByLabel("Contraseña inicial")).toHaveCount(0);
  expect((await page.content()).includes(password), "tras 'Ya la guardé' no queda en el DOM").toBe(false);
  await expect(resultado).toContainText("no se puede volver a ver");

  // Recargar tampoco la trae de vuelta.
  await page.reload();
  await expect(page.getByRole("heading", { name: "Dar de alta una persona", level: 1 })).toBeVisible();
  await expect(page.getByLabel("Contraseña inicial")).toHaveCount(0);
  expect((await page.content()).includes(password), "tras recargar no queda en la página").toBe(false);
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
  await expect(resultado).toContainText("todavía no hay camino");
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
