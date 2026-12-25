import { Esqueleto, PageHeader } from "@/components/ui";

export default function CargandoResultados() {
  return (
    <>
      <PageHeader eyebrow="Ajustes de la bandeja" titulo="Resultados de cierre" />
      <Esqueleto.Tabla columnas={3} />
    </>
  );
}
