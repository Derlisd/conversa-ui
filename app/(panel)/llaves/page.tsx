import { connection } from "next/server";
import { ConfirmarAccion } from "@/componentes/confirmar-accion";
import { formatearFecha } from "@/lib/formato";
import { leerMisLlaves, type LlaveDelPanel } from "@/lib/panel";
import panel from "../panel.module.css";
import estilos from "../accesos.module.css";
import { revocarLlaveAction } from "./acciones";
import { etiquetaDePermiso, etiquetaDeTipo } from "./catalogo";
import { CrearLlave } from "./crear";

export const metadata = { title: "Llaves de API — Conversa" };

function Llave({ llave }: { llave: LlaveDelPanel }) {
  const revocada = llave.revocada_en !== null;
  return (
    <li className={`${estilos.ficha} ${revocada ? estilos.revocada : ""}`}>
      <div className={estilos.cabeza}>
        <h2>{llave.nombre}</h2>
        {revocada ? (
          <span className={`${estilos.marca} ${estilos.marcaMala}`}>Revocada el {formatearFecha(llave.revocada_en!)}</span>
        ) : (
          <span className={estilos.marca}>Activa</span>
        )}
      </div>
      <dl className={estilos.datos}>
        <div>
          <dt>Comienza con</dt>
          <dd className={estilos.mono}>{llave.key_prefix}…</dd>
        </div>
        <div>
          <dt>Permisos</dt>
          <dd>{llave.scopes.map(etiquetaDePermiso).join(", ")}</dd>
        </div>
        {llave.tipos_canal.length > 0 ? (
          <div>
            <dt>Canales</dt>
            <dd>{llave.tipos_canal.map(etiquetaDeTipo).join(", ")}</dd>
          </div>
        ) : null}
        <div>
          <dt>Último uso</dt>
          <dd className={estilos.mono}>{llave.ultimo_uso_en ? formatearFecha(llave.ultimo_uso_en) : "nunca se usó"}</dd>
        </div>
        <div>
          <dt>Creada</dt>
          <dd className={estilos.mono}>{formatearFecha(llave.creado_en)}</dd>
        </div>
      </dl>
      {revocada ? null : (
        <ConfirmarAccion
          etiqueta="Revocar"
          consecuencia="El sistema que use esta llave deja de poder entrar en el acto, y no se puede deshacer: habría que crear otra llave."
          confirmar="Sí, revocar"
          enCurso="Revocando…"
          accion={revocarLlaveAction.bind(null, llave.id)}
        />
      )}
    </li>
  );
}

/**
 * Las llaves de API de MI empresa: quién puede mandar mensajes en mi nombre. Una lectura (`GET /api-keys`): la API no manda
 * el hash ni el secreto, sólo el comienzo de cada llave. Las revocadas siguen a la vista, marcadas.
 */
export default async function Llaves() {
  await connection();
  const llaves = await leerMisLlaves();
  return (
    <>
      <h1 className={panel.titulo}>Llaves de API</h1>
      <p className={panel.sub}>Con una llave, un sistema tuyo puede usar Conversa en nombre de tu empresa. Revocá la que ya no uses.</p>
      {llaves.length === 0 ? (
        <p className={estilos.vacio}>Tu empresa todavía no tiene ninguna llave.</p>
      ) : (
        <ul className={estilos.lista} aria-label="Llaves">
          {llaves.map((l) => (
            <Llave key={l.id} llave={l} />
          ))}
        </ul>
      )}
      <CrearLlave />
    </>
  );
}
