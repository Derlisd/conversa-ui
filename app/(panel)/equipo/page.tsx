import { redirect } from "next/navigation";
import { connection } from "next/server";
import { PageHeader } from "@/components/ui";
import { formatearFecha } from "@/lib/formato";
import { leerMisPersonas } from "@/lib/panel";
import { leerSesion } from "@/lib/sesion";
import { PantallaDeLaPersona } from "../pantalla-de-la-persona";
import { leerConsulta, urlDeEquipo } from "./consulta";
import { InvitarPersona } from "./invitar";
import { TablaEquipo, type FilaPersona } from "./tabla";

export const metadata = { title: "Equipo — Novasis Conecta" };

/**
 * Las personas de MI empresa. Sólo el rol ADMIN: la API responde 403 al AGENTE y `leerMisPersonas` lo lleva a `/sin-acceso` (el JWT no
 * lleva el rol, así que el panel no tiene cómo esconder la entrada: el AGENTE ya no pasa de `/mi-empresa`). Búsqueda, filtro de rol y
 * página vienen de la URL y se leen acá, en el servidor.
 *
 * A la tabla (Client Component) NO se le pasa la persona entera: se eligen a mano los campos que se pintan, ya formateados.
 */
export default async function Equipo({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const params = await searchParams;
  const consulta = leerConsulta(params);
  const emailInicial = typeof params.email === "string" ? params.email.slice(0, 200) : "";
  const lectura = await leerMisPersonas(consulta);
  const yo = (await leerSesion())?.usuarioId;
  // Una página que ya no existe (se quitó gente, o una URL vieja): se va a la última, no se pinta una tabla vacía.
  const ultima = Math.max(1, Math.ceil(lectura.total / consulta.tamanio));
  if (consulta.pagina > ultima) redirect(urlDeEquipo({ ...consulta, pagina: ultima }));
  const filas: FilaPersona[] = lectura.items.map((p) => ({
    id: p.usuario_id,
    email: p.email,
    rol: p.rol,
    alta: formatearFecha(p.alta),
    ultimoIngreso: p.ultimo_ingreso ? formatearFecha(p.ultimo_ingreso) : "nunca entró",
    bloqueada: p.bloqueada,
    propia: p.usuario_id === yo,
  }));
  return (
    <PantallaDeLaPersona>
      <div className="flex flex-col gap-6">
        <PageHeader eyebrow="Accesos" titulo="Equipo" descripcion="Las personas que entran al panel y a las conversaciones de tu empresa. Invitá, cambiá el rol o quitá a quien ya no lo necesite." />
        <TablaEquipo filas={filas} total={lectura.total} consulta={consulta} />
        <InvitarPersona emailInicial={emailInicial} />
      </div>
    </PantallaDeLaPersona>
  );
}
