/**
 * Quién puede enmarcar `/copiloto` (el iframe de la Dashboard App de Chatwoot). Se calcula en CADA pedido desde el entorno del proceso
 * (`CHATWOOT_ORIGEN`), no al construir: `headers()` de `next.config` se congela en `routes-manifest.json` durante `pnpm build`.
 * Sin lib de servidor: lo usa `proxy.ts`.
 */
export function origenChatwoot(env: Record<string, string | undefined> = process.env): string | null {
  const crudo = (env.CHATWOOT_ORIGEN ?? env.NEXT_PUBLIC_CHATWOOT_ORIGEN ?? "").trim();
  if (!crudo) return null;
  try {
    const url = new URL(crudo);
    return url.protocol === "http:" || url.protocol === "https:" ? url.origin : null;
  } catch {
    return null;
  }
}

export function cspCopiloto(env: Record<string, string | undefined> = process.env): string {
  const origen = origenChatwoot(env);
  return `frame-ancestors 'self'${origen ? ` ${origen}` : ""}`;
}
