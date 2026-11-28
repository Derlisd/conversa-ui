import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { BarraDeTecho } from "@/componentes/barra-techo";
import { formatearFecha, rangoDePeriodo, type PeriodoDeConsumo } from "@/lib/formato";
import { leerConsumo, leerEmpresas, leerTablero } from "@/lib/operador";
import estilos from "../empresas/empresas.module.css";
import propios from "./consumo.module.css";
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
    <>
      <div className={estilos.encabezado}>
        <div>
          <h1>Consumo y techo</h1>
          <p className={estilos.sub}>Mensajes salientes por mes calendario (hora de Asunción), no por 30 días móviles.</p>
        </div>
      </div>
      <p className={propios.nota}>El techo se guarda y se muestra, pero todavía no corta ningún envío: llegar a él no frena nada.</p>

      {r === "techo" && elegida ? (
        <p role="status" className={`${estilos.aviso} ${estilos.bien}`}>
          Techo guardado.
        </p>
      ) : null}

      {empresas.length === 0 ? (
        <p className={propios.vacia}>Todavía no hay ninguna empresa dada de alta.</p>
      ) : (
        <ul className={propios.lista} aria-label="Empresas">
          {empresas.map((e) => {
            const esLaElegida = elegida?.id === e.id && consumo !== null;
            const fila = filaDe.get(e.id);
            return (
              <li key={e.id} className={esLaElegida ? `${propios.tarjeta} ${propios.elegida}` : propios.tarjeta} aria-label={e.nombre}>
                <div className={propios.fila}>
                  <h2 className={propios.nombre}>{e.nombre}</h2>
                  {esLaElegida ? null : (
                    <Link href={`/consumo?empresa=${e.id}`} className={estilos.secundario}>
                      Ver y cambiar el techo
                    </Link>
                  )}
                </div>
                {esLaElegida ? (
                  <>
                    <nav aria-label="Período" className={propios.periodos}>
                      <Link href={hrefPeriodo("actual")} className={propios.periodo} aria-current={periodo === "actual" ? "page" : undefined}>
                        Este mes
                      </Link>
                      <Link href={hrefPeriodo("anterior")} className={propios.periodo} aria-current={periodo === "anterior" ? "page" : undefined}>
                        Mes anterior
                      </Link>
                    </nav>
                    <p className={propios.rango}>
                      del {formatearFecha(consumo.periodo.desde)} al {formatearFecha(consumo.periodo.hasta)}
                      {periodo === "actual" ? " (hasta ahora)" : ""} · se compara con el techo de hoy
                    </p>
                    <BarraDeTecho nombre={e.nombre} enviados={consumo.enviados} techo={consumo.techo_mensual} />
                    <FormularioTecho tenantId={e.id} techo={consumo.techo_mensual} periodo={periodo} />
                  </>
                ) : fila ? (
                  <>
                    <p className={propios.rango}>Este mes</p>
                    <BarraDeTecho nombre={e.nombre} enviados={fila.mensajes_enviados} techo={fila.techo_mensual} />
                  </>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
