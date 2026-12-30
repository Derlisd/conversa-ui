import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { PageHeader } from "@/components/ui";
import { leerSiSePuede } from "@/lib/alcance-servidor";
import { mesActual } from "@/lib/costos";
import { leerConsulta } from "@/lib/listado";
import { avisoDeCarrito, CONFIG_SEGUIMIENTOS, MES } from "@/lib/seguimiento";
import { hrefDeListado } from "@/lib/listado";
import { esAdministrador, leerConfigSeguimiento, leerResumenSeguimiento, leerSeguimientos } from "@/lib/seguimiento-servidor";
import { PantallaDeLaPersona } from "../pantalla-de-la-persona";
import { ConfigSeguimientoForm } from "./config";
import { CanalesYPlantillas, FranjaDelMes, SelectorDeMesSeguimiento } from "./resumen";
import { TablaSeguimientos } from "./tabla";

export const metadata = { title: "Recordatorios — Novasis Conecta" };

const uno = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/**
 * Los recordatorios de MI empresa: lo que el bot le recuerda al cliente que no cerró. El ADMIN lo ve y lo cambia todo; el AGENTE ve solo la lista. Una API que todavía no los tiene (404) no muestra la pantalla. Búsqueda, filtros, orden y página
 * viven en la URL y los resuelve la API; nunca se muestra el costo de Novasis (la tarifa de Meta es lo que paga la empresa a Meta).
 */
export default async function Seguimientos({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const crudos = await searchParams;
  const actual = mesActual();
  const mesCrudo = uno(crudos.mes);
  const mes = MES.test(mesCrudo) ? mesCrudo : actual;
  const consulta = leerConsulta(crudos, CONFIG_SEGUIMIENTOS);
  // El AGENTE ve solo la lista (la API le da 403 en la configuración y el resumen): sin config, resumen, cancelar ni permiso.
  const admin = await esAdministrador();
  const [config, resumen, lista] = admin
    ? await Promise.all([leerConfigSeguimiento(), leerResumenSeguimiento(mes), leerSeguimientos(consulta)])
    : [null, null, await leerSeguimientos(consulta)];
  if ((admin && !config) || !lista) notFound();
  // Solo para avisar que «Carrito sin cerrar» hoy no puede salir.
  const bot = admin ? await leerSiSePuede<Parameters<typeof avisoDeCarrito>[0]>("/panel/bot") : null;
  // Una página que ya no existe (otra búsqueda, una URL vieja): se va a la última, no se pinta una tabla vacía.
  const ultima = Math.max(1, Math.ceil(lista.total / consulta.tamanio));
  if (lista.total > 0 && consulta.pagina > ultima) redirect(hrefDeListado("/seguimientos", consulta, { pagina: ultima }, CONFIG_SEGUIMIENTOS));
  return (
    <PantallaDeLaPersona>
      <div className="flex flex-col gap-6">
        <PageHeader
          eyebrow="Ventas"
          titulo="Recordatorios"
          descripcion="Le recordamos al cliente lo que dejó pendiente, con el precio de hoy, sin molestarlo: dentro de tu horario y con tope por cliente."
          acciones={admin ? <SelectorDeMesSeguimiento mes={mes} actual={actual} /> : undefined}
        />
        {resumen ? <FranjaDelMes r={resumen} mes={mes} /> : null}
        {config ? <ConfigSeguimientoForm config={config} avisoCarrito={avisoDeCarrito(bot)} /> : null}
        {config ? <CanalesYPlantillas config={config} /> : null}
        <section aria-labelledby="recordatorios-t" id="recordatorios" className="flex scroll-mt-4 flex-col gap-3">
          <div>
            <h2 id="recordatorios-t" className="font-display text-base font-semibold text-ink">
              Recordatorios
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">Los programados y los que ya terminaron. Buscá por nombre, por el número completo (con código de país) o por los últimos 4 dígitos: un pedazo del número no alcanza.</p>
          </div>
          <TablaSeguimientos filas={lista.items} total={lista.total} consulta={consulta} soloLectura={!admin} />
        </section>
      </div>
    </PantallaDeLaPersona>
  );
}
