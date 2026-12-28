import type { ReactNode } from "react";

/** Las dos páginas que ve cualquiera, sin cuenta: la dirección se pone en Meta y se manda por el chat. */
export function MarcoPublico({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-6 px-4 py-10 sm:py-16">
      <p className="font-display text-sm font-semibold text-muted-foreground">Novasis Conecta</p>
      <h1 className="font-display text-2xl leading-tight font-semibold text-balance text-ink">{titulo}</h1>
      <div className="flex flex-col gap-6 text-base leading-relaxed text-ink">{children}</div>
    </main>
  );
}
