import { Esqueleto, PageHeader } from "@/components/ui";

export default function CargandoRespuestas() {
  return (
    <>
      <PageHeader eyebrow="Ajustes de la bandeja" titulo="Respuestas rápidas" />
      <Esqueleto.Tabla columnas={3} />
    </>
  );
}
