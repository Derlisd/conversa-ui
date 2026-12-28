import { Esqueleto, PageHeader } from "@/components/ui";

export default function CargandoBorrados() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Privacidad" titulo="Pedidos de borrado" />
      <Esqueleto.Tabla columnas={3} />
    </div>
  );
}
