import { connection } from "next/server";
import { PageHeader } from "@/components/ui";
import { formatearFecha } from "@/lib/formato";
import { leerMisWebhooks } from "@/lib/panel";
import { PantallaDeLaPersona } from "../pantalla-de-la-persona";
import { etiquetaDeEvento } from "./catalogo";
import { CrearWebhook } from "./crear";
import { TablaWebhooks, type FilaWebhook } from "./tabla";

export const metadata = { title: "Webhooks — Novasis Conecta" };

/**
 * Lo que la pantalla dice de un endpoint dado de baja: que lo dimos de baja y cuándo, SIN MÁS. No hay motivo ni autor: los
 * escribió una persona nuestra, y la API ni los manda. Este texto es fijo a propósito, y se arma ACÁ, entero, para que viaje
 * como una sola cadena (el e2e lo busca literal en el HTML y en el payload RSC).
 */
const TEXTO_DE_BAJA = "Lo dimos de baja";

/**
 * Los endpoints de webhook saliente de MI empresa: a quién le avisa Novasis Conecta cuando algo pasa. Una lectura
 * (`GET /mi-empresa/webhooks-salientes`): la API no manda el secreto de firma, sólo sus contadores de entregas.
 *
 * A la tabla (Client Component) NO se le pasa el endpoint entero: se eligen a mano los campos que se pintan, ya formateados.
 * Un endpoint dado de baja no lleva motivo ni autor (los escribió una persona nuestra y la API ni los manda): si la API
 * empezara a mandarlos, no viajarían al navegador por acá.
 */
export default async function Webhooks() {
  await connection();
  const webhooks = await leerMisWebhooks();
  const filas: FilaWebhook[] = webhooks.map((w) => ({
    id: w.id,
    url: w.url,
    eventos: w.eventos.map(etiquetaDeEvento).join(", "),
    entregas: `${w.entregas.pendientes} pendientes, ${w.entregas.rendidas} rendidas, ${w.entregas.canceladas} canceladas`,
    registrado: formatearFecha(w.creado_en),
    activo: w.activo,
    baja: w.baja_en ? `${TEXTO_DE_BAJA} el ${formatearFecha(w.baja_en)}` : null,
  }));
  return (
    <PantallaDeLaPersona>
      <div className="flex flex-col gap-6">
        <PageHeader
          eyebrow="Accesos"
          titulo="Webhooks"
          descripcion="A qué direcciones tuyas les avisamos cuando llega un mensaje o cambia el estado de un envío."
        />
        <TablaWebhooks filas={filas} />
        <CrearWebhook />
      </div>
    </PantallaDeLaPersona>
  );
}
