import { connection } from "next/server";
import { PageHeader } from "@/components/ui";
import { leerBandeja, type ConfigBandeja } from "@/lib/bandeja/ajustes";
import { Tarjetas } from "./tarjetas";

export const metadata = { title: "Panel del cliente — Novasis Conecta" };

export default async function PanelDelCliente() {
  await connection();
  const { tarjetas } = await leerBandeja<ConfigBandeja>("ajustes");
  return (
    <>
      <PageHeader eyebrow="Ajustes de la bandeja" titulo="Panel del cliente" descripcion="Qué se ve al costado de cada conversación, y en qué orden." />
      <Tarjetas tarjetas={tarjetas} />
    </>
  );
}
