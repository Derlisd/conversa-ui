import { Esqueleto, PageHeader } from "@/components/ui";

export default function CargandoEtiquetas() {
  return (
    <>
      <PageHeader eyebrow="Ajustes de la bandeja" titulo="Etiquetas" />
      <Esqueleto.Tabla columnas={3} />
    </>
  );
}
