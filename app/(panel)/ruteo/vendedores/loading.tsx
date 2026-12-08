import { Esqueleto, PageHeader } from "@/components/ui";

export default function CargandoVendedores() {
  return (
    <>
      <PageHeader eyebrow="Atención" titulo="Vendedores" />
      <Esqueleto.Tabla columnas={4} />
    </>
  );
}
