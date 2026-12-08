import { Esqueleto, PageHeader } from "@/components/ui";

/** La carga de Hosts permitidos: el título ya, y tarjetas con la forma de lo que viene. */
export default function CargandoHosts() {
  return (
    <div className="flex flex-col gap-5">
      <PageHeader titulo="Hosts permitidos" descripcion="A qué destinos puede mandar Novasis Conecta en nombre de tu empresa." />
      <Esqueleto.Tarjetas n={2} className="grid-cols-1" />
    </div>
  );
}
