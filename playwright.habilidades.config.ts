import { defineConfig, devices } from "@playwright/test";

/**
 * Las habilidades del bot contra una API de mentira (`e2e/api-falsa-bot.ts`):
 *   HABILIDADES_API_FALSA=1 npx playwright test -c playwright.habilidades.config.ts
 * Levanta su propio `next dev --webpack` en el 3021 apuntando a la API falsa (3198).
 */
const PUERTO = 3021;
export default defineConfig({
  testDir: "./e2e",
  testMatch: /panel-habilidades\.spec\.ts/,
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
    env: { API_URL: "http://127.0.0.1:3198/api/v1", HABILIDADES_API_FALSA: "1", NEXT_TELEMETRY_DISABLED: "1" },
  },
});
