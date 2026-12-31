import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { connection } from "next/server";
import { Button, PageHeader } from "@/components/ui";
import { leerLoQueNoSupo, leerMiBot } from "@/lib/panel";
import { PantallaDeLaPersona } from "../../pantalla-de-la-persona";
import { PantallaAprender } from "./pantalla";

export const metadata = { title: "Lo que el bot no supo — Novasis Conecta" };

export default async function AprenderPagina() {
  await connection();
  const [datos, bot] = await Promise.all([leerLoQueNoSupo(), leerMiBot()]);
  return (
    <PantallaDeLaPersona>
      <div className="flex flex-col gap-6">
        <PageHeader
          eyebrow="Bot"
          titulo="Lo que el bot no supo"
          descripcion="Preguntas reales de tus clientes que terminaron en una persona o sin respuesta. Completá lo que falta y el bot lo contesta la próxima vez."
          acciones={
            <Button asChild variant="outline">
              <Link href="/bot">
                <ArrowLeft aria-hidden />
                Volver al bot
              </Link>
            </Button>
          }
        />
        <PantallaAprender datos={datos} equipos={bot.reglas_equipos ?? { ruteo: false, equipos: [] }} />
      </div>
    </PantallaDeLaPersona>
  );
}
