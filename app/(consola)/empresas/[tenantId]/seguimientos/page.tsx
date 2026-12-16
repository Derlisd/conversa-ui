import Link from "next/link";
import { connection } from "next/server";
import { BellRing } from "lucide-react";
import { IdentidadEmpresa } from "@/componentes/identidad-empresa";
import { textoImporte } from "@/componentes/importe";
import { EmptyState, Etiqueta, PageHeader } from "@/components/ui";
import { Seccion, TD, TH, TablaScroll } from "@/app/(panel)/costos/seccion";
import { formatearFecha, formatearHora, formatearNumero } from "@/lib/formato";
import { hayBusqueda, hrefDeListado, leerConsulta, totalDePaginas } from "@/lib/listado";
import { leerEmpresa } from "@/lib/operador";
import { CONFIG_SEGUIMIENTOS, MOTIVOS_FILTRO, NOMBRE_CALIDAD, NOMBRE_RESULTADOS, RESULTADOS, nombreDeMotivo, nombreDeResultado, textoDeHoras, tonoDeResultado } from "@/lib/seguimiento";
import { leerConfigDeEmpresa, leerSeguimientosDeEmpresa } from "@/lib/seguimiento-servidor";
import { Migas } from "../../../migas";
import { PestanasEmpresa } from "../pestanas";

export const metadata = { title: "Recordatorios de la empresa — Novasis Conecta" };

const fechaHora = (iso: string) => `${formatearFecha(iso)} ${formatearHora(new Date(iso))}`;
const SELECT = "h-10 rounded-lg border border-line bg-surface px-2 text-sm text-ink";

/**
 * Los recordatorios de UNA empresa, solo para mirar: qué tiene encendido, sus canales y la lista con búsqueda, filtros y página en
 * la URL. Cambiar la configuración o cancelar es de la empresa, desde su panel. El teléfono llega enmascarado de la API.
 */
