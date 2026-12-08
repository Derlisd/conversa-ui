import { randomUUID } from "node:crypto";
import { elegir } from "./elegir.ts";
import { expect, test, type Page } from "@playwright/test";
import { crearCanalMetaPorApi, limpiar, nuevaEmpresa, psql, sembrarEmpresa } from "./semilla.ts";

/**
 * Canales contra la API y la base de verdad (Task 10): la pantalla más sensible de la consola.
 *
 * **Los tests son SERIALES e interdependientes** (un test crea por la API el canal que renuevan y leen los
 * siguientes; comparten `canalId`, `verifyTokenDeLaBase`...): correr uno solo con `-g` espera un
 * canal que nunca se creó y da un timeout mudo. Se corre el ARCHIVO entero.
 *
 * **Reglas de secretos del archivo** (las aprendió la Task 9, ver `empresas.spec.ts`):
 *   - Mientras un secreto está en pantalla —las credenciales tipeadas, o el verify token a la
 *     vista— NO hay matchers de `expect` sobre locators, ni `waitFor` sobre el elemento que lo
 *     contiene: un matcher fallido imprime el texto recibido, Playwright escribe un snapshot ARIA
 *     al fallar (`error-context.md`) y el call log de un `waitFor` fallido imprime el elemento.
 *     Se espera por señales que NO lo contienen (el aviso de éxito, un botón).
 *   - Un `try/finally` lleva la página a `about:blank` pase lo que pase, así el snapshot de un
 *     fallo es el de una página en blanco.
 *   - Las pruebas de "no aparece en el HTML" son sobre BOOLEANOS (`.includes(...)` -> `toBe(false)`),
 *     nunca `toContain`, que imprime el texto.
 *   - Lo que prueba la lógica del panel del verify token está en `verify-token.test.tsx`, con un
 *     valor inventado.
 *   - Los valores de acá no se escriben en ningún lado: son `randomUUID()` por corrida.
 *
 * Hace 0 logins: la sesión es la del `globalSetup`. La limpieza se acota a los dos ids sembrados
 * (los canales y la auditoría de esas empresas se borran con ellas, ver `limpiar`).
 */

const SUFIJO = randomUUID().slice(0, 8);
const creadas: string[] = [];
const A = nuevaEmpresa(`E2E Canales A ${SUFIJO}`, `e2e-canales-a-${SUFIJO}`);
const B = nuevaEmpresa(`E2E Canales B ${SUFIJO}`, `e2e-canales-b-${SUFIJO}`);

const IDENT = `e2e-wa-${SUFIJO}`;
const EXTERNO = `1${Math.floor(Math.random() * 1e12)}${SUFIJO.replace(/\D/g, "")}`;
const IDENT_EVO = `e2e-evo-${SUFIJO}`; // el alta por el formulario de credenciales: NO contiene IDENT
const IDENT_SMS = `e2e-sms-${SUFIJO}`; // NO contiene IDENT: `ficha(page, IDENT)` tiene que seguir dando una sola
const ACCESS = `EAAG-${randomUUID()}`;
const APP = `app-${randomUUID()}`;
const ACCESS_NUEVO = `EAAG-${randomUUID()}`;
const APP_NUEVO = `app-${randomUUID()}`;
const AJENO = `ajeno-${randomUUID()}`;

const URL_LISTA = `/empresas/${A.id}/canales`;
const secretos = [ACCESS, APP, ACCESS_NUEVO, APP_NUEVO, AJENO];
const contieneAlgunSecreto = (texto: string) => secretos.some((s) => texto.includes(s));

// Estado que pasa de un test al siguiente (serial).
let canalId = "";
let verifyTokenDeLaBase = "";
let htmlTrasElAlta = "";
let cuerposDelAlta: string[] = [];

test.describe.configure({ mode: "serial" });

test.beforeAll(() => {
  sembrarEmpresa(creadas, A, 0, 0);
  sembrarEmpresa(creadas, B, 0, 0);
});
test.afterAll(() => limpiar(creadas));

const escalar = (sql: string) => psql(sql).trim();
const ficha = (page: Page, identificador: string) => page.getByRole("listitem").filter({ hasText: identificador });
const verificaciones = () => Number(escalar(`SELECT count(*) FROM operador_audit WHERE tenant_objetivo = '${A.id}' AND ruta LIKE '%/verify-token';`));
const huellaDeCredenciales = (id: string) => escalar(`SELECT md5(credenciales_cifradas) FROM canales WHERE id = '${id}';`);

