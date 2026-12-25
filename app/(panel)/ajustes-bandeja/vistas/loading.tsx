import { Esqueleto, PageHeader } from "@/components/ui";

export default function CargandoVistas() {
  return (
    <>
      <PageHeader eyebrow="Ajustes de la bandeja" titulo="Vistas" />
      <Esqueleto.Tabla columnas={3} />
    </>
  );
}
