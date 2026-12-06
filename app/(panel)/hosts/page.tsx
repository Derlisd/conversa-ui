import { connection } from "next/server";
import { ConfirmarAccion } from "@/componentes/confirmar-accion";
import { RegionDeResultado } from "@/componentes/foco-tras-accion";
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
      {/* Región viva: este párrafo pasa de "sólo a los hosts de esta lista" a "cualquier destino público" cuando se quita el último
          host, y eso es un cambio de POLÍTICA que no puede pasar en silencio. Es también el aviso del resultado de quitar: la ficha
          del host quitado desaparece, y con ella cualquier mensaje que llevara adentro. */}
      <RegionDeResultado clave={String(hosts.length)} className={estilos.nota}>
        {hosts.length === 0
          ? "Tu lista está vacía: se puede mandar a cualquier destino público. Si agregás un host, sólo se podrá mandar a los de la lista."
          : `Sólo se puede mandar a los hosts de esta lista (${hosts.length === 1 ? "1 host" : `${hosts.length} hosts`}). Quitar el último vuelve a permitir cualquier destino público.`}
      </RegionDeResultado>
      {hosts.length === 0 ? null : (
        <ul className={estilos.lista} aria-label="Hosts">
          {hosts.map((h) => (
            <li key={h.id} className={estilos.ficha}>
              <div className={estilos.cabeza}>
                <h2 className={estilos.mono}>{h.host}</h2>
                <span className={estilos.marca}>Desde {formatearFecha(h.creado_en)}</span>
              </div>
              <ConfirmarAccion
                etiqueta="Quitar"
                consecuencia={
                  hosts.length === 1
                    ? "Es el último host de la lista. Si lo quitás, tu lista queda vacía y Conversa podrá mandar a CUALQUIER destino público, no sólo al que elegiste."
                    : `Conversa dejará de poder mandar a ${h.host}. Los demás hosts de la lista siguen permitidos.`
                }
                confirmar="Sí, quitar"
                enCurso="Quitando…"
                // `true` sólo donde la consecuencia de arriba dice "CUALQUIER destino": la confirmación viaja con lo que se mostró.
                accion={quitarHostAction.bind(null, h.id, hosts.length === 1)}
              />
            </li>
          ))}
        </ul>
      )}
      <AgregarHost hosts={hosts.map((h) => h.host)} />
    </>
  );
}
