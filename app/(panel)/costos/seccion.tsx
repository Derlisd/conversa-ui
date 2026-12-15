import type { ReactNode } from "react";

/** Una sección de la pantalla: tarjeta con título (h2) y, opcional, una línea que explica qué se ve. */
export function Seccion({ id, titulo, ayuda, children }: { id: string; titulo: string; ayuda?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={`${id}-t`} id={id} className="flex scroll-mt-4 flex-col gap-3 rounded-2xl border border-line bg-surface p-4 @container sm:p-5">
      <div>
        <h2 id={`${id}-t`} className="font-display text-base font-semibold text-ink">
          {titulo}
        </h2>
        {ayuda ? <p className="mt-0.5 text-sm text-muted-foreground">{ayuda}</p> : null}
      </div>
      {children}
    </section>
  );
}

/** Tabla que en pantallas angostas se desplaza de costado sin romper la página; con foco de teclado para poder recorrerla. */
export function TablaScroll({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div role="region" aria-label={etiqueta} tabIndex={0} className="overflow-x-auto rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
      <table className="w-full min-w-[34rem] border-collapse text-sm">{children}</table>
    </div>
  );
}

export const TH = "border-b border-line px-2 py-2 text-left text-xs font-medium text-muted-foreground";
export const TD = "border-b border-line/60 px-2 py-2 align-top text-ink";
