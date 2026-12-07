import { connection } from "next/server";
import { leerMiBot, leerPlantillasDelBot } from "@/lib/panel";
import panel from "../panel.module.css";
import { FormularioBot } from "./formulario-bot";

export const metadata = { title: "Bot — Conversa" };

/** El bot de MI empresa: si responde, de qué rubro, con qué información y herramientas y en qué horario. Una lectura (`GET /panel/bot`). */
export default async function Bot() {
  await connection();
  const [bot, plantillas] = await Promise.all([leerMiBot(), leerPlantillasDelBot()]);
  return (
    <>
      <h1 className={panel.titulo}>Bot</h1>
      <p className={panel.sub}>Un asistente que responde las consultas de tus clientes y te pasa la conversación cuando hace falta una persona.</p>
      <FormularioBot bot={bot} plantillas={plantillas} />
    </>
  );
}
