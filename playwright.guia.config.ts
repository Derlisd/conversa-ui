import { defineConfig, devices } from "@playwright/test";

/**
 * La guía de venta contra una API de mentira (`e2e/api-falsa-guia.ts`):
 *   GUIA_API_FALSA=1 npx playwright test -c playwright.guia.config.ts
 * Levanta su propio `next dev --webpack` en el 3471 apuntando a la API falsa (3472).
 */
const PUERTO = 3471;
export default defineConfig({
  testDir: "./e2e",
  testMatch: /panel-guia\.spec\.ts/,
  expect: { timeout: 30_000 },
  timeout: 120_000,
  workers: 1,
  reporter: "line",
  use: { baseURL: `http://localhost:${PUERTO}` },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npx next dev --webpack -p ${PUERTO}`,
    url: `http://localhost:${PUERTO}/entrar`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: { API_URL: "http://127.0.0.1:3472/api/v1", GUIA_API_FALSA: "1", NEXT_TELEMETRY_DISABLED: "1" },
  },
});
