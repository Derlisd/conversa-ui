import Link from "next/link";
import { ChevronDown, CircleAlert, CircleCheck, CircleSlash, Lightbulb, OctagonAlert, Power } from "lucide-react";
import { Button, Nota } from "@/components/ui";
import { CLASES_TONO, type Tono } from "@/components/ui/tonos";
import { type Diagnostico, destinoDe, type EstadoPunto, type PuntoDiagnostico } from "@/lib/diagnostico-bot";

const ICONO: Record<EstadoPunto, { Icono: typeof Power; tono: Tono; dice: string }> = {
  FRENA: { Icono: OctagonAlert, tono: "bad", dice: "Lo frena" },
  ARREGLAR: { Icono: CircleAlert, tono: "warn", dice: "Para arreglar" },
  MEJORAR: { Icono: Lightbulb, tono: "info", dice: "Para mejorar" },
  BIEN: { Icono: CircleCheck, tono: "ok", dice: "Funciona" },
  APAGADO: { Icono: CircleSlash, tono: "neutro", dice: "Apagado" },
};

const cosas = (n: number) => (n === 1 ? "1 cosa" : `${n} cosas`);

function encabezado(d: Diagnostico, problemas: number): { titulo: string; tono: Tono; Icono: typeof Power } {
  if (d.estado === "APAGADO") return { titulo: "El bot está apagado", tono: "neutro", Icono: Power };
  if (d.estado === "NO_RESPONDE") return { titulo: "El bot no está contestando", tono: "bad", Icono: OctagonAlert };
  if (d.estado === "CON_PROBLEMAS") return { titulo: `El bot contesta, con ${cosas(problemas)} para arreglar`, tono: "warn", Icono: CircleAlert };
  if (d.estado === "SIN_CONFIRMAR") return { titulo: "No vimos problemas, pero falta revisar algo", tono: "warn", Icono: CircleAlert };
  return { titulo: "El bot funciona bien", tono: "ok", Icono: CircleCheck };
}

function Punto({ p }: { p: PuntoDiagnostico }) {
  const { Icono, tono, dice } = ICONO[p.estado];
  const destino = p.estado === "BIEN" ? null : destinoDe(p.ir);
  return (
    <li className="flex flex-wrap items-start gap-x-3 gap-y-2 border-t border-line py-3 first:border-t-0">
      <span className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full ${CLASES_TONO[tono]}`}>
        <Icono aria-hidden className="size-3.5" />
      </span>
      <div className="min-w-0 flex-1 basis-56 text-sm">
        <p className="font-medium">
          <span className="sr-only">{dice}: </span>
          {p.titulo}
        </p>
        <p className="text-muted-foreground">{p.detalle}</p>
      </div>
      {destino && (
        <Button asChild variant="outline" size="sm">
          {destino.href.startsWith("#") ? <a href={destino.href}>{destino.texto}</a> : <Link href={destino.href}>{destino.texto}</Link>}
        </Button>
      )}
    </li>
  );
}

function Plegado({ titulo, puntos }: { titulo: string; puntos: PuntoDiagnostico[] }) {
  if (puntos.length === 0) return null;
  return (
    <details className="group border-t border-line">
      <summary className="flex cursor-pointer list-none items-center gap-2 py-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
        <ChevronDown aria-hidden className="size-4 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none" />
        {titulo} ({puntos.length})
      </summary>
      <ul className="pb-1">
        {puntos.map((p) => (
          <Punto key={p.clave} p={p} />
        ))}
      </ul>
    </details>
  );
}

/** Qué le funciona al bot, qué no y dónde se arregla. `null`: no se pudo leer; la pantalla sigue. */
export function DiagnosticoDelBot({ datos }: { datos: Diagnostico | null }) {
  if (!datos) return <Nota tono="warn">No pudimos revisar cómo está el bot. Actualizá la página en un momento.</Nota>;
  const de = (...estados: EstadoPunto[]) => estados.flatMap((e) => datos.puntos.filter((p) => p.estado === e));
  const problemas = de("FRENA", "ARREGLAR");
  const aLaVista = [...problemas, ...de("MEJORAR")];
  const { titulo, tono, Icono } = encabezado(datos, problemas.length);
  const { respondio, paso_a_persona } = datos.actividad;
  return (
    <section aria-labelledby="diagnostico-t" className="rounded-xl border border-line bg-card px-4 pt-4 pb-1">
      <div className="flex items-start gap-3 pb-3">
        <span className={`grid size-10 shrink-0 place-items-center rounded-full ${CLASES_TONO[tono]}`}>
          <Icono aria-hidden className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="diagnostico-t" className="font-display text-lg leading-snug font-semibold">
            {titulo}
          </h2>
          <p className="text-sm text-muted-foreground">
            {respondio + paso_a_persona === 0
              ? "No tuvo conversaciones en los últimos 7 días."
              : `En los últimos 7 días contestó ${respondio === 1 ? "1 vez" : `${respondio} veces`} y le pasó ${paso_a_persona === 1 ? "1 conversación" : `${paso_a_persona} conversaciones`} a tu equipo.`}
          </p>
        </div>
      </div>
      {datos.sin_revisar.length > 0 && <Nota tono="warn">Ahora no pudimos revisar {datos.sin_revisar.join(", ")}. Actualizá la página en un momento.</Nota>}
      {aLaVista.length > 0 && (
        <ul className="border-t border-line">
          {aLaVista.map((p) => (
            <Punto key={p.clave} p={p} />
          ))}
        </ul>
      )}
      <Plegado titulo="Lo que funciona" puntos={de("BIEN")} />
      <Plegado titulo="Lo que está apagado" puntos={de("APAGADO")} />
    </section>
  );
}
