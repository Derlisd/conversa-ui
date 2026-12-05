import { connection } from "next/server";
import { formatearFecha } from "@/lib/formato";
import { leerMisHosts } from "@/lib/panel";
import panel from "../panel.module.css";
import estilos from "../accesos.module.css";
import { quitarHostAction } from "./acciones";
import { AgregarHost } from "./agregar";

export const metadata = { title: "Hosts permitidos — Conversa" };

/**
 * Los hosts a los que mi empresa puede mandar (webhooks, adjuntos por URL). Una lectura (`GET /hosts-permitidos`). La regla
 * de la API, dicha en pantalla porque es lo que sorprende: con la lista VACÍA se permite cualquier destino público; con al
 * menos un host, sólo esos. Agregar el primero cierra la puerta a todo lo demás.
 */
export default async function Hosts() {
  await connection();
  const hosts = await leerMisHosts();
  return (
    <>
      <h1 className={panel.titulo}>Hosts permitidos</h1>
      <p className={panel.sub}>A qué destinos puede mandar Conversa en nombre de tu empresa.</p>
      <p className={estilos.nota}>
        {hosts.length === 0
          ? "Tu lista está vacía: se puede mandar a cualquier destino público. Si agregás un host, sólo se podrá mandar a los de la lista."
          : "Sólo se puede mandar a los hosts de esta lista. Quitar el último vuelve a permitir cualquier destino público."}
      </p>
      {hosts.length === 0 ? null : (
        <ul className={estilos.lista} aria-label="Hosts">
          {hosts.map((h) => (
            <li key={h.id} className={estilos.ficha}>
              <div className={estilos.cabeza}>
                <h2 className={estilos.mono}>{h.host}</h2>
                <span className={estilos.marca}>Desde {formatearFecha(h.creado_en)}</span>
              </div>
              <form action={quitarHostAction.bind(null, h.id)}>
                <button type="submit" className={estilos.quitar}>
                  Quitar
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
      <AgregarHost />
    </>
  );
}