test("lista los canales de una empresa, con sus identificadores en mono", async ({ page }) => {
  await page.goto(`/empresas?q=${encodeURIComponent(A.nombre)}`);
  await page.getByRole("link", { name: A.nombre }).filter({ visible: true }).click();
  await page.getByRole("navigation", { name: "Pestañas de la empresa" }).getByRole("link", { name: "Canales" }).click();
  await expect(page).toHaveURL(new RegExp(`/empresas/${A.id}/canales$`));
  await expect(page.getByRole("heading", { name: "Canales", level: 1 })).toBeVisible();
  await expect(page.locator("b", { hasText: A.nombre }).locator("visible=true")).toBeVisible();

  const sembrado = ficha(page, `sembrado-${A.id.slice(0, 8)}`);
  await expect(sembrado).toHaveCount(1);
  await expect(sembrado.getByRole("heading", { name: "WhatsApp (Meta)" })).toBeVisible();
  // Identificador y UUID en la fuente de datos real (IBM Plex Mono: "monospace" del fallback no cuenta) y con cifras alineadas (§7).
  for (const valor of [`sembrado-${A.id.slice(0, 8)}`, (await sembrado.getByText(/^[0-9a-f-]{36}$/).innerText()).trim()]) {
    const estilo = await sembrado.getByText(valor, { exact: true }).evaluate((el) => ({ f: getComputedStyle(el).fontFamily.toLowerCase(), n: getComputedStyle(el).fontVariantNumeric }));
    expect(estilo.f, `${valor.length > 20 ? "UUID" : "identificador"} en IBM Plex Mono`).toContain("plex");
    expect(estilo.n).toContain("tabular-nums");
  }

  // Una empresa que no existe da 404, no una lista vacía ni un formulario.
  await page.goto(`/empresas/${randomUUID()}/canales`);
  await expect(page.getByRole("heading", { name: "No encontramos eso", level: 1 })).toBeVisible();
});

test("da de alta un canal EVOLUTION_CLOUD por el formulario de credenciales", async ({ page }) => {
  // Desde la Task 6, WhatsApp/META_CLOUD tiene su alta guiada (comprueba contra Meta: no se hace sin Meta). El formulario de
  // credenciales sigue siendo el de los demás proveedores, y es el que se prueba acá: las credenciales tipeadas, el alta y que
  // ningún secreto vuelva. `ACCESS` hace de API key.
  const respuestas: string[] = [];
  page.on("response", async (r) => {
    if (r.request().method() === "POST") respuestas.push(await r.text().catch(() => ""));
  });

  await page.goto(URL_LISTA);
  await page.getByRole("link", { name: "Dar de alta un canal" }).click();
  await expect(page.getByRole("heading", { name: "Dar de alta un canal", level: 1 })).toBeVisible();
  try {
    // VENTANA PELIGROSA: las credenciales están tipeadas. Sin matchers de `expect`.
    await elegir(page, "Proveedor", "WhatsApp (Evolution Cloud)");
    await page.getByRole("textbox", { name: "Identificador", exact: true }).fill(IDENT_EVO);
    await page.getByLabel("URL base").locator("visible=true").fill("https://evolution.invalid");
    await page.getByLabel("API key").locator("visible=true").fill(ACCESS);
    await page.getByLabel("Instancia").locator("visible=true").fill(`inst-${SUFIJO}`);
    await page.getByRole("button", { name: "Dar de alta el canal" }).locator("visible=true").click();
    await page.waitForURL(new RegExp(`/empresas/${A.id}/canales\\?alta=1$`), { timeout: 15_000 });
    await page.getByRole("status").filter({ hasText: "Canal dado de alta" }).waitFor({ timeout: 10_000 });
    htmlTrasElAlta = await page.content();
  } finally {
    await page.goto("about:blank");
  }
  cuerposDelAlta = respuestas;

  const evoId = escalar(`SELECT id FROM canales WHERE tenant_id = '${A.id}' AND identificador = '${IDENT_EVO}';`);
  expect(evoId, "el canal quedó en la base, en la empresa A").toMatch(/^[0-9a-f-]{36}$/);
  expect(escalar(`SELECT proveedor || '/' || tipo FROM canales WHERE id = '${evoId}';`)).toBe("EVOLUTION_CLOUD/WHATSAPP");
  expect(escalar(`SELECT count(*) FROM canales WHERE credenciales_cifradas LIKE '%${ACCESS}%';`), "las credenciales están cifradas en la base").toBe("0");

  await page.goto(URL_LISTA);
  const nuevo = ficha(page, IDENT_EVO);
  await expect(nuevo).toHaveCount(1);
  await expect(nuevo).toContainText("De la empresa");
});

