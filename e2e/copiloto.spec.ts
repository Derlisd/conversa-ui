import { createServer, type Server } from "node:http";
import { expect, test, type Page } from "@playwright/test";

/**
 * `/copiloto` dentro de un iframe, como lo abre la Dashboard App de Chatwoot. La «página de Chatwoot» es una página de prueba servida
 * con `page.route` en el origen `CHATWOOT_ORIGEN` (http://localhost:3999, ver `.env.local`): contesta `fetch-info` con el `appContext`.
 * La API de Conecta se intercepta en el navegador (`/copiloto/api/*`): sin datos reales de ninguna empresa. La sesión es la del ADMIN de
 * prueba (`e2e/.auth/admin.json`).
 */
test.use({ storageState: "e2e/.auth/admin.json" });

const ORIGEN_CHATWOOT = "http://localhost:3999";
const CAPTURA = "/tmp/claude-1000/s/423689824597/scratchpad";
const USO = "11111111-1111-4111-8111-111111111111";

const CONTEXTO = {
  conecta: { resumenes: [{ fin: "2026-12-01T10:00:00Z", resumen: "Pidió presupuesto de pintura para la obra", intencion: "COMPRA", resultado: "PENDIENTE" }] },
  erp: {
    cliente: { id: "c1", nombre: "Ferretería E2E", ruc_enmascarado: "8000***-1", vendedor: "Luis", ultima_compra: "2026-11-20", saldo: { saldo_pendiente: 1500000, limite_credito: 5000000, moneda: "PYG" } },
    lead: null,
    pedidos: [{ codigo: "P-100", fecha: "2026-11-20", estado: "ENTREGADO", total: 250000, moneda: "PYG" }],
    oportunidades: [{ titulo: "Obra norte", etapa: "Negociación", valor: 900000 }],
    ficha_path: "/crm/clientes/c1",
  },
  aviso: null,
  saldo_visible: true,
  ficha_url: "https://erp.example.com/crm/clientes/c1",
};

/**
 * La «página de Chatwoot»: un servidor local de verdad en el origen `CHATWOOT_ORIGEN` (con `page.route` Chrome la trata como pública y le
 * bloquea el iframe hacia localhost). Su script contesta `fetch-info` con el `appContext`. El iframe es alto a propósito: el distintivo del modo dev de Next queda abajo y no tapa los botones.
 */
let chatwoot: Server;
test.beforeAll(async () => {
  chatwoot = createServer((req, res) => {
    const base = process.env.CONSOLA_URL ?? "http://localhost:3000";
    res.setHeader("Content-Type", "text/html");
    res.end(`<!doctype html><body><iframe id="app" src="${base}/copiloto" style="width:420px;height:1400px;border:0"></iframe>
<script>
  window.addEventListener('message', (ev) => {
    if (ev.data === 'chatwoot-dashboard-app:fetch-info') {
      document.getElementById('app').contentWindow.postMessage(JSON.stringify({ event: 'appContext', data: { conversation: { id: 77, account_id: 5 }, currentAgent: { id: 9, name: 'Ana' } } }), '*');
    }
  });
</script></body>`);
  });
  await new Promise<void>((ok) => chatwoot.listen(Number(new URL(ORIGEN_CHATWOOT).port), "127.0.0.1", ok));
});
test.afterAll(() => new Promise((ok) => chatwoot.close(ok)));

async function abrirDentroDeChatwoot(page: Page) {
  await page.setViewportSize({ width: 500, height: 1450 });
  await page.goto(`${ORIGEN_CHATWOOT}/host.html`);
  return page.frameLocator("#app");
}

async function mockApi(page: Page, contexto: unknown = CONTEXTO, estadoContexto = 200) {
  await page.route("**/copiloto/api/contexto*", (r) => r.fulfill({ status: estadoContexto, json: contexto }));
  await page.route("**/copiloto/api/sugerencia", (r) => r.fulfill({ json: { uso_id: USO, texto: "Hola, el total del pedido es 250.000 Gs. ¿Te lo mandamos?", no_verificados: ["250.000"] } }));
  await page.route("**/copiloto/api/accion", (r) => r.fulfill({ status: 204 }));
  await page.route("**/copiloto/api/enviar", (r) => r.fulfill({ json: { mensaje_id: "m1" } }));
}

