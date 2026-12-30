import { connection } from "next/server";
import { PageHeader } from "@/components/ui";
import { exigirAdmin, leerBandeja } from "@/lib/bandeja/ajustes";
import type { Etapa } from "@/lib/bandeja/tipos";
import { PantallaDeLaPersona } from "../../pantalla-de-la-persona";
import { ListaEtapas } from "./lista-etapas";

export const metadata = { title: "Etapas del tablero — Novasis Conecta" };

export default async function Etapas() {
  await connection();
  await exigirAdmin();
  const { items } = await leerBandeja<{ items: Etapa[] }>("etapas");
  return (
    <>
      <PageHeader eyebrow="Ajustes de la bandeja" titulo="Etapas del tablero" descripcion="Las columnas por las que avanza cada conversación hasta que se gana o se pierde. Algunas se mueven solas." />
      <PantallaDeLaPersona>
        <ListaEtapas etapas={items} />
      </PantallaDeLaPersona>
    </>
  );
}
