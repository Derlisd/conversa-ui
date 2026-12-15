import { defineConfig, devices } from "@playwright/test";

/**
 * La pantalla de costos contra una API de mentira (`e2e/api-falsa-costos.ts`), sin sesión real ni base de datos:
 *   COSTOS_API_FALSA=1 npx playwright test -c playwright.costos.config.ts
 * Levanta su propio `next dev --webpack` (Turbopack no resuelve un node_modules enlazado desde otro directorio) en el 3020 apuntando a la API falsa (3199). El spec `e2e/panel-costos.spec.ts` solo corre con
 * esta configuración; con la suite normal se saltea.
 */
const PUERTO = 3020;
export default defineConfig({
  testDir: "./e2e",
  testMatch: /(panel-costos|consola-costos)\.spec\.ts/,
  expect: { timeout: 20_000 },
  timeout: 90_000,
  workers: 1,
  reporter: "line",
  use: { baseURL: `http://localhost:${PUERTO}` },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npx next dev --webpack -p ${PUERTO}`,
    url: `http://localhost:${PUERTO}/entrar`,
    reuseExistingServer: true,
    timeout: 180_000,
    env: { API_URL: "http://127.0.0.1:3199/api/v1", COSTOS_API_FALSA: "1", NEXT_TELEMETRY_DISABLED: "1" },
  },
});
