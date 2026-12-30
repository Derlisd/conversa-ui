import { Esqueleto, PageHeader } from "@/components/ui";

export default function CargandoEtapas() {
  return (
    <>
      <PageHeader eyebrow="Ajustes de la bandeja" titulo="Etapas del tablero" />
      <Esqueleto.Tabla columnas={3} />
    </>
  );
}
