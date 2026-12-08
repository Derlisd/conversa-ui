import { IdentidadEmpresa } from "@/componentes/identidad-empresa";
import Link from "next/link";
import { connection } from "next/server";
import { ChevronLeft } from "lucide-react";
import { Button, Card, Nota, PageHeader, cn } from "@/components/ui";
import { BarraDeTecho } from "@/componentes/barra-techo";
import { formatearFecha, rangoDePeriodo, type PeriodoDeConsumo } from "@/lib/formato";
import { leerConsulta } from "@/lib/listado";
import { leerConsumo, leerConsumoLista, leerEmpresa } from "@/lib/operador";
import { FICHA, LISTA_FICHAS } from "../estilos";
import { CONFIG_CONSUMO } from "./config";
import { FormularioTecho } from "./formulario";
import { TablaConsumo } from "./tabla";

export const metadata = { title: "Consumo y techo — Novasis Conecta" };

/**
 * Consumo y techo por empresa. Sin parámetros, **una tabla paginada en el servidor** (una fila por empresa, con búsqueda,
 * filtro de uso del techo y orden; el estado vive en la URL). **`?empresa=<tenant_id>`** (el botón "Ampliar techo" de
 * "Hoy" enlaza ahí) abre la ficha de esa empresa, con su período y su formulario del techo.
 *
 * La ficha se dibuja de UNA sola lectura (`GET .../consumo`, con el período que se pidió); la tabla, de `GET /operador/consumo`
 * (este mes). Ninguna mezcla cifra de una con barra de otra.
 *
 * Los meses son CALENDARIO de Asunción (P2-I), los mismos que usa "Hoy": no 30 días móviles.
 * Un `empresa` que no es un UUID, o que no es de una empresa del operador, da 404: lo que no se puede ver no existe.
 * El techo se guarda y se muestra; nada lo hace cumplir todavía.
 */
export default async function Consumo({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const crudos = await searchParams;
  const elegidaCruda = typeof crudos.empresa === "string" ? crudos.empresa : undefined;
  const periodo: PeriodoDeConsumo = crudos.periodo === "anterior" ? "anterior" : "actual";
  const r = typeof crudos.r === "string" ? crudos.r : undefined;
  await connection();
  const ahora = new Date();

  const cabecera = (
    <>
      <PageHeader titulo="Consumo y techo" descripcion="Mensajes salientes por mes calendario (hora de Asunción), no por 30 días móviles." />
      <Nota tono="info">El techo se guarda y se muestra, pero todavía no corta ningún envío: llegar a él no frena nada.</Nota>
    </>
  );

  if (elegidaCruda === undefined) {
    const consulta = leerConsulta(crudos, CONFIG_CONSUMO);
    const pagina = await leerConsumoLista(consulta);
    return (
      <div className="flex flex-col gap-4">
        {cabecera}
        <TablaConsumo filas={pagina.items} consulta={consulta} total={pagina.total} />
      </div>
    );
  }

  const e = await leerEmpresa(elegidaCruda);
  const rango = rangoDePeriodo(periodo, ahora);
  const consumo = await leerConsumo(e.id, rango.desde, rango.hasta);
  const hrefPeriodo = (p: PeriodoDeConsumo) => `/consumo?empresa=${e.id}${p === "anterior" ? "&periodo=anterior" : ""}`;

  return (
    <div className="flex flex-col gap-4">
      {cabecera}
      <Button asChild variant="ghost" size="sm" className="self-start">
        <Link href="/consumo">
          <ChevronLeft aria-hidden />
          Todas las empresas
        </Link>
      </Button>

      {r === "techo" ? (
        <div role="status">
          <Nota tono="ok">Techo guardado.</Nota>
        </div>
      ) : null}

      <ul className={LISTA_FICHAS} aria-label="Empresas">
        <li aria-label={e.nombre}>
          <Card className={cn(FICHA, "border-primary")}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-base font-semibold text-ink">{e.nombre}
                <IdentidadEmpresa slug={e.slug} ruc={e.ruc} />
              </h2>
              <Button asChild variant="outline" size="sm">
                <Link href={`/empresas/${e.id}`}>Ver la empresa</Link>
              </Button>
            </div>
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
          </Card>
        </li>
      </ul>
    </div>
  );
}
