import { Esqueleto, PageHeader } from "@/components/ui";

export default function CargandoAusencias() {
  return (
    <>
      <PageHeader eyebrow="Atención" titulo="Ausencias" />
      <Esqueleto.Tabla columnas={4} />
    </>
  );
}
