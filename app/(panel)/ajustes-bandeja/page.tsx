import { connection } from "next/server";
import { PageHeader } from "@/components/ui";
import { leerBandeja, leerEstadoIa, type ConfigBandeja } from "@/lib/bandeja/ajustes";
import { leerRuteoSiAdmin } from "@/lib/ruteo";
import type { ConfigRuteo } from "@/lib/ruteo-tipos";
import { General } from "./general";

export const metadata = { title: "Ajustes de la bandeja — Novasis Conecta" };

/** Lo general de la bandeja. Sólo ADMIN (un 403 va a `/sin-acceso`). */
export default async function AjustesDeLaBandeja() {
  await connection();
  const [config, estadoIa, ruteo] = await Promise.all([
    leerBandeja<ConfigBandeja>("ajustes"),
    leerEstadoIa(),
    // Sólo para un aviso: sin ruteo, la pantalla va igual.
    leerRuteoSiAdmin<ConfigRuteo>("config").catch(() => null),
  ]);
  return (
    <>
      <PageHeader eyebrow="Atención" titulo="Ajustes de la bandeja" descripcion="Dónde se atienden las conversaciones y qué puede hacer cada persona." />
      <General config={config} estadoIa={estadoIa} exigirEnLinea={ruteo?.exigir_en_linea === true} />
    </>
  );
}
