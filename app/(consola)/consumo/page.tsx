import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Building2 } from "lucide-react";
import { Button, Card, EmptyState, Nota, PageHeader, cn } from "@/components/ui";
import { BarraDeTecho } from "@/componentes/barra-techo";
import { formatearFecha, rangoDePeriodo, type PeriodoDeConsumo } from "@/lib/formato";
import { leerConsumo, leerEmpresas, leerTablero } from "@/lib/operador";
import { FICHA, LISTA_FICHAS } from "../estilos";
import { FormularioTecho } from "./formulario";

export const metadata = { title: "Consumo y techo — Conversa" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Consumo y techo por empresa. **Lee `?empresa=<tenant_id>`** (la promesa de la Task 8: el botón "Ampliar
 * techo" de "Hoy" enlaza a `/consumo?empresa=<id>`) y abre esa empresa ya elegida, con su período y su
 * formulario. Sin parámetro, la lista de todas, cada una con su barra.
 *
 * **Cada empresa se dibuja de UNA sola lectura**: la elegida, de `GET .../consumo` (con el período que
 * se pidió); las demás, del tablero (este mes). Ninguna mezcla cifra de una con barra de otra.
 *
 * Los meses son CALENDARIO de Asunción (P2-I), los mismos que usa "Hoy": no 30 días móviles.
 * Un `empresa` que no es un UUID, o que no es de la lista del operador, da 404: lo que no se puede ver no existe.
 * El techo se guarda y se muestra; nada lo hace cumplir todavía.
 */
export default async function Consumo({ searchParams }: { searchParams: Promise<{ empresa?: string; periodo?: string; r?: string }> }) {
  const { empresa: elegidaCruda, periodo: periodoCrudo, r } = await searchParams;
  await connection();
  const ahora = new Date();
  const periodo: PeriodoDeConsumo = periodoCrudo === "anterior" ? "anterior" : "actual";

  const [empresas, tablero] = await Promise.all([leerEmpresas(), leerTablero(ahora)]);
  if (elegidaCruda !== undefined && (!UUID.test(elegidaCruda) || !empresas.some((e) => e.id === elegidaCruda))) notFound();
  const elegida = elegidaCruda ? empresas.find((e) => e.id === elegidaCruda) : undefined;

  const rango = rangoDePeriodo(periodo, ahora);
  const consumo = elegida ? await leerConsumo(elegida.id, rango.desde, rango.hasta) : null;
  const filaDe = new Map(tablero.map((f) => [f.id, f]));
  const hrefPeriodo = (p: PeriodoDeConsumo) => `/consumo?empresa=${elegida?.id}${p === "anterior" ? "&periodo=anterior" : ""}`;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader titulo="Consumo y techo" descripcion="Mensajes salientes por mes calendario (hora de Asunción), no por 30 días móviles." />
      <Nota tono="info">El techo se guarda y se muestra, pero todavía no corta ningún envío: llegar a él no frena nada.</Nota>

      {r === "techo" && elegida ? (
        <div role="status">
          <Nota tono="ok">Techo guardado.</Nota>
        </div>
      ) : null}

      {empresas.length === 0 ? (
        <Card className={FICHA}>
          <EmptyState icono={<Building2 className="size-5" aria-hidden />} titulo="Todavía no hay ninguna empresa dada de alta." />
        </Card>
      ) : (
        <ul className={LISTA_FICHAS} aria-label="Empresas">
          {empresas.map((e) => {
            const esLaElegida = elegida?.id === e.id && consumo !== null;
            const fila = filaDe.get(e.id);
            return (
              <li key={e.id} aria-label={e.nombre}>
                <Card className={cn(FICHA, esLaElegida && "border-primary")}>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-display text-base font-semibold text-ink">{e.nombre}</h2>
                    {esLaElegida ? null : (
                      <Button asChild variant="outline" size="sm">
                        <Link href={`/consumo?empresa=${e.id}`}>Ver y cambiar el techo</Link>
                      </Button>
                    )}
                  </div>
                  {esLaElegida ? (
                    <>
                      <nav aria-label="Período" className="flex flex-wrap gap-1.5">
                        <Button asChild size="sm" variant={periodo === "actual" ? "default" : "outline"}>
                          <Link href={hrefPeriodo("actual")} aria-current={periodo === "actual" ? "page" : undefined}>
                            Este mes
                          </Link>
                        </Button>
                        <Button asChild size="sm" variant={periodo === "anterior" ? "default" : "outline"}>
                          <Link href={hrefPeriodo("anterior")} aria-current={periodo === "anterior" ? "page" : undefined}>
                            Mes anterior
                          </Link>
                        </Button>
                      </nav>
                      <p className="m-0 font-mono text-xs text-muted-foreground tabular-nums">
                        del {formatearFecha(consumo.periodo.desde)} al {formatearFecha(consumo.periodo.hasta)}
                        {periodo === "actual" ? " (hasta ahora)" : ""} · se compara con el techo de hoy
                      </p>
                      <BarraDeTecho nombre={e.nombre} enviados={consumo.enviados} techo={consumo.techo_mensual} />
                      <FormularioTecho tenantId={e.id} techo={consumo.techo_mensual} periodo={periodo} />
                    </>
                  ) : fila ? (
                    <>
                      <p className="m-0 font-mono text-xs text-muted-foreground tabular-nums">Este mes</p>
                      <BarraDeTecho nombre={e.nombre} enviados={fila.mensajes_enviados} techo={fila.techo_mensual} />
                    </>
                  ) : null}
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
