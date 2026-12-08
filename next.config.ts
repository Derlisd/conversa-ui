import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // `pnpm captura` construye en OTRO directorio (NEXT_DIST_DIR=.next-captura) para no pisar el `.next` de
  // `next dev`: un build de producción encima dejaba al dev server siguiente FRÍO, y un dev frío compila bajo
  // demanda y pierde contra el timeout de `expect` (ver `playwright.config.ts`). Sin la variable, el valor por defecto.
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Quién puede enmarcar la app. `/copiloto` es el iframe de la Dashboard App de Chatwoot (su origen sale de `CHATWOOT_ORIGEN`); el resto
  // de la app no se enmarca en ningún sitio ajeno.
  async headers() {
    const chatwoot = process.env.CHATWOOT_ORIGEN ?? process.env.NEXT_PUBLIC_CHATWOOT_ORIGEN;
    return [
      { source: "/copiloto/:path*", headers: [{ key: "Content-Security-Policy", value: `frame-ancestors 'self'${chatwoot ? ` ${chatwoot}` : ""}` }] },
      { source: "/((?!copiloto).*)", headers: [{ key: "Content-Security-Policy", value: "frame-ancestors 'self'" }] },
    ];
  },
};

export default nextConfig;
