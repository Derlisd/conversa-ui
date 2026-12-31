import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { connection } from "next/server";
import { Button, PageHeader } from "@/components/ui";
import { leerMisCanales } from "@/lib/panel";
import { PantallaDeLaPersona } from "../../pantalla-de-la-persona";
import { Asistente } from "./asistente";

export const metadata = { title: "Conectar WhatsApp — Novasis Conecta" };

export default async function ConectarWhatsapp() {
  await connection();
  // Solo un ADMIN lee los canales: la misma puerta que la API, antes de que alguien haga todo el recorrido para nada.
  await leerMisCanales();
  return (
    <PantallaDeLaPersona>
      <div className="flex max-w-3xl flex-col gap-5">
        <PageHeader
          eyebrow="Canales"
          titulo="Conectar tu WhatsApp"
          descripcion="Te llevamos de a un paso. Podés cerrar y seguir después: guardamos por dónde ibas."
          acciones={
            <Button asChild variant="outline">
              <Link href="/canales">
                <ArrowLeft aria-hidden />
                Volver a Canales
              </Link>
            </Button>
          }
        />
        <Asistente />
      </div>
    </PantallaDeLaPersona>
  );
}
