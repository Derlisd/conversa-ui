import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // `pnpm captura` construye en OTRO directorio (NEXT_DIST_DIR=.next-captura) para no pisar el `.next` de
  // `next dev`: un build de producción encima dejaba al dev server siguiente FRÍO, y un dev frío compila bajo
  // demanda y pierde contra el timeout de `expect` (ver `playwright.config.ts`). Sin la variable, el valor por defecto.
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
