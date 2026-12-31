import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { connection } from "next/server";
import { Button, PageHeader } from "@/components/ui";
import { leerLoQueNoSupo, leerMiBot } from "@/lib/panel";
import { PantallaDeLaPersona } from "../../pantalla-de-la-persona";
import { PantallaAprender } from "./pantalla";

export const metadata = { title: "Enseñale al bot — Novasis Conecta" };

export default async function AprenderPagina() {
  await connection();
  const [datos, bot] = await Promise.all([leerLoQueNoSupo(), leerMiBot()]);
  return (
    <PantallaDeLaPersona>
      <div className="flex flex-col gap-6">
        <PageHeader
          eyebrow="Bot"
          titulo="Enseñale al bot"
          descripcion="Con lo que tus clientes preguntaron y no supo, y con lo que ya tenés escrito. Nada cambia hasta que lo agregás."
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
