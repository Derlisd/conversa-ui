import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { leerMiBot, leerPlantillasDelBot } from "@/lib/panel";
import panel from "../panel.module.css";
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

/** El bot de MI empresa: si responde, de qué rubro, con qué información y herramientas y en qué horario. Una lectura (`GET /panel/bot`). */
export default async function Bot() {
  await connection();
  const [bot, plantillas] = await Promise.all([leerMiBot(), leerPlantillasOpcionales()]);
  return (
    <>
      <h1 className={panel.titulo}>Bot</h1>
      <p className={panel.sub}>Un asistente que responde las consultas de tus clientes y te pasa la conversación cuando hace falta una persona.</p>
      <FormularioBot bot={bot} plantillas={plantillas} />
    </>
  );
}
