import Link from "next/link";
import { EmptyState } from "@/components/ui";
import { nombreDeContacto, usuarioDeRed } from "@/lib/contacto";
import { Importe } from "@/componentes/importe";
import { formatearFecha, formatearNumero } from "@/lib/formato";
import { HABILIDADES, ORDENES, TAMANIOS, etiquetaHabilidad, nombreDeMes, urlDeCostos, type ConsultaCostos, type FilaConversacion } from "@/lib/costos";
import { Seccion, TD, TH, TablaScroll } from "./seccion";

/**
 * Las conversaciones del mes con su gasto. Búsqueda, filtro, orden y página los resuelve la API (el estado vive en la URL):
 * sirve con mucha gente y anda sin JavaScript (formulario GET y enlaces).
 */
export function TablaConversaciones({ filas, total, consulta, mesActual, redes = [] }: { filas: FilaConversacion[]; total: number; consulta: ConsultaCostos; mesActual: string; /** Las redes conectadas donde Meta no cobra («Instagram», «Messenger»). */ redes?: string[] }) {
  const totalPaginas = Math.max(1, Math.ceil(total / consulta.tamanio));
  const hayFiltro = consulta.q !== "" || consulta.habilidad !== "";
  const url = (c: Partial<ConsultaCostos>) => urlDeCostos({ ...consulta, ...c }, mesActual);
  return (
    <Seccion id="conversaciones" titulo="Conversaciones" ayuda={`Qué conversaciones gastaron más en ${nombreDeMes(consulta.mes)}.`}>
      {redes.length > 0 ? <p className="text-xs text-muted-foreground">{`${redes.join(" y ")}: Meta no cobra estos mensajes.`}</p> : null}
      <form method="get" action="/costos#conversaciones" className="flex flex-wrap items-end gap-2">
        {consulta.mes !== mesActual ? <input type="hidden" name="mes" value={consulta.mes} /> : null}
        {consulta.tamanio !== TAMANIOS[0] ? <input type="hidden" name="tamanio" value={consulta.tamanio} /> : null}
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          Buscar por nombre o teléfono
          <input type="search" name="q" defaultValue={consulta.q} maxLength={100} autoComplete="off" className="h-10 w-64 max-w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink" />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          Habilidad
          <select name="habilidad" defaultValue={consulta.habilidad} className="h-10 rounded-lg border border-line bg-surface px-2 text-sm text-ink">
            <option value="">Todas</option>
            {HABILIDADES.map((h) => (
              <option key={h} value={h}>
                {etiquetaHabilidad(h)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
          Ordenar por
          <select name="orden" defaultValue={consulta.orden} className="h-10 rounded-lg border border-line bg-surface px-2 text-sm text-ink">
            {ORDENES.map((o) => (
              <option key={o.valor} value={o.valor}>
                {o.etiqueta}
              </option>
            ))}
          </select>
        </label>
        <input type="hidden" name="dir" value={consulta.orden === "contacto" ? "asc" : "desc"} />
        <button type="submit" className="h-10 rounded-lg border border-line px-3 text-sm font-medium text-ink hover:border-primary/60">
          Buscar
        </button>
        {hayFiltro ? (
          <Link href={url({ q: "", habilidad: "", pagina: 1 })} className="h-10 content-center text-sm text-muted-foreground underline">
            Limpiar
          </Link>
        ) : null}
      </form>

      {filas.length === 0 ? (
        <EmptyState
          titulo={hayFiltro ? "Ninguna conversación coincide" : "No hay conversaciones con consumo"}
          descripcion={hayFiltro ? "Probá con otro nombre, otro teléfono u otra habilidad." : `En ${nombreDeMes(consulta.mes)} ninguna conversación tuvo respuestas con costo.`}
        />
      ) : (
        <TablaScroll etiqueta="Conversaciones con su gasto">
          <thead>
            <tr>
              <th scope="col" className={TH}>Contacto</th>
              <th scope="col" className={TH}>Última respuesta</th>
              <th scope="col" className={`${TH} text-right`}>Respuestas</th>
              <th scope="col" className={`${TH} text-right`}>Extra</th>
              <th scope="col" className={`${TH} text-right`}>Mensajes</th>
              <th scope="col" className={TH}>Costo</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => {
              const dato = f.contacto.telefono || f.contacto.correo || usuarioDeRed(f.contacto);
              const nombre = nombreDeContacto(f.contacto, f.canal_tipo ?? undefined);
              const destino = `/costos/${f.conversacion_id}${consulta.mes !== mesActual ? `?mes=${consulta.mes}` : ""}`;
              return (
                <tr key={f.conversacion_id}>
                  <th scope="row" className={`${TD} text-left font-medium`}>
                    <Link href={destino} className="underline-offset-2 hover:underline focus-visible:underline">
                      {nombre}
                    </Link>
                    {dato && dato !== nombre ? <span className="block text-xs font-normal text-muted-foreground">{dato}</span> : null}
                  </th>
                  <td className={`${TD} whitespace-nowrap`}>{formatearFecha(f.ultima)}</td>
                  <td className={`${TD} text-right tabular-nums`}>{formatearNumero(f.respuestas)}</td>
                  <td className={`${TD} text-right tabular-nums`}>{formatearNumero(f.extra)}</td>
                  <td className={`${TD} text-right tabular-nums`}>{formatearNumero(f.mensajes)}</td>
                  <td className={TD}>
                    <Importe valor={f.totales} incluido={f.incluidas > 0 && f.extra === 0} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </TablaScroll>
      )}

      {total > 0 ? (
        <nav aria-label="Páginas de conversaciones" className="flex flex-wrap items-center gap-3 text-sm">
          {consulta.pagina > 1 ? (
            <Link href={url({ pagina: consulta.pagina - 1 })} className="underline">
              Anterior
            </Link>
          ) : null}
          <span className="text-muted-foreground tabular-nums">{`Página ${consulta.pagina} de ${totalPaginas} · ${formatearNumero(total)} conversaciones`}</span>
          {consulta.pagina < totalPaginas ? (
            <Link href={url({ pagina: consulta.pagina + 1 })} className="underline">
              Siguiente
            </Link>
          ) : null}
        </nav>
      ) : null}
    </Seccion>
  );
}
