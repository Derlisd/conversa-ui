import Link from "next/link";
import { Nota } from "@/components/ui";
import { textoParaOperador, tonoDelAviso, type AvisoGasto, type AvisosDeEmpresa } from "@/lib/avisos-gasto";

/** Avisos de UNA empresa (pestaña Costos). Incluye los de uso interno: la consola sí los ve, la empresa nunca. */
export function AvisosDeLaEmpresa({ avisos }: { avisos: AvisoGasto[] }) {
  if (avisos.length === 0) return null;
  return (
    <div className="flex flex-col gap-2" data-testid="avisos-de-la-empresa">
      {avisos.map((a) => (
        <Nota key={`${a.tipo}-${a.umbral}`} tono={tonoDelAviso(a.umbral)}>{textoParaOperador(a)}</Nota>
      ))}
    </div>
  );
}

/** Avisos de las empresas de la página de `/costos-empresas`: una nota por empresa con sus avisos vigentes, con enlace a su pestaña de costos. */
export function AvisosDelHolding({ empresas }: { empresas: AvisosDeEmpresa[] }) {
  if (empresas.length === 0) return null;
  return (
    <section aria-label="Avisos de gasto" className="flex flex-col gap-2" data-testid="avisos-del-holding">
      <h2 className="text-sm font-semibold">Avisos de gasto de este mes <span className="font-normal text-muted-foreground">(de las empresas de esta página)</span></h2>
      {empresas.map((e) => {
        const peor = e.avisos.some((a) => a.umbral === 100) ? 100 : 80;
        return (
          <Nota key={e.tenant_id} tono={tonoDelAviso(peor)}>
            <Link href={`/empresas/${e.tenant_id}/costos`} className="font-medium underline">{e.nombre}</Link>
            <ul className="mt-1 list-disc pl-5">
              {e.avisos.map((a) => <li key={`${a.tipo}-${a.umbral}`}>{textoParaOperador(a)}</li>)}
            </ul>
          </Nota>
        );
      })}
    </section>
  );
}
