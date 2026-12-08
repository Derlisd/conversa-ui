import Link from "next/link";
import { CircleCheck } from "lucide-react";
import { Button, cn } from "@/components/ui";
import type { Alerta, GrupoAlertas } from "@/lib/alertas";
import { formatearFecha } from "@/lib/formato";

/** Una alerta con su botón. Sin botón no hay alerta (§5: nada de avisos que sólo informan). */
export function AlertaItem({ alerta, fuerte }: { alerta: Alerta; fuerte: boolean }) {
  const alta = alerta.severidad === "alta";
  return (
    <li
      data-severidad={alerta.severidad}
      className="grid grid-cols-[3px_1fr_auto] items-center gap-x-4 overflow-hidden rounded-xl border border-line bg-surface @max-[34rem]:grid-cols-[3px_1fr]"
    >
      <div className={cn("self-stretch", alta ? "bg-bad" : "bg-warn")} aria-hidden="true" />
      <div className="py-3">
        <p className="m-0 text-[14.5px] font-semibold text-ink">
          {/* Visible sólo para lector de pantalla: el color de la franja no puede ser el único aviso. */}
          <span className="sr-only">{alta ? "Urgente: " : "Atención: "}</span>
          {alerta.titulo}
        </p>
        <p className="mt-0.5 text-[13px] text-muted-foreground">{alerta.detalle}</p>
        {alerta.desde !== null && (
          <p className="mt-0.5 font-mono text-xs text-muted-foreground">
            {alerta.desdeRotulo ?? "Desde el"} {formatearFecha(alerta.desde)}
          </p>
        )}
      </div>
      <div className="pr-4 @max-[34rem]:col-start-2 @max-[34rem]:pr-0 @max-[34rem]:pb-3">
        <Button asChild size="sm" variant={fuerte ? "default" : "outline"}>
          <Link href={alerta.accion.href}>{alerta.accion.texto}</Link>
        </Button>
      </div>
    </li>
  );
}

export const TEXTO_SIN_ALERTAS = "Nada necesita tu atención ahora.";

/**
 * "Necesita tu atención". Sin alertas dice, con palabras, que no hay nada: una
 * sección vacía se lee como si la pantalla no hubiera cargado.
 */
export function Alertas({ grupos }: { grupos: GrupoAlertas[] }) {
  if (grupos.length === 0) {
    return (
      <p role="status" className="flex items-center gap-2.5 rounded-xl border border-line bg-surface px-4 py-3.5 text-sm text-muted-foreground">
        <CircleCheck className="size-4 shrink-0 text-ok" aria-hidden />
        {TEXTO_SIN_ALERTAS}
      </p>
    );
  }
  // El nombre de la lista es el encabezado oculto de la página (`id="titulo-alertas"` en `hoy/page.tsx`): una sola forma.
  // Un grupo por empresa: con muchas clases y empresas una lista plana intercala las alertas y tapa cuál está en llamas.
  // El botón fuerte es sólo el de la primera alerta alta de toda la pantalla.
  const primera = grupos.findIndex((g) => g.peor === "alta");
  return (
    <ul className="@container m-0 grid list-none gap-5 p-0" aria-labelledby="titulo-alertas">
      {grupos.map((g, gi) => (
        <li key={g.empresaId ?? "servicio"} data-grupo="" className="grid gap-2">
          {/* El slug va al lado del nombre porque dos empresas pueden llamarse igual: sin él, dos grupos
              distintos se leen idénticos y no hay forma de saber a cuál llamar. */}
          <h3 className="m-0 text-sm font-semibold text-ink">
            {g.nombre}
            {g.slug !== null && <span className="ml-1.5 text-xs font-normal text-muted-foreground">{g.slug}</span>}
          </h3>
          <ul className="m-0 grid list-none gap-2 p-0">
            {g.alertas.map((a, i) => (
              <AlertaItem key={`${a.clase}-${i}`} alerta={a} fuerte={gi === primera && i === 0 && a.severidad === "alta"} />
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}
