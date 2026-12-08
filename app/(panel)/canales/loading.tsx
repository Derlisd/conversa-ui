import { Esqueleto, PageHeader } from "@/components/ui";

/** La carga de Canales: el título ya, y tarjetas con la forma de lo que viene. También es el límite de Suspense de la ruta. */
export default function CargandoCanales() {
  return (
    <div className="flex flex-col gap-5">
      <PageHeader titulo="Canales" descripcion="Por dónde habla tu empresa, y cómo está cada uno según lo último que medimos." />
      <Esqueleto.Tarjetas n={3} className="grid-cols-1" />
    </div>
  );
}
