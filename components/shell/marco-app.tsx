import type { ReactNode } from "react";
import { cn } from "@/components/ui";

/** La marca: la «N» de Novasis Conecta en un cuadrado del color de la marca. */
function Marca() {
  return (
    <div className="flex items-center gap-2.5">
      <span aria-hidden className="grid size-8 place-items-center rounded-lg bg-primary font-display text-base font-semibold text-primary-foreground">
        N
      </span>
      <span className="font-display whitespace-nowrap text-[15px] font-semibold tracking-tight text-ink">Novasis Conecta</span>
    </div>
  );
}

interface Props {
  /** Qué área es («Panel de tu empresa», «Consola del operador»): va en el encabezado. */
  area: string;
  /** La navegación (`<Navegacion>` dentro de su Suspense): barra lateral en pantallas anchas, tira arriba en las angostas. */
  navegacion: ReactNode;
  /** Lo que va a la derecha del encabezado (ej. el botón «Salir»). */
  acciones?: ReactNode;
  children: ReactNode;
  /** Clase del `<main>` para pantallas todavía sin migrar al kit. */
  claseLienzo?: string;
}

/**
 * El marco de la aplicación, en el estilo del shell del ERP: barra lateral con la marca y las secciones, encabezado arriba y
 * el contenido en `<main>`. Es un componente de servidor: no sabe la ruta (eso lo trae la navegación) ni la sesión (eso lo
 * decide el layout que lo usa). Los `@media` de viewport quedan reservados para este marco; las pantallas se acomodan por contenedor.
 */
export function MarcoApp({ area, navegacion, acciones, children, claseLienzo }: Props) {
  return (
    <div className="grid min-h-dvh grid-cols-1 grid-rows-[auto_auto_1fr] bg-canvas md:grid-cols-[14rem_minmax(0,1fr)] md:grid-rows-[auto_1fr]">
      <header className="order-1 flex h-14 items-center justify-between gap-3 border-b border-line bg-surface px-4 md:col-start-2 md:row-start-1 md:px-6">
        <div className="shrink-0 md:hidden">
          <Marca />
        </div>
        <p className="min-w-0 flex-1 truncate font-mono text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase md:flex-none">{area}</p>
        {acciones && <div className="flex items-center gap-2">{acciones}</div>}
      </header>
      <aside className="order-2 flex flex-col border-b border-line bg-surface md:col-start-1 md:row-span-2 md:row-start-1 md:sticky md:top-0 md:h-dvh md:self-start md:border-r md:border-b-0">
        <div className="hidden h-14 items-center border-b border-line px-5 md:flex">
          <Marca />
        </div>
        {navegacion}
      </aside>
      <main className={cn("order-3 mx-auto w-full max-w-[var(--max)] min-w-0 px-4 py-6 md:col-start-2 md:row-start-2 md:px-6", claseLienzo)}>{children}</main>
    </div>
  );
}
