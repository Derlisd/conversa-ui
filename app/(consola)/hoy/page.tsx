import { connection } from "next/server";
import { Alertas } from "@/componentes/alerta";
import { TablaEmpresasPaginada, type Atencion } from "@/componentes/tabla-empresas";
import { MetricStrip, PageHeader, type Metrica } from "@/components/ui";
import { agruparPorEmpresa, calcularAlertas, empresasConAlerta } from "@/lib/alertas";
import { formatearDiaLargo, formatearHora, resumenDeHoy } from "@/lib/formato";
import { leerConsulta } from "@/lib/listado";
import { leerTableroPagina } from "@/lib/operador";

/** Hasta cuántas empresas con alertas se muestra el detalle desplegado; más y queda plegado. */
const GRUPOS_ABIERTOS = 6;

export const metadata = { title: "Hoy — Novasis Conecta" };

/**
 * "Hoy": la pantalla por la que la consola existe. Avisa de un problema antes
 * de que suene el teléfono: arriba, una tira de conteos; la tabla es el contenido (las empresas con alertas primero y marcadas
 * en su columna «Atención»); el detalle de cada alerta, con su botón, va debajo (plegado si son muchas empresas).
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
  const grupos = agruparPorEmpresa(alertas, filas);
  const urgentes = alertas.filter((a) => a.severidad === "alta").length;
  const atencion: Atencion = {};
  for (const g of grupos) if (g.empresaId) atencion[g.empresaId] = g.peor;
  const metricas: Metrica[] = [
    { etiqueta: "Empresas", valor: total },
    { etiqueta: "Con alertas", ayuda: "Empresas de esta página con alguna alerta", valor: conAlerta.size, tono: conAlerta.size > 0 ? "warn" : "ok" },
    { etiqueta: "Urgentes", valor: urgentes, tono: urgentes > 0 ? "bad" : "ok" },
    { etiqueta: "Para revisar", valor: alertas.length - urgentes, tono: alertas.length - urgentes > 0 ? "warn" : "ok" },
  ];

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

      <MetricStrip densa metricas={metricas} />

      <TablaEmpresasPaginada filas={ordenadas} consulta={consulta} total={total} atencion={atencion} />

      <section id="alertas" className="flex flex-col gap-2.5">
        <h2 id="titulo-alertas" className="font-mono text-[11px] font-medium tracking-[0.13em] text-muted-foreground uppercase">
          Necesita tu atención
        </h2>
        {grupos.length > GRUPOS_ABIERTOS ? (
          // Con decenas de empresas el detalle es una pared: se ofrece plegado, y la tabla (con su columna «Atención») ya dice cuáles son.
          <details className="group">
            <summary className="cursor-pointer text-sm font-medium text-ink">
              Ver el detalle de las {alertas.length} alertas de {grupos.length} empresas o servicios
            </summary>
            <div className="mt-2.5">
              <Alertas grupos={grupos} />
            </div>
          </details>
        ) : (
          <Alertas grupos={grupos} />
        )}
      </section>
    </div>
  );
}