test("un canal META_CLOUD (creado por la API) aparece en la lista, con su verify token ya generado", async ({ page }) => {
  // Es el canal que renuevan y leen los tests siguientes: la consola ya no lo da de alta con credenciales a mano.
  canalId = await crearCanalMetaPorApi(A.id, { identificador: IDENT, externo: EXTERNO, accessToken: ACCESS, appSecret: APP });
  expect(escalar(`SELECT proveedor || '/' || tipo || '/' || identificador_externo FROM canales WHERE id = '${canalId}';`)).toBe(`META_CLOUD/WHATSAPP/${EXTERNO}`);
  await page.goto(URL_LISTA);
  const nuevo = ficha(page, IDENT);
  await expect(nuevo).toHaveCount(1);
  await expect(nuevo).toContainText(EXTERNO);
  await expect(nuevo).toContainText("De la empresa");
});

test("con WhatsApp/META_CLOUD el alta es la guiada: id de la cuenta, id del número y el token como contraseña", async ({ page }) => {
  await page.goto(`${URL_LISTA}/nuevo`);
  // WhatsApp y META_CLOUD son lo que viene elegido; no se envía nada a Meta.
  await expect(page.getByLabel("Tipo", { exact: true }).locator("visible=true")).toContainText("WhatsApp");
  await expect(page.getByLabel("Proveedor", { exact: true }).locator("visible=true")).toContainText("WhatsApp (Meta)");
  await expect(page.getByLabel("Id de la cuenta de WhatsApp (WABA)").locator("visible=true")).toHaveAttribute("name", "waba_id");
  await expect(page.getByLabel("Id del número").locator("visible=true")).toHaveAttribute("name", "phone_number_id");
  await expect(page.getByLabel("Token del negocio del cliente").locator("visible=true")).toHaveAttribute("type", "password");
  await expect(page.getByRole("button", { name: "Conectar el número" }).locator("visible=true")).toBeVisible();
  // Y ya no pide las credenciales a mano.
  await expect(page.getByLabel("App secret")).toHaveCount(0);
  // Con otro proveedor vuelve el formulario de credenciales.
  await elegir(page, "Proveedor", "WhatsApp (Evolution Cloud)");
  await expect(page.getByLabel("API key").locator("visible=true")).toBeVisible();
  await expect(page.getByLabel("Token del negocio del cliente")).toHaveCount(0);
});

test("un proveedor que no corresponde al tipo se rechaza", async ({ page }) => {
  await page.goto(`${URL_LISTA}/nuevo`);
  // EVOLUTION_BAILEYS nunca envía solo, y es lo único que la consola dice al respecto: se ve con ese proveedor y no con otro.
  await elegir(page, "Proveedor", "WhatsApp (Evolution)");
  await expect(page.getByText("nunca envía solo").locator("visible=true")).toBeVisible();
  let mensaje = "";
  try {
    await elegir(page, "Tipo", "SMS");
    await expect(page.getByText("nunca envía solo").locator("visible=true")).toHaveCount(0); // al cambiar de proveedor la nota se va
    await page.getByRole("textbox", { name: "Identificador", exact: true }).fill(`${IDENT}-mal`);
    await page.getByLabel("Account SID").locator("visible=true").fill("AC-e2e");
    await page.getByLabel("Auth token").locator("visible=true").fill(AJENO);
    await page.getByLabel("Número de origen").locator("visible=true").fill("+595981000000");
    // Un formulario viejo o alterado: el tipo cambia por debajo, sin que el formulario ajuste el proveedor.
    await page.evaluate(() => {
      (document.querySelector('input[name="tipo"]') as HTMLInputElement).value = "EMAIL";
    });
    await page.getByRole("button", { name: "Dar de alta el canal" }).locator("visible=true").click();
    const alerta = page.getByRole("alert").filter({ hasText: /\S/ }); // el anunciador de rutas de Next también es un alert, vacío
    await alerta.waitFor({ timeout: 10_000 });
    mensaje = await alerta.innerText();
  } finally {
    await page.goto("about:blank");
  }
  expect(mensaje).toBe("TWILIO_SMS no es un proveedor válido para un canal de tipo EMAIL.");
  expect(escalar(`SELECT count(*) FROM canales WHERE tenant_id = '${A.id}' AND identificador = '${IDENT}-mal';`)).toBe("0");
});

