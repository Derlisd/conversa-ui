import { Esqueleto, PageHeader } from "@/components/ui";

export default function CargandoAprender() {
  return (
    <>
      <PageHeader eyebrow="Bot" titulo="Enseñale al bot" />
      <Esqueleto.Formulario campos={5} />
    </>
  );
}
