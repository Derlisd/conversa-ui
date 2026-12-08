import { Esqueleto, PageHeader } from "@/components/ui";

/** La carga de Mi empresa: todavía no se sabe el nombre, así que el título es genérico. */
export default function CargandoMiEmpresa() {
  return (
    <div className="flex flex-col gap-5">
      <PageHeader titulo="Mi empresa" descripcion="El panel de tu empresa." />
      <Esqueleto.Tarjetas n={2} className="grid-cols-1" />
    </div>
  );
}
