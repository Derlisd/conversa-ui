import { Esqueleto, PageHeader } from "@/components/ui";

export default function CargandoGuiaDeVenta() {
  return (
    <>
      <PageHeader eyebrow="Bot" titulo="Guía de venta" />
      <Esqueleto.Formulario campos={5} />
    </>
  );
}
