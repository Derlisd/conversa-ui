import { defineConfig } from "vitest/config";

/**
 * Vitest corre SÓLO los tests de `lib/`, `app/` (acciones puras) y `componentes/` (render a string). El `include` por defecto de vitest
 * (`**\/*.{test,spec}.?(c|m)[jt]s?(x)`) también levanta `e2e/*.spec.ts`, que son
 * specs de Playwright: fuera de su runner fallan al importar `@playwright/test`
 * y el rojo no dice nada sobre el código. Las dos suites son distintas y se
 * corren distinto: `pnpm test` (vitest, unitarios) y `pnpm exec playwright test`
 * (navegador de verdad).
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": new URL(".", import.meta.url).pathname,
      /*
       * `lib/sesion.ts` y `lib/api.ts` importan `server-only`, que no es un
       * paquete instalado: Next lo resuelve en el build a su propia copia
       * (`next/dist/compiled/server-only`), y lo hace a propósito con dos
       * destinos distintos — en una capa de servidor resuelve a un archivo
       * vacío, y en una de cliente a uno que lanza. Vitest no es Next y no
       * tiene ese alias, así que acá se apunta a la copia vacía: los
       * unitarios SON código de servidor. El que prueba de verdad que el
       * import hace su trabajo es el build (`pnpm build`), no un unitario.
       */
      "server-only": "next/dist/compiled/server-only/empty.js",
    },
  },
  test: {
    include: ["lib/**/*.test.ts", "app/**/*.test.{ts,tsx}", "componentes/**/*.test.{ts,tsx}", "components/**/*.test.{ts,tsx}"],
    environment: "node",
    // jest-dom, limpieza del DOM y los stubs que Radix pide a jsdom. Los tests del kit eligen jsdom con el docblock.
    setupFiles: ["./components/ui/test-setup.ts"],
  },
});
