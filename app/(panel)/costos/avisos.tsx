import Link from "next/link";
import { Nota } from "@/components/ui";
import { textoParaEmpresa, tonoDelAviso, type AvisoGasto } from "@/lib/avisos-gasto";

/**
 * Los avisos de gasto de este mes (al 80 % y al 100 %). Es la única fuente de avisos de la pantalla: el resumen ya no pinta los suyos, así
 * no salen dos iguales. Solo el mes en curso (la API los recalcula al leer: si subís el tope, dejan de estar).
 */
export function AvisosDeGasto({ avisos }: { avisos: AvisoGasto[] }) {
  const visibles = avisos.filter((a) => textoParaEmpresa(a) !== "");
  if (visibles.length === 0) return null;
  return (
    <div className="flex flex-col gap-2" data-testid="avisos-de-gasto">
      {visibles.map((a) => (
        <Nota key={`${a.tipo}-${a.umbral}`} tono={tonoDelAviso(a.umbral)}>
          {textoParaEmpresa(a)}{" "}
          <Link href={a.tipo === "CLAVE_PROPIA" || a.tipo === "CLAVE_RECHAZADA" ? "#clave" : "#topes"} className="underline">
            {a.tipo === "CLAVE_PROPIA" || a.tipo === "CLAVE_RECHAZADA" ? "Ver la clave propia" : "Ver los topes"}
          </Link>
        </Nota>
      ))}
    </div>
  );
}
