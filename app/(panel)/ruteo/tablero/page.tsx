import { redirect } from "next/navigation";
import { connection } from "next/server";
import { PageHeader } from "@/components/ui";
import { leerOpcional, leerRol, leerRuteo } from "@/lib/ruteo";
import type { Ahora, ConversacionTablero, Equipo, FilaPersonaTablero, Pagina, Salud } from "@/lib/ruteo-tipos";
import { AhoraDelTablero } from "./ahora";
import { ConversacionesDelTablero } from "./conversaciones";
import { filtrosComunes, leerConsultaTablero, queryConversaciones, queryPersonas, urlTablero } from "./consulta";
import { PersonasDelTablero } from "./personas";
import { SaludDelTablero } from "./salud";

export const metadata = { title: "Tablero de ruteo — Novasis Conecta" };

/**
 * Cómo anda el reparto: alertas (ADMIN), la foto de ahora, resultados por persona y las conversaciones detrás de cada número. Todo el
 * estado vive en la URL (rango, persona, equipo, área, filtro, búsqueda, páginas). El AGENTE recibe sólo lo suyo de la API.
 */
export default async function Tablero({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const consulta = leerConsultaTablero(await searchParams);
  const esAgente = (await leerRol()) === "AGENTE";
  // Las alertas, equipos y personas son del ADMIN y cada una puede faltar sin tumbar el tablero: un 5xx de `salud` sólo apaga esa tarjeta.
  const [salud, ahora, personas, conversaciones, equipos, listaPersonas] = await Promise.all([
    esAgente ? null : leerOpcional<Salud>("tablero/salud"),
    leerRuteo<Ahora>(`tablero/ahora?${filtrosComunes(consulta, false)}`),
    leerRuteo<Pagina<FilaPersonaTablero>>(`tablero/personas?${queryPersonas(consulta)}`),
    leerRuteo<Pagina<ConversacionTablero>>(`tablero/conversaciones?${queryConversaciones(consulta)}`),
    esAgente ? null : leerOpcional<Pagina<Equipo>>("equipos?activo=true&orden=nombre&tamanio=100"),
    esAgente ? null : leerOpcional<Pagina<{ usuario_id: string; email: string }>>("personas?tamanio=100&pagina=1"),
  ]);
  const ultima = Math.max(1, Math.ceil(conversaciones.total / consulta.tamanio));
  if (consulta.pagina > ultima) redirect(urlTablero(consulta, { pagina: ultima }));
  const esAdmin = !esAgente;
  return (
    <>
      <PageHeader eyebrow="Atención" titulo="Tablero" descripcion={esAdmin ? "Cómo se reparten y se contestan las conversaciones derivadas." : "Tus conversaciones derivadas y cómo las venís contestando."} />
      {salud ? <SaludDelTablero salud={salud} consulta={consulta} /> : null}
      {esAdmin && !salud ? <p role="status" className="rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn-ink">No pudimos leer las alertas ahora. El resto del tablero sigue funcionando; probá de nuevo en un momento.</p> : null}
      <form method="get" action="/ruteo/tablero" role="search" aria-label="Filtros del tablero" className="flex flex-wrap items-end gap-3 rounded-2xl border border-line p-3">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-ink">Desde el día</span>
          <input type="date" name="desde" defaultValue={consulta.desde} className="h-10 rounded-lg border border-line bg-surface px-2 text-sm" />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-ink">Hasta el día</span>
          <input type="date" name="hasta" defaultValue={consulta.hasta} className="h-10 rounded-lg border border-line bg-surface px-2 text-sm" />
        </label>
        {listaPersonas ? (
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-ink">Persona</span>
            <select name="usuario_id" defaultValue={consulta.usuario_id} className="h-10 w-56 rounded-lg border border-line bg-surface px-2 text-sm">
              <option value="">Todas</option>
              {consulta.usuario_id && !listaPersonas.items.some((p) => p.usuario_id === consulta.usuario_id) ? <option value={consulta.usuario_id}>La persona elegida</option> : null}
              {listaPersonas.items.map((p) => (
                <option key={p.usuario_id} value={p.usuario_id}>{p.email}</option>
              ))}
            </select>
          </label>
        ) : null}
        {listaPersonas && listaPersonas.total > listaPersonas.items.length ? <p className="w-full text-xs text-muted-foreground">{`La lista de personas muestra las primeras ${listaPersonas.items.length} de ${listaPersonas.total}. Para ver a otra, buscala en «Por persona» y abrí su número.`}</p> : null}
        {equipos ? (
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-ink">Equipo</span>
            <select name="equipo_id" defaultValue={consulta.equipo_id} className="h-10 w-48 rounded-lg border border-line bg-surface px-2 text-sm">
              <option value="">Todos</option>
              {equipos.items.map((e) => (
                <option key={e.id} value={e.id}>{e.nombre}</option>
              ))}
            </select>
          </label>
        ) : null}
        {equipos ? (
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-ink">Área</span>
            <select name="area" defaultValue={consulta.area} className="h-10 w-44 rounded-lg border border-line bg-surface px-2 text-sm">
              <option value="">Todas</option>
              {equipos.items.map((e) => (
                <option key={e.clave} value={e.clave}>{e.nombre}</option>
              ))}
            </select>
          </label>
        ) : null}
        {consulta.filtro ? <input type="hidden" name="filtro" value={consulta.filtro} /> : null}
        <button type="submit" className="h-10 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground">Aplicar</button>
        <a href="/ruteo/tablero" className="pb-2 text-sm text-primary underline-offset-4 hover:underline">Limpiar</a>
        <p className="w-full text-xs text-muted-foreground">Sin fechas se muestran los últimos 30 días. «Ahora» no depende del rango.</p>
      </form>
      <AhoraDelTablero ahora={ahora} consulta={consulta} />
      <PersonasDelTablero lectura={personas} consulta={consulta} soloUna={esAgente} />
      <ConversacionesDelTablero lectura={conversaciones} consulta={consulta} />
    </>
  );
}
