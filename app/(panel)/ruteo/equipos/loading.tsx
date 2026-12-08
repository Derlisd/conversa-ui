import { Esqueleto, PageHeader } from "@/components/ui";

export default function CargandoEquipos() {
  return (
    <>
      <PageHeader eyebrow="Atención" titulo="Equipos" />
      <Esqueleto.Tabla columnas={4} />
    </>
  );
}
