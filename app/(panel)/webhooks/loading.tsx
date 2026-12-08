import { Esqueleto, PageHeader } from "@/components/ui";

export default function CargandoWebhooks() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Accesos" titulo="Webhooks" />
      <Esqueleto.Tabla columnas={4} />
    </div>
  );
}
