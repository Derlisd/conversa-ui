import { Esqueleto, PageHeader } from "@/components/ui";

export default function CargandoLlaves() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Accesos" titulo="Llaves de API" />
      <Esqueleto.Tabla columnas={5} />
    </div>
  );
}