test("un canal que no es de Meta no ofrece un verify token que no tiene", async ({ page }) => {
  await page.goto(`${URL_LISTA}/nuevo`);
  try {
    await elegir(page, "Tipo", "SMS");
    await page.getByRole("textbox", { name: "Identificador", exact: true }).fill(IDENT_SMS);
    await page.getByLabel("Account SID").locator("visible=true").fill("AC-e2e");
    await page.getByLabel("Auth token").locator("visible=true").fill(AJENO);
    await page.getByLabel("Número de origen").locator("visible=true").fill("+595981000000");
    await page.getByRole("button", { name: "Dar de alta el canal" }).locator("visible=true").click();
    await page.waitForURL(new RegExp(`/empresas/${A.id}/canales\\?alta=1$`), { timeout: 15_000 });
    await page.getByRole("status").filter({ hasText: "Canal dado de alta" }).waitFor({ timeout: 10_000 });
  } finally {
    await page.goto("about:blank");
  }
  expect(escalar(`SELECT proveedor || '/' || coalesce(webhook_verify_token, 'sin-token') FROM canales WHERE tenant_id = '${A.id}' AND identificador = '${IDENT_SMS}';`)).toBe("TWILIO_SMS/sin-token");
  await page.goto(URL_LISTA);
  const sms = ficha(page, IDENT_SMS);
  await expect(sms).toHaveCount(1);
  await expect(sms.getByRole("button", { name: "Mostrar verify token" })).toHaveCount(0);
  await sms.getByText("Renovar credenciales").click();
  await expect(sms.getByLabel("Auth token")).toHaveAttribute("type", "password");
  await expect(sms.getByLabel("Account SID")).toHaveAttribute("type", "text");
});

test("renueva credenciales y la pantalla no muestra ningún secreto después", async ({ page }) => {
  await page.goto(URL_LISTA);
  const antes = huellaDeCredenciales(canalId);
  const hecha = ficha(page, IDENT);
  await hecha.getByText("Renovar credenciales").click();
  // Los secretos se escriben como contraseña (no se ven en pantalla ni los guarda el gestor del navegador); lo demás es texto.
  await expect(hecha.getByLabel("Access token")).toHaveAttribute("type", "password");
  await expect(hecha.getByLabel("App secret")).toHaveAttribute("type", "password");
  let aviso = "";
  let camposVacios = false;
  let cantidadDeCampos = 0;
  let html = "";
  try {
    await hecha.getByLabel("Access token").fill(ACCESS_NUEVO);
    await hecha.getByLabel("App secret").fill(APP_NUEVO);
    await hecha.getByRole("button", { name: "Guardar credenciales nuevas" }).click();
    const estado = hecha.getByRole("status").filter({ hasText: "Credenciales guardadas" });
    await estado.waitFor({ timeout: 10_000 });
    aviso = await estado.innerText();
    // La cuenta y el "todos vacíos" salen de la MISMA selección: un selector que no casa con nada da n = 0 y falla.
    const campos = await hecha
      .locator("input[name^='cred_']")
      .evaluateAll((els) => ({ n: els.length, vacios: els.every((el) => (el as HTMLInputElement).value === "") }));
    cantidadDeCampos = campos.n;
    camposVacios = campos.vacios;
    html = await page.content();
  } finally {
    await page.goto("about:blank");
  }
  expect(aviso, "204 sin cuerpo: no hay nada que repetir de lo mandado").toBe("Credenciales guardadas. La consola no las probó contra el proveedor.");
  // `every` sobre un array vacío es `true`: sin fijar CUÁNTOS campos esperaba, un selector que no casa con nada pasaría.
  expect(cantidadDeCampos, "los dos campos de credenciales de Meta estaban en el formulario").toBe(2);
  expect(camposVacios, "los campos quedan vacíos: no se rellenan con lo mandado").toBe(true);
  expect(contieneAlgunSecreto(html), "el HTML tras renovar no lleva ningún secreto").toBe(false);
  expect(huellaDeCredenciales(canalId) !== antes, "las credenciales cifradas cambiaron de verdad").toBe(true);
});

