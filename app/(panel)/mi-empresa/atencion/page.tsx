import Link from "next/link";
import { connection } from "next/server";
import { PageHeader } from "@/components/ui";
import { leerOpcional, leerRol, leerRuteo } from "@/lib/ruteo";
import type { AtencionPersona, Pagina } from "@/lib/ruteo-tipos";
import { UUID } from "@/lib/formulario";
import { leerSesion } from "@/lib/sesion";
import { leerPersona } from "@/lib/persona-del-panel";
import { PantallaDeLaPersona } from "../../pantalla-de-la-persona";
import { guardarAtencionAction } from "./acciones";
import { FormularioAtencion } from "./formulario";

export const metadata = { title: "Mi atención — Novasis Conecta" };

/**
 * Cómo atiende una persona: horario, nombre que ve el cliente. Cada persona edita lo suyo; el ADMIN elige a quién (`?persona=`) y además
 * decide si el cliente ve su nombre. Quién es ADMIN lo dice la API: sólo a él le responde la lista de personas (al AGENTE, 403).
 */
export default async function Atencion({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const params = await searchParams;
  const yo = (await leerSesion())?.usuarioId ?? "";
  const pedida = typeof params.persona === "string" && UUID.test(params.persona) ? params.persona : yo;
  // El rol se lee de la API (el JWT no lo lleva): sólo el ADMIN elige a quién editar; si la lista falla, cada uno edita lo suyo.
  const personas = (await leerRol()) === "AGENTE" ? null : await leerOpcional<Pagina<{ usuario_id: string; email: string }>>("personas?tamanio=100&pagina=1");
  const persona = await leerRuteo<AtencionPersona>(`personas/${personas ? pedida : yo}/atencion`);
  const esAdmin = personas !== null;
  return (
    <PantallaDeLaPersona>
      <PageHeader eyebrow="Atención" titulo={esAdmin && persona.usuario_id !== yo ? `Atención de ${persona.email}` : "Mi atención"} descripcion="Tu horario y el nombre con el que te presenta el bot cuando te pasa una conversación." />
      {personas ? (
        <form method="get" action="/mi-empresa/atencion" className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-ink">Persona</span>
            <select name="persona" defaultValue={persona.usuario_id} className="h-10 w-72 rounded-lg border border-line bg-surface px-2 text-sm">
              {!personas.items.some((p) => p.usuario_id === persona.usuario_id) ? <option value={persona.usuario_id}>{persona.email}</option> : null}
              {personas.items.map((p) => (
                <option key={p.usuario_id} value={p.usuario_id}>
                  {p.email}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="h-10 rounded-lg border border-line px-3 text-sm font-medium">Ver</button>
          {personas.total > personas.items.length ? <p className="w-full text-xs text-muted-foreground">{`Se listan las primeras ${personas.items.length} de ${personas.total} personas. Para otra, agregá «?persona=<id>» o pedí el enlace desde Equipos.`}</p> : null}
        </form>
      ) : null}
      <FormularioAtencion key={persona.usuario_id} persona={persona} esAdmin={esAdmin} guardar={guardarAtencionAction.bind(null, await leerPersona(), persona.usuario_id, esAdmin)} />
      <p className="text-sm text-muted-foreground">
        <Link href="/ruteo/ausencias" className="font-medium text-primary underline-offset-4 hover:underline">Cargar una ausencia</Link>
      </p>
    </PantallaDeLaPersona>
  );
}