test("dentro del iframe muestra el contexto, genera la sugerencia y la copia", async ({ page }) => {
  await mockApi(page);
  const app = await abrirDentroDeChatwoot(page);
  await expect(app.getByText("Ferretería E2E")).toBeVisible();
  await expect(app.getByText(/Saldo pendiente: 1\.500\.000 PYG/)).toBeVisible();
  await expect(app.getByText(/P-100/)).toBeVisible();
  await expect(app.getByText("Pidió presupuesto de pintura para la obra")).toBeVisible();
  await expect(app.getByRole("link", { name: "Abrir ficha en Novasis" })).toBeVisible();

  await app.getByRole("textbox", { name: /Indicación/ }).fill("ofrecé delivery");
  const solicitud = page.waitForRequest("**/copiloto/api/sugerencia");
  await app.getByRole("button", { name: "Sugerir respuesta" }).click();
  expect((await solicitud).postDataJSON()).toEqual({ cuenta: 5, cw_id: 77, agente: 9, indicacion: "ofrecé delivery" });
  await expect(app.getByRole("textbox", { name: "Respuesta sugerida" })).toHaveValue(/total del pedido es 250\.000/);
  await expect(app.getByText("no verificado")).toBeVisible();
  await expect(app.getByRole("button", { name: /Insertar/ })).toHaveCount(0);

  const accion = page.waitForRequest("**/copiloto/api/accion");
  await app.getByRole("button", { name: "Copiar" }).click();
  await expect(app.getByText("Copiado. Pegalo en la respuesta.")).toBeVisible();
  await accion;
  await page.screenshot({ path: `${CAPTURA}/crm1-ui-copiloto.png`, fullPage: true });
});

test("Enviar pide confirmación antes de mandar", async ({ page }) => {
  await mockApi(page);
  const app = await abrirDentroDeChatwoot(page);
  await app.getByRole("button", { name: "Sugerir respuesta" }).click();
  await app.getByRole("button", { name: "Enviar" }).click();
  await expect(app.getByText("¿Enviar este mensaje al cliente?")).toBeVisible();
  const envio = page.waitForRequest("**/copiloto/api/enviar");
  await app.getByRole("button", { name: "Sí, enviar" }).click();
  expect((await envio).postDataJSON()).toMatchObject({ cuenta: 5, cw_id: 77, agente: 9, uso_id: USO });
  await expect(app.getByText("Mensaje enviado al cliente.")).toBeVisible();
});

test("sin acceso (404) muestra el texto de acceso", async ({ page }) => {
  await mockApi(page, {}, 404);
  const app = await abrirDentroDeChatwoot(page);
  await expect(app.getByText("Para usar el copiloto, pedile a un administrador que te dé acceso en Novasis Conecta.")).toBeVisible();
});

test("sin sesión muestra el plan B con el botón Entrar, sin redirigir", async ({ browser, baseURL }) => {
  const contexto = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  try {
    const page = await contexto.newPage();
    await page.goto(`${baseURL}/copiloto`);
    await expect(page).toHaveURL(/\/copiloto$/);
    await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
  } finally {
    await contexto.close();
  }
});

test("la página sólo se deja enmarcar por Chatwoot (frame-ancestors)", async ({ request, baseURL }) => {
  const r = await request.get(`${baseURL}/copiloto`);
  expect(r.headers()["content-security-policy"]).toContain(`frame-ancestors 'self' ${ORIGEN_CHATWOOT}`);
  const otra = await request.get(`${baseURL}/entrar`);
  expect(otra.headers()["content-security-policy"]).toBe("frame-ancestors 'self'");
});
