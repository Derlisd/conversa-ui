import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Button, Nota, PageHeader } from "@/components/ui";
import { leerAvisosDeMiCanal } from "@/lib/panel";
import { PantallaDeLaPersona } from "../../../pantalla-de-la-persona";
import { RecibirMensajes } from "../../conectar-whatsapp/recibir-mensajes";

export const metadata = { title: "Recibir mensajes — Novasis Conecta" };

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** El paso que faltó al conectar el número, para terminarlo cuando la persona quiera. */
export default async function Recibir({ params }: { params: Promise<{ canalId: string }> }) {
  await connection();
  const { canalId } = await params;
  if (!UUID.test(canalId)) notFound();
  const { url, token } = await leerAvisosDeMiCanal(canalId);
  return (
    <PantallaDeLaPersona>
      <div className="flex max-w-3xl flex-col gap-5">
        <PageHeader
          eyebrow="Canales"
          titulo="Falta un paso para recibir"
          descripcion="Tu número ya puede enviar. Con esto también te llegan los mensajes de tus clientes."
          acciones={
            <Button asChild variant="outline">
              <Link href="/canales">
                <ArrowLeft aria-hidden />
                Volver a Canales
              </Link>
            </Button>
          }
        />
        <section aria-label="Recibir mensajes" className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5 text-[14.5px] sm:p-7">
          {url ? <RecibirMensajes url={url} token={token} /> : <Nota tono="bad">Falta un dato de nuestro lado para recibir los mensajes. Escribinos y lo completamos.</Nota>}
        </section>
      </div>
    </PantallaDeLaPersona>
  );
}
