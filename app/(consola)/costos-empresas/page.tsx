import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Button, PageHeader } from "@/components/ui";
import { CONFIG_COSTOS_EMPRESAS, mesDeAsuncion } from "@/lib/costos-operador";
import { leerAvisosHolding, leerCostosEmpresas } from "@/lib/costos-operador-servidor";
import { hrefDeListado, leerConsulta, totalDePaginas } from "@/lib/listado";
import { AvisosDelHolding } from "./avisos";
import { Exportacion } from "./exportacion";
import { SelectorDeMes } from "./selector-mes";
import { TablaCostosEmpresas } from "./tabla";

export const metadata = { title: "Costos por empresa — Novasis Conecta" };

/**
 * El costo de Novasis, la venta y el margen de cada empresa, mes por mes. Búsqueda, filtros (clave propia, en alerta, con datos
 * faltantes), orden y página viven en la URL y los resuelve la API; las monedas nunca se suman entre sí y un importe que falta se dice
 * «Sin dato», nunca cero. La exportación contable sale por una ruta propia de la consola.
 */
export default async function CostosEmpresas({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const actual = mesDeAsuncion();
  const consulta = leerConsulta(await searchParams, CONFIG_COSTOS_EMPRESAS);
  const mes = consulta.filtros.mes ?? actual;
  const pagina = await leerCostosEmpresas(consulta, mes);
  // Los avisos son de las empresas de esta página: una consulta por página, nunca una por empresa.
  const avisos = await leerAvisosHolding(pagina.items.map((f) => f.tenant_id));
  // Una página que ya no existe (otra búsqueda, una URL vieja): a la última, no una tabla vacía.
  const ultima = totalDePaginas(pagina.total, consulta.tamanio);
  if (consulta.pagina > ultima) redirect(hrefDeListado("/costos-empresas", consulta, { pagina: ultima }, CONFIG_COSTOS_EMPRESAS));
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Costos"
        titulo="Costos por empresa"
        descripcion="Cuánto le cuesta a Novasis atender a cada empresa, cuánto se le vende y el margen que queda. Los importes están en la moneda en que se generaron."
        acciones={
          <>
            <SelectorDeMes mes={mes} actual={actual} consulta={consulta} />
            <Button asChild variant="outline">
              <Link href="/costos-empresas/tarifas">Tarifas</Link>
            </Button>
          </>
        }
      />
      <AvisosDelHolding empresas={avisos} />
      <Exportacion mes={mes} actual={actual} />
      <TablaCostosEmpresas filas={pagina.items} consulta={consulta} total={pagina.total} mes={mes} />
    </div>
  );
}
