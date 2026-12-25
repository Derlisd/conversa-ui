import { Esqueleto, PageHeader } from "@/components/ui";

export default function CargandoAjustes() {
  return (
    <>
      <PageHeader eyebrow="Atención" titulo="Ajustes de la bandeja" />
      <Esqueleto.Formulario />
    </>
  );
}