test("renovar credenciales de un canal de OTRA empresa da 404 y no toca nada", async ({ page }) => {
  const canalDeB = escalar(`SELECT id FROM canales WHERE tenant_id = '${B.id}';`);
  expect(canalDeB).toMatch(/^[0-9a-f-]{36}$/);
  const antesB = huellaDeCredenciales(canalDeB);
  await page.goto(URL_LISTA);
  const hecha = ficha(page, IDENT);
  await hecha.getByText("Renovar credenciales").click();
  let mensaje = "";
  try {
    // Un formulario alterado: la empresa es la A pero el canal es el de la B.
    await hecha.locator("details input[name='canal_id']").evaluate((el, id) => ((el as HTMLInputElement).value = id), canalDeB);
    await hecha.getByLabel("Access token").fill(AJENO);
    await hecha.getByLabel("App secret").fill(AJENO);
    await hecha.getByRole("button", { name: "Guardar credenciales nuevas" }).click();
    const alerta = hecha.getByRole("alert");
    await alerta.waitFor({ timeout: 10_000 });
    mensaje = await alerta.innerText();
  } finally {
    await page.goto("about:blank");
  }
  expect(mensaje, "404 con mensaje propio: ni 403 ni confirmar que existe en otra empresa").toBe("Ese canal ya no existe en esta empresa.");
  expect(huellaDeCredenciales(canalDeB) === antesB, "las credenciales de la otra empresa no cambiaron").toBe(true);
});

test("el verify token se muestra sólo cuando se lo pide explícitamente", async ({ page }) => {
  verifyTokenDeLaBase = escalar(`SELECT webhook_verify_token FROM canales WHERE id = '${canalId}';`);
  expect(verifyTokenDeLaBase.length > 20, "la API generó un verify token para el canal META_CLOUD").toBe(true);

  // Abrir la pantalla NO lo pide: ni se ve, ni queda una fila de auditoría.
  const lecturasAntes = verificaciones();
  await page.goto(URL_LISTA);
  await expect(ficha(page, IDENT)).toHaveCount(1);
  await expect(page.getByLabel("Verify token")).toHaveCount(0);
  expect((await page.content()).includes(verifyTokenDeLaBase), "no está en el HTML al abrir").toBe(false);
  expect(verificaciones(), "abrir la pantalla no es una lectura auditada").toBe(lecturasAntes);

  let mostrado = "";
  let leidos = 0;
  try {
    // VENTANA PELIGROSA (el valor a la vista). NO se espera sobre el `<code>` que lo contiene: si resuelve OCULTO
    // (con `cacheComponents` Next deja pantallas viejas escondidas en el DOM), el call log de `waitFor` imprime el
    // elemento con su texto (probado: 45 de 69 caracteres del token, en terminal y en error-context.md). Y
    // `visible=true` solo NO alcanza como regla: protege de casar con el nodo oculto, pero si el elemento visible
    // todavía no apareció, el log de la espera igual nombra lo que resolvió. La regla es no esperar sobre él.
    // Se espera la señal que NO lo contiene (el botón «Ocultar», que sólo existe con el token a la vista) y el valor
    // se lee con `page.evaluate`, que no tiene call log de resolución de locator.
    await ficha(page, IDENT).getByRole("button", { name: "Mostrar verify token" }).click();
    const ocultar = ficha(page, IDENT).getByRole("button", { name: "Ocultar" }).locator("visible=true");
    await ocultar.waitFor({ timeout: 10_000 });
    const visibles = await page.evaluate(() =>
      [...document.querySelectorAll('code[aria-label="Verify token"]')].filter((el) => el.checkVisibility()).map((el) => (el.textContent ?? "").trim()),
    );
    leidos = visibles.length;
    mostrado = visibles[0] ?? "";
    await ocultar.click();
    await ficha(page, IDENT).getByRole("button", { name: "Mostrar verify token" }).waitFor({ timeout: 5_000 });
  } finally {
    await page.goto("about:blank");
  }
  expect(leidos, "había exactamente UN verify token a la vista").toBe(1);
  expect(mostrado === verifyTokenDeLaBase, "es el verify token de ese canal").toBe(true);
  expect(verificaciones(), "cada lectura deja UNA fila de auditoría").toBe(lecturasAntes + 1);

  // Recargar vuelve a esconderlo, y recargar no es otra lectura.
  await page.goto(URL_LISTA);
  await expect(page.getByLabel("Verify token")).toHaveCount(0);
  expect((await page.content()).includes(verifyTokenDeLaBase)).toBe(false);
  expect(verificaciones()).toBe(lecturasAntes + 1);
});

