import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // `pnpm captura` construye en OTRO directorio (NEXT_DIST_DIR=.next-captura) para no pisar el `.next` de
  // `next dev`: un build de producción encima dejaba al dev server siguiente FRÍO, y un dev frío compila bajo
  // demanda y pierde contra el timeout de `expect` (ver `playwright.config.ts`). Sin la variable, el valor por defecto.
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  /* config options here */
  // Imagen de producción autocontenida (ver Dockerfile): `.next/standalone` trae solo lo que el servidor necesita.
  output: "standalone",
  cacheComponents: true,
  // Los materiales del bot (PDF de hasta 10 MB) viajan por una acción, que por defecto corta en 1 MB.
  // El proxy corta el cuerpo de un pedido a los 10 MB y los adjuntos de la bandeja llegan a 16.
  experimental: { proxyClientMaxBodySize: "17mb", serverActions: { bodySizeLimit: "11mb" } },
  partialPrefetching: true,
  // Quién puede enmarcar la app. `/copiloto` NO se declara acá: `headers()` se congela en el build, y su `frame-ancestors` depende del
  // `CHATWOOT_ORIGEN` del entorno en marcha, así que lo pone `proxy.ts` en cada pedido.
  async headers() {
    return [{ source: "/((?!copiloto).*)", headers: [{ key: "Content-Security-Policy", value: "frame-ancestors 'self'" }] }];
  },
};

export default nextConfig;
