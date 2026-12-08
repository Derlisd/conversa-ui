import { connection } from "next/server";
import { Alertas } from "@/componentes/alerta";
import { TablaEmpresasPaginada } from "@/componentes/tabla-empresas";
import { PageHeader } from "@/components/ui";
import { agruparPorEmpresa, calcularAlertas, empresasConAlerta } from "@/lib/alertas";
import { formatearDiaLargo, formatearHora, resumenDeHoy } from "@/lib/formato";
import { leerConsulta } from "@/lib/listado";
import { leerTableroPagina } from "@/lib/operador";

export const metadata = { title: "Hoy — Conversa" };

/**
 * "Hoy": la pantalla por la que la consola existe. Avisa de un problema antes
 * de que suene el teléfono, así que lo que necesita acción va ARRIBA, con su
 * botón, y la tabla queda debajo como contexto.
 *
 * Server Component que llama a `apiFetch` (vía `leerTableroPagina`) directo, sin capa
 * intermedia (Pattern 1 de Next para lecturas). El tablero viene PAGINADO (búsqueda y
 * página en la URL) con las empresas con alertas primero: las alertas se calculan sobre
 * la página que se ve, que es donde la API pone las que necesitan atención.
 *
 * Una falla de la API **lanza** (la atrapa `../error.tsx`); no se pinta "nada
 * necesita tu atención" sobre un tablero que no se pudo leer.
 */
export default async function Hoy({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  // Con cacheComponents, leer la hora antes del dato dinámico es "valor inestable" al prerenderizar.
  await connection();
  const ahora = new Date();
  const consulta = leerConsulta(await searchParams);
  const { items: filas, total } = await leerTableroPagina(consulta, ahora);
  const alertas = calcularAlertas(filas, ahora);
  const conAlerta = empresasConAlerta(alertas);
  // Las que necesitan algo van primero en la tabla (el resto sigue por nombre,
  // el orden del API): con decenas de empresas, la que está mal no puede quedar
  // en la página dos de un scroll. `sort` es estable.
  const ordenadas = [...filas].sort((a, b) => Number(conAlerta.has(b.id)) - Number(conAlerta.has(a.id)));
  const completa = total <= filas.length;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        titulo="Hoy"
        descripcion={resumenDeHoy(completa ? filas.length : total, conAlerta.size, alertas.some((a) => a.empresaId === null), completa)}
        acciones={
          <p className="m-0 text-right font-mono text-xs leading-relaxed text-muted-foreground">
            {formatearDiaLargo(ahora)}
            <br />
            {formatearHora(ahora)} — datos de este momento
          </p>
        }
      />

      <section className="flex flex-col gap-2.5">
        <h2 id="titulo-alertas" className="font-mono text-[11px] font-medium tracking-[0.13em] text-muted-foreground uppercase">
          Necesita tu atención
        </h2>
        <Alertas grupos={agruparPorEmpresa(alertas, filas)} />
      </section>

      <TablaEmpresasPaginada filas={ordenadas} consulta={consulta} total={total} />
    </div>
  );
}
