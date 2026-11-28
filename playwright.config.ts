import { defineConfig, devices } from "@playwright/test";

// El proceso de Playwright no es Next: no lee `.env.local` solo. Las
// credenciales del operador de prueba (E2E_OPERADOR_*) salen de ahí, y nunca se
// copian a un archivo versionado. Lo que ya esté en el entorno gana.
try {
  process.loadEnvFile(".env.local");
} catch {
  // Sin .env.local: el global-setup avisa qué falta.
}

// Segunda capa (nunca la defensa): apaga el snapshot ARIA genérico que Playwright escribe en
// `test-results/.../error-context.md` al fallar un test. NO apaga el que adjunta un matcher de locator
// al fallar: de ése se protege `e2e/empresas.spec.ts` no teniendo matchers mientras el secreto está en pantalla.
process.env.PLAYWRIGHT_NO_COPY_PROMPT ??= "1";

const BASE_URL = process.env.CONSOLA_URL ?? "http://localhost:3000";

export default defineConfig({
  // 15 s y no los 5 s por defecto: contra `next dev`, la PRIMERA visita a cada ruta la compila bajo demanda, y con el
  // servidor frío (arranque nuevo, o `.next` recién pisado) esa compilación tarda más de 5 s y vuelve rojo a un test que
  // no tiene nada roto (medido: un redirect que siempre llega, y `hoy.spec` "techo al 86%"). NO bajarlo por "los tests
  // son lentos": ningún test de esta suite afirma sobre latencia; si hay que apretarlo, se calienta el servidor, no el timeout.
  expect: { timeout: 15_000 },
  testDir: "./e2e",
  reporter: "line",
  // Entra UNA vez (POST /auth/login tiene throttle de 10 por minuto): ver
  // e2e/global-setup.ts. Sólo e2e/entrar.spec.ts entra de verdad.
  // NO cachear ese login entre corridas: la aserción de D-C de e2e/sesion.spec.ts
  // dejaría de morder (ver el encabezado de global-setup.ts).
  globalSetup: "./e2e/global-setup.ts",
  use: { baseURL: BASE_URL, storageState: "e2e/.auth/operador.json" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "pnpm dev",
    url: BASE_URL,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
