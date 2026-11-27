import { defineConfig } from "vitest/config";

/**
 * Vitest corre SÓLO los tests de `lib/`. El `include` por defecto de vitest
 * (`**\/*.{test,spec}.?(c|m)[jt]s?(x)`) también levanta `e2e/*.spec.ts`, que son
 * specs de Playwright: fuera de su runner fallan al importar `@playwright/test`
 * y el rojo no dice nada sobre el código. Las dos suites son distintas y se
 * corren distinto: `pnpm test` (vitest, unitarios) y `pnpm exec playwright test`
 * (navegador de verdad).
 */
export default defineConfig({
  test: {
    include: ["lib/**/*.test.ts"],
    environment: "node",
  },
});
