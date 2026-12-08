import { Esqueleto, PageHeader } from "@/components/ui";

export default function CargandoEquipo() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Accesos" titulo="Equipo" />
      <Esqueleto.Tabla columnas={4} />
    </div>
  );
}
