import { connection } from "next/server";
import { ConfirmarAccion } from "@/componentes/confirmar-accion";
import { RegionDeResultado } from "@/componentes/foco-tras-accion";
import { formatearFecha } from "@/lib/formato";
import { leerMisWebhooks, type WebhookDelPanel } from "@/lib/panel";
import panel from "../panel.module.css";
import estilos from "../accesos.module.css";
import { quitarWebhookAction } from "./acciones";
import { etiquetaDeEvento } from "./catalogo";
import { CrearWebhook } from "./crear";

export const metadata = { title: "Webhooks — Conversa" };

/**
 * Lo que la pantalla dice de un endpoint dado de baja: que lo dimos de baja y cuándo, SIN MÁS. No hay motivo ni autor: los
 * escribió una persona nuestra, y la API ni los manda (`WebhookDelPanel` no los tiene). Este texto es fijo a propósito.
 */
const TEXTO_DE_BAJA = "Lo dimos de baja";

function Endpoint({ webhook }: { webhook: WebhookDelPanel }) {
  const dadoDeBaja = webhook.baja_en !== null;
  return (
    <li className={`${estilos.ficha} ${webhook.activo ? "" : estilos.revocada}`}>
      <div className={estilos.cabeza}>
        <h2 className={estilos.mono}>{webhook.url}</h2>
        {dadoDeBaja ? (
          <span className={`${estilos.marca} ${estilos.marcaMala}`}>
            {TEXTO_DE_BAJA} el {formatearFecha(webhook.baja_en!)}
          </span>
        ) : (
          <span className={estilos.marca}>{webhook.activo ? "Activo" : "Inactivo"}</span>
        )}
      </div>
      <dl className={estilos.datos}>
        <div>
          <dt>Eventos</dt>
          <dd>{webhook.eventos.map(etiquetaDeEvento).join(", ")}</dd>
        </div>
        <div>
          <dt>Entregas</dt>
          <dd className={estilos.mono}>
            {webhook.entregas.pendientes} pendientes, {webhook.entregas.rendidas} rendidas, {webhook.entregas.canceladas} canceladas
          </dd>
        </div>
        <div>
          <dt>Registrado</dt>
          <dd className={estilos.mono}>{formatearFecha(webhook.creado_en)}</dd>
        </div>
      </dl>
      {dadoDeBaja ? (
        // Un endpoint que dimos de baja NO se ofrece para quitar: `DELETE` borra la fila entera, con la constancia de la baja
        // (quién y por qué), y no habría forma de que la API distinga a quien lo quita de quien lo dio de baja. El arreglo de fondo es de la API.
        <p className={estilos.nota}>Este endpoint no se puede quitar desde acá.</p>
      ) : (
        <ConfirmarAccion
          etiqueta="Quitar"
          consecuencia="Dejamos de avisarle a esta URL y se borra el endpoint, con su secreto y sus entregas. No se puede deshacer: para volver a usarla hay que registrarla de nuevo y se genera otro secreto."
          confirmar="Sí, quitar"
          enCurso="Quitando…"
          accion={quitarWebhookAction.bind(null, webhook.id)}
        />
      )}
    </li>
  );
}

/**
 * Los endpoints de webhook saliente de MI empresa: a quién le avisa Conversa cuando algo pasa. Una lectura
 * (`GET /mi-empresa/webhooks-salientes`): la API no manda el secreto de firma, sólo sus contadores de entregas.
 */
export default async function Webhooks() {
  await connection();
  const webhooks = await leerMisWebhooks();
  return (
    <>
      <h1 className={panel.titulo}>Webhooks</h1>
      <p className={panel.sub}>A qué direcciones tuyas les avisamos cuando llega un mensaje o cambia el estado de un envío.</p>
      {/* Región viva: la ficha de un endpoint quitado desaparece con cualquier mensaje que llevara adentro, así que el resultado de
          quitar lo dice este recuento (que cambia) y no la ficha. */}
      <RegionDeResultado clave={String(webhooks.length)}>
        {webhooks.length === 0 ? (
          <p className={estilos.vacio}>Tu empresa todavía no tiene ningún endpoint.</p>
        ) : (
          <p className={estilos.nota}>{webhooks.length === 1 ? "Tenés 1 endpoint registrado." : `Tenés ${webhooks.length} endpoints registrados.`}</p>
        )}
      </RegionDeResultado>
      {webhooks.length === 0 ? null : (
        <ul className={estilos.lista} aria-label="Endpoints">
          {webhooks.map((w) => (
            <Endpoint key={w.id} webhook={w} />
          ))}
        </ul>
      )}
      <CrearWebhook />
    </>
  );
}
