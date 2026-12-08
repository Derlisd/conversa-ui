import { Esqueleto, PageHeader } from "@/components/ui";

export default function CargandoRuteo() {
  return (
    <>
      <PageHeader eyebrow="Atención" titulo="Ruteo de conversaciones" />
      <Esqueleto.Tabla columnas={4} />
    </>
  );
}
