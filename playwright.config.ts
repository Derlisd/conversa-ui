import { defineConfig, devices } from "@playwright/test";

// El proceso de Playwright no es Next: no lee `.env.local` solo. Las
// credenciales del operador de prueba (E2E_OPERADOR_*) salen de ahí, y nunca se
// copian a un archivo versionado. Lo que ya esté en el entorno gana.
try {
  process.loadEnvFile(".env.local");
} catch {
  // Sin .env.local: el global-setup avisa qué falta.
}

const BASE_URL = process.env.CONSOLA_URL ?? "http://localhost:3000";

export default defineConfig({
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
