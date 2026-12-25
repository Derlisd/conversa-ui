import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { PageHeader } from "@/components/ui";
import { leerPagosOpcionales } from "@/lib/bot-pagos";
import { leerMiBot, leerPagosDelBot, leerPlantillasDelBot } from "@/lib/panel";
import { FormularioBot } from "@/componentes/formulario-bot";
import { leerPersona } from "@/lib/persona-del-panel";
import { PantallaDeLaPersona } from "../pantalla-de-la-persona";
import { guardarBotAction } from "./acciones";

export const metadata = { title: "Bot — Novasis Conecta" };

/** Las plantillas son opcionales: si fallan, la pantalla sigue (un 401 o un redirect sí se propagan). */
async function leerPlantillasOpcionales(): Promise<Awaited<ReturnType<typeof leerPlantillasDelBot>>> {
  try {
    return await leerPlantillasDelBot();
  } catch (error) {
    unstable_rethrow(error);
    return {};
  }
}

/** El bot de MI empresa: si responde, de qué rubro, con qué información y herramientas y en qué horario. Una lectura (`GET /panel/bot`). */
export default async function Bot() {
  await connection();
  const persona = await leerPersona();
  const [bot, plantillas, pagos] = await Promise.all([leerMiBot(), leerPlantillasOpcionales(), leerPagosOpcionales(leerPagosDelBot)]);
  return (
    <PantallaDeLaPersona>
      <PageHeader eyebrow="Configuración" titulo="Bot" descripcion="Un asistente que responde las consultas de tus clientes y te pasa la conversación cuando hace falta una persona." />
      <FormularioBot bot={bot} plantillas={plantillas} pagos={pagos.pagos} avisoSinErp={pagos.sinErp} guardar={guardarBotAction.bind(null, persona)} />
    </PantallaDeLaPersona>
  );
}
