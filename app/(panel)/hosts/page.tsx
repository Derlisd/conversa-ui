import { connection } from "next/server";
import { PageHeader } from "@/components/ui";
import { formatearFecha } from "@/lib/formato";
import { leerMisHosts } from "@/lib/panel";
import { PantallaDeLaPersona } from "../pantalla-de-la-persona";
import { AgregarHost } from "./agregar";
import { ListaHosts } from "./lista";

export const metadata = { title: "Hosts permitidos — Novasis Conecta" };

/**
 * Los hosts a los que mi empresa puede mandar (webhooks, adjuntos por URL). Una lectura (`GET /hosts-permitidos`). La regla
 * de la API, dicha en pantalla porque es lo que sorprende: con la lista VACÍA se permite cualquier destino público; con al
 * menos un host, sólo esos. Agregar el primero cierra la puerta a todo lo demás.
 */
export default async function Hosts() {
  await connection();
  const hosts = await leerMisHosts();
  return (
    <PantallaDeLaPersona>
      <div className="flex flex-col gap-5">
        <PageHeader titulo="Hosts permitidos" descripcion="A qué destinos puede mandar Novasis Conecta en nombre de tu empresa." />
        <ListaHosts hosts={hosts.map((h) => ({ id: h.id, host: h.host, creado: formatearFecha(h.creado_en) }))} />
        <AgregarHost hosts={hosts.map((h) => h.host)} />
      </div>
    </PantallaDeLaPersona>
  );
}
