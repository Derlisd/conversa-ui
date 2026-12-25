import { Esqueleto, PageHeader } from "@/components/ui";

export default function CargandoPanel() {
  return (
    <>
      <PageHeader eyebrow="Ajustes de la bandeja" titulo="Panel del cliente" />
      <Esqueleto.Formulario />
    </>
  );
}
