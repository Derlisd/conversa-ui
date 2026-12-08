import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { PageHeader } from "@/components/ui";
import { leerMiBot, leerPagosDelBot, leerPlantillasDelBot, type MedioDePagoDeLaTienda } from "@/lib/panel";
import { FormularioBot } from "./formulario-bot";

export const metadata = { title: "Bot — Conversa" };

/** Las plantillas son opcionales: si fallan, la pantalla sigue (un 401 o un redirect sí se propagan). */
async function leerPlantillasOpcionales(): Promise<Awaited<ReturnType<typeof leerPlantillasDelBot>>> {
  try {
    return await leerPlantillasDelBot();
  } catch (error) {
    unstable_rethrow(error);
    return {};
  }
}

/** Los medios de pago de la tienda: si no se pueden leer (503, ERP caído), `null` y la sección avisa en vez de enviar nada. */
async function leerPagosOpcionales(): Promise<MedioDePagoDeLaTienda[] | null> {
  try {
    return (await leerPagosDelBot()).pagos;
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
}

/** El bot de MI empresa: si responde, de qué rubro, con qué información y herramientas y en qué horario. Una lectura (`GET /panel/bot`). */
export default async function Bot() {
  await connection();
  const [bot, plantillas, pagos] = await Promise.all([leerMiBot(), leerPlantillasOpcionales(), leerPagosOpcionales()]);
  return (
    <>
      <PageHeader eyebrow="Configuración" titulo="Bot" descripcion="Un asistente que responde las consultas de tus clientes y te pasa la conversación cuando hace falta una persona." />
      <FormularioBot bot={bot} plantillas={plantillas} pagos={pagos} />
    </>
  );
}