test("el alta por el formulario no devuelve ninguna credencial, y la lista con el alta reciente no lleva el verify token", async ({ page }) => {
  // (1) El alta Evolution (hecha en el primer test): ni su pantalla ni ninguna respuesta de la acción llevan la credencial tipeada.
  expect(htmlTrasElAlta.includes(IDENT_EVO), "la página tras el alta es la de canales (la prueba no es vacía)").toBe(true);
  expect(cuerposDelAlta.length > 0, "se capturó la respuesta de la acción del alta").toBe(true);
  expect(contieneAlgunSecreto(htmlTrasElAlta) || cuerposDelAlta.some(contieneAlgunSecreto), "el alta no devuelve la credencial").toBe(false);

  // (2) El canal META (con verify token real) ya existe: la lista tras un alta (`?alta=1`) lo ofrece detrás del botón y no lo trae.
  expect(verifyTokenDeLaBase.length > 20, "hay un verify token real contra el que comparar").toBe(true);
  const cola = verifyTokenDeLaBase.slice(-8);
  const servido = await (await page.request.get(`${URL_LISTA}?alta=1`)).text();
  await page.goto(`${URL_LISTA}?alta=1`);
  const hidratado = await page.content();
  await expect(ficha(page, IDENT).getByRole("button", { name: "Mostrar verify token" })).toBeVisible();
  for (const [nombre, html] of [["servido", servido], ["hidratado", hidratado]] as const) {
    expect(html.includes(IDENT), `${nombre}: es la lista con el canal META (la prueba no es vacía)`).toBe(true);
    expect(html.includes(verifyTokenDeLaBase), `${nombre}: ni el verify token`).toBe(false);
    expect(html.includes(cola), `${nombre}: ni su cola`).toBe(false);
  }
});

test("ningún secreto aparece en el HTML de la página", async ({ page }) => {
  // El HTML servido, tal cual lo recibe un navegador (SSR + payload RSC), y el DOM ya hidratado.
  // No lo que se ve: un campo oculto, un `data-` o el payload pasan una inspección visual.
  // Cada ruta con una marca que SÓLO está en esa pantalla. "Canales" no sirve: es del riel y sale en toda pantalla
  // del grupo, el 404 incluido; un barrido sobre la página equivocada parece probar algo y no prueba nada.
  const barrido = [
    { ruta: URL_LISTA, marca: IDENT, que: "la lista trae el canal de la prueba" },
    { ruta: `${URL_LISTA}/nuevo`, marca: 'name="access_token"', que: "el alta guiada trae el campo del token" },
    { ruta: `${URL_LISTA}?alta=1`, marca: "Canal dado de alta", que: "el aviso del alta" },
  ];
  for (const { ruta, marca, que } of barrido) {
    const servido = await (await page.request.get(ruta)).text();
    expect(servido.includes(marca), `${ruta}: es la pantalla de verdad (${que})`).toBe(true);
    await page.goto(ruta);
    await expect(page.getByRole("heading", { level: 1 }).locator("visible=true")).toHaveCount(1);
    const dom = await page.content();
    expect(dom.includes(marca), `${ruta}: hidratada también es la de verdad`).toBe(true);
    for (const [nombre, html] of [["servido", servido], ["hidratado", dom]] as const) {
      expect(contieneAlgunSecreto(html), `${ruta} (${nombre}): ninguna credencial`).toBe(false);
      expect(html.includes(verifyTokenDeLaBase), `${ruta} (${nombre}): ni el verify token`).toBe(false);
    }
  }
});
