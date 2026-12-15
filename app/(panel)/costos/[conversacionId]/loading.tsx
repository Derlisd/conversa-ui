import { Esqueleto, PageHeader } from "@/components/ui";

export default function CargandoCostosDeConversacion() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Costos" titulo="Respuestas de la conversación" />
      <Esqueleto.Tabla columnas={5} />
    </div>
  );
}
