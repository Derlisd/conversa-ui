import { Skeleton } from "./skeleton";
import { cn } from "./cn";

/** Contenedor común: anuncia la carga a lectores de pantalla. */
function Cargando({ children, className, oculto, apagado }: { children: React.ReactNode; className?: string; oculto?: boolean; apagado?: boolean }) {
  // `oculto`: reserva el lugar sin mostrar nada (cargas cortas, sin parpadeo).
  if (oculto) return <div aria-hidden className={cn("invisible", className)}>{children}</div>;
  // `apagado`: la carga falló y otro lugar muestra el error; la forma queda quieta y no anuncia «Cargando».
  if (apagado) return <div aria-hidden data-apagado="" className={cn("opacity-50 [&_[data-slot=skeleton]]:animate-none", className)}>{children}</div>;
  return (
    <div role="status" aria-busy="true" aria-label={"Cargando…"} className={className}>
      {children}
    </div>
  );
}

export function EsqueletoTabla({ columnas, filas = 8, className, oculto }: { columnas: number; filas?: number; className?: string; oculto?: boolean }) {
  const celdas = Array.from({ length: columnas });
  return (
    <Cargando oculto={oculto} className={cn("divide-y divide-line", className)}>
      <div className="flex h-9 items-center gap-4 px-3">
        {celdas.map((_, i) => <Skeleton key={i} className="h-3 flex-1 opacity-60" />)}
      </div>
      {Array.from({ length: filas }, (_, f) => (
        <div key={f} data-fila className="flex h-11 items-center gap-4 px-3">
          {celdas.map((_, i) => <Skeleton key={i} className={cn("h-3.5 flex-1", i === 0 && "max-w-24")} />)}
        </div>
      ))}
    </Cargando>
  );
}

export function EsqueletoTarjetas({ n = 4, className, oculto, apagado }: { n?: number; className?: string; oculto?: boolean; apagado?: boolean }) {
  return (
    <Cargando oculto={oculto} apagado={apagado} className={cn("grid grid-cols-[repeat(auto-fill,minmax(min(100%,11rem),1fr))] gap-3", className)}>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="rounded-2xl border border-line bg-surface px-4 py-2.5">
          <Skeleton className="h-2.5 w-20" />
          <Skeleton className="mt-3 h-6 w-28" />
        </div>
      ))}
    </Cargando>
  );
}

export function EsqueletoFormulario({ campos = 4, className, oculto }: { campos?: number; className?: string; oculto?: boolean }) {
  return (
    <Cargando oculto={oculto} className={cn("grid grid-cols-[repeat(auto-fill,minmax(min(100%,14rem),1fr))] items-end gap-4", className)}>
      {Array.from({ length: campos }, (_, i) => (
        <div key={i}>
          <Skeleton className="h-3 w-24" />
          <Skeleton className="mt-2 h-9 w-full" />
        </div>
      ))}
    </Cargando>
  );
}
