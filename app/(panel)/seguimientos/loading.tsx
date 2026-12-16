import { Esqueleto, PageHeader } from "@/components/ui";

export default function CargandoSeguimientos() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Ventas" titulo="Recordatorios" />
      <Esqueleto.Tarjetas n={6} />
      <Esqueleto.Tabla columnas={5} />
    </div>
  );
}
