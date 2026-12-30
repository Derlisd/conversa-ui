import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { connection } from "next/server";
import { Button, PageHeader } from "@/components/ui";
import { leerMiGuiaDeVenta } from "@/lib/panel";
import { PantallaDeLaPersona } from "../../pantalla-de-la-persona";
import { PantallaGuia } from "./pantalla";

export const metadata = { title: "Guía de venta — Novasis Conecta" };

export default async function GuiaDeVentaPagina() {
  await connection();
  const guia = await leerMiGuiaDeVenta();
  return (
    <PantallaDeLaPersona>
        <div className="flex flex-col gap-6">
        <PageHeader
          eyebrow="Bot"
          titulo="Guía de venta"
          descripcion="Vos decidís qué pregunta el bot y qué ofrece primero en cada categoría. Usa solo lo que configurás y encendés."
          acciones={
            <Button asChild variant="outline">
              <Link href="/bot">
                <ArrowLeft aria-hidden />
                Volver al bot
              </Link>
            </Button>
          }
        />
        <PantallaGuia guia={guia} />
        </div>
      </PantallaDeLaPersona>
  );
}
