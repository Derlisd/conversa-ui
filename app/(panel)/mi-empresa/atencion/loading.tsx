import { Esqueleto, PageHeader } from "@/components/ui";

export default function CargandoAtencion() {
  return (
    <>
      <PageHeader eyebrow="Atención" titulo="Mi atención" />
      <Esqueleto.Tabla columnas={3} />
    </>
  );
}