export default async function SeguimientosDeEmpresa({ params, searchParams }: { params: Promise<{ tenantId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const { tenantId } = await params;
  const consulta = leerConsulta(await searchParams, CONFIG_SEGUIMIENTOS);
  const empresa = await leerEmpresa(tenantId);
  const [config, lista] = await Promise.all([leerConfigDeEmpresa(empresa.id), leerSeguimientosDeEmpresa(empresa.id, consulta)]);
  const ruta = `/empresas/${empresa.id}/seguimientos`;
  const url = (cambio: Parameters<typeof hrefDeListado>[2]) => hrefDeListado(ruta, consulta, cambio, CONFIG_SEGUIMIENTOS);
  const paginas = totalDePaginas(lista.total, consulta.tamanio);
  const filtros = consulta.filtros;
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow={<Migas href="/empresas">Empresas</Migas>}
        titulo="Recordatorios"
        descripcion={
          <>
            de <b>{empresa.nombre}</b>
            <IdentidadEmpresa slug={empresa.slug} ruc={empresa.ruc} />
          </>
        }
      />
      <PestanasEmpresa tenantId={empresa.id} actual="seguimientos" />
      <Seccion id="configuracion" titulo="Configuración" ayuda="Solo lectura: la empresa la cambia desde su panel.">
        <ul className="flex flex-col gap-2 text-sm text-ink">
          {config.motivos.map((m) => (
            <li key={m.clave} className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{m.nombre}</span>
              {m.pausado ? <Etiqueta tono="bad">Pausado por la calidad del número</Etiqueta> : m.activo ? <Etiqueta tono="ok">Encendido</Etiqueta> : <Etiqueta tono="neutro">Apagado</Etiqueta>}
              <span className="text-xs text-muted-foreground">Horas después del último mensaje: {textoDeHoras(m.intentos_horas)}</span>
            </li>
          ))}
        </ul>
        <p className="text-sm text-muted-foreground">Máximo por cliente cada 7 días: {config.tope_por_contacto_7d}. Tarifa de Meta por mensaje de marketing: {config.costo_plantilla === null ? "Sin dato" : `≈ ${textoImporte(config.costo_plantilla)}`}.</p>
        {config.canales.length > 0 ? (
          <ul className="flex flex-col gap-1 text-sm text-ink">
            {config.canales.map((c) => (
              <li key={c.canal_id}>
                {c.nombre}: calidad del número {c.calidad ? NOMBRE_CALIDAD[c.calidad] : "sin dato"}
              </li>
            ))}
          </ul>
        ) : null}
      </Seccion>
      <Seccion id="recordatorios" titulo="Recordatorios" ayuda="Búsqueda por nombre, número completo (con código de país) o últimos 4 dígitos.">
        <form method="get" action={ruta} className="flex flex-wrap items-end gap-2">
          {consulta.tamanio !== 20 ? <input type="hidden" name="tamanio" value={consulta.tamanio} /> : null}
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Buscar
            <input type="search" name="q" defaultValue={consulta.q} maxLength={100} autoComplete="off" className={`${SELECT} w-64 max-w-full`} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Estado
            <select name="estado" defaultValue={filtros.estado ?? ""} className={SELECT}>
              <option value="">Todos</option>
              <option value="ACTIVO">Programados</option>
              <option value="CERRADO">Terminados</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Motivo
            <select name="motivo" defaultValue={filtros.motivo ?? ""} className={SELECT}>
              <option value="">Todos</option>
              {MOTIVOS_FILTRO.map((m) => (
                <option key={m} value={m}>{nombreDeMotivo(m)}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Cómo terminó
            <select name="resultado" defaultValue={filtros.resultado ?? ""} className={SELECT}>
              <option value="">Todos</option>
              {RESULTADOS.map((r) => (
                <option key={r} value={r}>{NOMBRE_RESULTADOS[r]}</option>
              ))}
            </select>
          </label>
          <button type="submit" className="h-10 rounded-lg border border-line px-3 text-sm font-medium text-ink hover:border-primary/60">
            Buscar
          </button>
          {hayBusqueda(consulta) ? (
            <Link href={ruta} className="h-10 content-center text-sm text-muted-foreground underline">
              Limpiar
            </Link>
          ) : null}
        </form>
        {lista.items.length === 0 ? (
          <EmptyState icono={<BellRing className="size-5" aria-hidden />} titulo={hayBusqueda(consulta) ? "Ningún recordatorio coincide" : "Todavía no hay recordatorios"} descripcion={hayBusqueda(consulta) ? "Probá con otro nombre, el número completo o los últimos 4 dígitos." : "Aparecen cuando un cliente deja un carrito sin terminar."} />
        ) : (
          <TablaScroll etiqueta="Recordatorios de la empresa">
            <thead>
              <tr>
                <th scope="col" className={TH}>Cliente</th>
                <th scope="col" className={TH}>Motivo</th>
                <th scope="col" className={TH}>Estado</th>
                <th scope="col" className={`${TH} text-right`}>Enviados</th>
                <th scope="col" className={TH}>Próximo envío</th>
                <th scope="col" className={TH}>Creado</th>
              </tr>
            </thead>
            <tbody>
              {lista.items.map((f) => (
                <tr key={f.id}>
                  <th scope="row" className={`${TD} text-left font-medium`}>
                    {f.contacto.nombre?.trim() || f.contacto.telefono}
                    {f.contacto.nombre?.trim() ? <span className="block text-xs font-normal text-muted-foreground tabular-nums">{f.contacto.telefono}</span> : null}
                  </th>
                  <td className={TD}>{nombreDeMotivo(f.motivo)}</td>
                  <td className={TD}>{f.estado === "ACTIVO" ? <Etiqueta tono="info">Programado</Etiqueta> : <Etiqueta tono={tonoDeResultado(f.resultado)}>{nombreDeResultado(f.resultado)}</Etiqueta>}</td>
                  <td className={`${TD} text-right tabular-nums`}>{f.intentos_enviados}</td>
                  <td className={`${TD} whitespace-nowrap tabular-nums`}>{f.proximo_en ? fechaHora(f.proximo_en) : "—"}</td>
                  <td className={`${TD} whitespace-nowrap tabular-nums`}>{fechaHora(f.creado_en)}</td>
                </tr>
              ))}
            </tbody>
          </TablaScroll>
        )}
        {lista.total > 0 ? (
          <nav aria-label="Páginas de recordatorios" className="flex flex-wrap items-center gap-3 text-sm">
            {consulta.pagina > 1 ? <Link href={url({ pagina: consulta.pagina - 1 })} className="underline">Anterior</Link> : null}
            <span className="text-muted-foreground tabular-nums">{`Página ${consulta.pagina} de ${paginas} · ${formatearNumero(lista.total)} recordatorios`}</span>
            {consulta.pagina < paginas ? <Link href={url({ pagina: consulta.pagina + 1 })} className="underline">Siguiente</Link> : null}
          </nav>
        ) : null}
      </Seccion>
    </div>
  );
}
