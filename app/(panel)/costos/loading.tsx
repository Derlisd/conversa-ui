import { Esqueleto, PageHeader } from "@/components/ui";

export default function CargandoCostos() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Configuración" titulo="Costos" />
      <Esqueleto.Tarjetas n={3} />
      <Esqueleto.Tabla columnas={5} />
    </div>
  );
}
